#![forbid(unsafe_code)]
#![doc = "Multi-interface network detection, UDP multicast + subnet broadcast discovery, peer deduplication, and TTL registry."]

use fastdrop_protocol::{
    DeviceType, DiscoveryAnnouncement, DiscoveryCapabilities, DEFAULT_DISCOVERY_PORT,
    DEFAULT_MULTICAST_ADDR, PROTOCOL_VERSION,
};
use serde::{Deserialize, Serialize};
use socket2::{Domain, Protocol, Socket, Type};
use std::cmp::Reverse;
use std::collections::{HashMap, HashSet};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, SocketAddrV4};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::net::UdpSocket;
use tokio::sync::{broadcast, Notify};
use tokio::task::JoinHandle;

pub const DEFAULT_PEER_TTL_SECONDS: u64 = 15;
pub const MAX_BEACON_BYTES: usize = 4096;

fn current_time_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|d| u64::try_from(d.as_millis()).ok())
        .unwrap_or(0)
}

fn duration_to_ms(duration: Duration) -> u64 {
    u64::try_from(duration.as_millis()).unwrap_or(u64::MAX)
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkInterfaceInfo {
    pub name: String,
    pub ip: String,
    pub netmask: Option<String>,
    pub broadcast: Option<String>,
    pub is_virtual: bool,
    pub is_hotspot: bool,
    pub hotspot_type: Option<String>,
    pub priority: i32,
}

/// Enumerate real active non-loopback IPv4 network interfaces on the host OS.
/// Never fabricates fallback or hardcoded IP addresses.
#[must_use]
#[allow(clippy::too_many_lines)]
pub fn detect_active_interfaces() -> Vec<NetworkInterfaceInfo> {
    let Ok(ifaces) = if_addrs::get_if_addrs() else {
        return Vec::new();
    };

    let mut result = Vec::new();
    for iface in ifaces {
        let IpAddr::V4(ipv4) = iface.ip() else {
            continue;
        };
        if ipv4.is_loopback() || ipv4.is_link_local() || ipv4.is_unspecified() {
            continue;
        }

        let name_lower = iface.name.to_ascii_lowercase();
        let is_virtual = [
            "vethernet",
            "virtual",
            "vmware",
            "vbox",
            "docker",
            "wsl",
            "hyper-v",
            "loopback",
            "bluetooth",
            "tailscale",
            "zerotier",
            "wireguard",
            "tun",
            "tap",
            "pseudo",
            "rmnet",
            "ccmni",
            "clat",
            "pdp_ip",
            "dummy",
        ]
        .iter()
        .any(|kw| name_lower.contains(kw));

        let ip_str = ipv4.to_string();
        let is_hotspot = ip_str.starts_with("172.20.10.")
            || ip_str.starts_with("192.168.43.")
            || ip_str.starts_with("192.168.137.")
            || name_lower.contains("hotspot")
            || name_lower.contains("wi-fi direct")
            || name_lower.contains("ap0")
            || name_lower.contains("swlan")
            || name_lower.contains("softap");

        let hotspot_type = if ip_str.starts_with("172.20.10.") {
            Some(String::from("iPhone Personal Hotspot"))
        } else if ip_str.starts_with("192.168.43.")
            || name_lower.contains("ap0")
            || name_lower.contains("swlan")
            || name_lower.contains("softap")
        {
            Some(String::from("Android Mobile Hotspot"))
        } else if ip_str.starts_with("192.168.137.") {
            Some(String::from("Windows Mobile Hotspot"))
        } else if is_hotspot {
            Some(String::from("Mobile Hotspot"))
        } else {
            None
        };

        let mut priority = 10_i32;
        if ip_str.starts_with("172.20.10.") {
            priority += 60;
        } else if is_hotspot
            || ip_str.starts_with("192.168.43.")
            || ip_str.starts_with("192.168.137.")
        {
            priority += 55;
        }
        if name_lower.contains("wi-fi")
            || name_lower.contains("wifi")
            || name_lower.contains("wlan")
            || name_lower.contains("wireless")
        {
            priority += 30;
        } else if name_lower.contains("ethernet") || name_lower.contains("eth") {
            priority += 25;
        }
        if ipv4.is_private() {
            priority += 10;
        }
        if is_virtual {
            priority -= 50;
        }

        let (netmask, broadcast) = match iface.addr {
            if_addrs::IfAddr::V4(v4) => {
                let mask_u32 = u32::from(v4.netmask);
                let ip_u32 = u32::from(v4.ip);
                let bcast = Ipv4Addr::from(ip_u32 | !mask_u32);
                (Some(v4.netmask.to_string()), Some(bcast.to_string()))
            }
            if_addrs::IfAddr::V6(_) => (None, None),
        };

        result.push(NetworkInterfaceInfo {
            name: iface.name,
            ip: ip_str,
            netmask,
            broadcast,
            is_virtual,
            is_hotspot,
            hotspot_type,
            priority,
        });
    }

    result.sort_by_key(|a| Reverse(a.priority));
    result
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PeerInfo {
    pub device_id: String,
    pub alias: String,
    pub platform: DeviceType,
    pub port: u16,
    pub fingerprint: String,
    pub primary_ip: String,
    pub addresses: Vec<String>,
    pub capabilities: DiscoveryCapabilities,
    pub last_seen_epoch_ms: u64,
}

impl PeerInfo {
    #[must_use]
    pub fn new(
        device_id: String,
        alias: String,
        platform: DeviceType,
        port: u16,
        fingerprint: String,
        primary_ip: String,
    ) -> Self {
        let addr = format!("{primary_ip}:{port}");
        Self {
            device_id,
            alias,
            platform,
            port,
            fingerprint,
            primary_ip,
            addresses: vec![addr],
            capabilities: DiscoveryCapabilities::default(),
            last_seen_epoch_ms: current_time_epoch_ms(),
        }
    }
}

#[derive(Debug, Default, Clone)]
pub struct PeerRegistry {
    peers: Arc<Mutex<HashMap<String, PeerInfo>>>,
}

impl PeerRegistry {
    #[must_use]
    pub fn new() -> Self {
        Self {
            peers: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    /// Upsert a peer from a received discovery announcement and its real UDP source IP.
    /// Returns `true` if the peer list changed (new peer or metadata update).
    #[must_use]
    pub fn upsert_from_announcement(
        &self,
        announcement: &DiscoveryAnnouncement,
        src_ip: IpAddr,
    ) -> bool {
        if announcement.device_id.is_empty() {
            return false;
        }
        let ip_str = src_ip.to_string();
        let endpoint = format!("{ip_str}:{}", announcement.port);
        let now_ms = current_time_epoch_ms();

        let Ok(mut guard) = self.peers.lock() else {
            return false;
        };

        if let Some(existing) = guard.get_mut(&announcement.device_id) {
            let changed = existing.alias != announcement.alias
                || existing.port != announcement.port
                || existing.fingerprint != announcement.fingerprint
                || !existing.addresses.contains(&endpoint);

            existing.alias.clone_from(&announcement.alias);
            existing.platform = announcement.platform;
            existing.port = announcement.port;
            existing.fingerprint.clone_from(&announcement.fingerprint);
            existing.capabilities = announcement.capabilities.clone();
            existing.last_seen_epoch_ms = now_ms;
            if existing.primary_ip.is_empty() || !src_ip.is_loopback() {
                existing.primary_ip = ip_str;
            }
            if !existing.addresses.contains(&endpoint) {
                existing.addresses.push(endpoint);
            }
            changed
        } else {
            let mut info = PeerInfo::new(
                announcement.device_id.clone(),
                announcement.alias.clone(),
                announcement.platform,
                announcement.port,
                announcement.fingerprint.clone(),
                ip_str,
            );
            info.capabilities = announcement.capabilities.clone();
            guard.insert(announcement.device_id.clone(), info);
            true
        }
    }

    /// Insert or refresh a verified peer (e.g. from manual IP or HTTPS LAN probe).
    /// Returns `true` if this peer is new or its endpoint/metadata changed.
    #[must_use]
    pub fn upsert_verified_peer(&self, mut peer: PeerInfo) -> bool {
        if peer.device_id.is_empty() {
            return false;
        }
        peer.last_seen_epoch_ms = current_time_epoch_ms();
        let endpoint = format!("{}:{}", peer.primary_ip, peer.port);
        let Ok(mut guard) = self.peers.lock() else {
            return false;
        };
        if let Some(existing) = guard.get_mut(&peer.device_id) {
            let changed = existing.alias != peer.alias
                || existing.port != peer.port
                || existing.fingerprint != peer.fingerprint
                || existing.primary_ip != peer.primary_ip
                || !existing.addresses.contains(&endpoint);

            existing.alias = peer.alias;
            existing.platform = peer.platform;
            existing.port = peer.port;
            existing.fingerprint = peer.fingerprint;
            existing.capabilities = peer.capabilities;
            existing.last_seen_epoch_ms = peer.last_seen_epoch_ms;
            if !peer.primary_ip.is_empty() {
                existing.primary_ip = peer.primary_ip;
            }
            if !existing.addresses.contains(&endpoint) {
                existing.addresses.push(endpoint);
            }
            changed
        } else {
            if !peer.addresses.contains(&endpoint) {
                peer.addresses.push(endpoint);
            }
            guard.insert(peer.device_id.clone(), peer);
            true
        }
    }

    pub fn insert_manual_peer(&self, peer: PeerInfo) {
        let _ = self.upsert_verified_peer(peer);
    }

    #[must_use]
    pub fn get_peer(&self, device_id: &str) -> Option<PeerInfo> {
        self.peers
            .lock()
            .ok()
            .and_then(|g| g.get(device_id).cloned())
    }

    #[must_use]
    pub fn active_peers(&self, ttl: Duration) -> Vec<PeerInfo> {
        let now_ms = current_time_epoch_ms();
        let ttl_ms = duration_to_ms(ttl);

        let mut active = Vec::new();
        if let Ok(guard) = self.peers.lock() {
            for peer in guard.values() {
                if now_ms.saturating_sub(peer.last_seen_epoch_ms) <= ttl_ms {
                    active.push(peer.clone());
                }
            }
        }
        active.sort_by(|a, b| a.alias.cmp(&b.alias));
        active
    }

    #[must_use]
    pub fn prune_expired(&self, ttl: Duration) -> usize {
        let now_ms = current_time_epoch_ms();
        let ttl_ms = duration_to_ms(ttl);
        let mut pruned = 0;

        if let Ok(mut guard) = self.peers.lock() {
            guard.retain(|_, peer| {
                let keep = now_ms.saturating_sub(peer.last_seen_epoch_ms) <= ttl_ms;
                if !keep {
                    pruned += 1;
                }
                keep
            });
        }
        pruned
    }

    pub fn clear(&self) {
        if let Ok(mut guard) = self.peers.lock() {
            guard.clear();
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveryDiagnostics {
    pub running: bool,
    pub discovery_port: u16,
    pub multicast_group: String,
    pub multicast_joined: bool,
    pub active_interfaces: Vec<NetworkInterfaceInfo>,
    pub last_error: Option<String>,
    pub active_peer_count: usize,
    pub packets_sent: u64,
    pub packets_received: u64,
}

#[derive(Debug, Clone)]
pub struct LocalDiscoveryProfile {
    pub device_id: String,
    pub alias: String,
    pub platform: DeviceType,
    pub transfer_port: u16,
    pub discovery_port: u16,
    pub fingerprint: String,
    pub multicast_addr: Ipv4Addr,
}

pub struct DiscoveryService {
    profile: Arc<Mutex<LocalDiscoveryProfile>>,
    registry: PeerRegistry,
    last_error: Arc<Mutex<Option<String>>>,
    running: Arc<Mutex<bool>>,
    force_announce: Arc<AtomicBool>,
    multicast_joined: Arc<AtomicBool>,
    packets_sent: Arc<AtomicU64>,
    packets_received: Arc<AtomicU64>,
    notify_announce: Arc<Notify>,
    peers_changed_tx: broadcast::Sender<Vec<PeerInfo>>,
    tasks: Mutex<Vec<JoinHandle<()>>>,
}

impl DiscoveryService {
    #[must_use]
    pub fn new(profile: LocalDiscoveryProfile) -> Self {
        let (tx, _) = broadcast::channel(64);
        Self {
            profile: Arc::new(Mutex::new(profile)),
            registry: PeerRegistry::new(),
            last_error: Arc::new(Mutex::new(None)),
            running: Arc::new(Mutex::new(false)),
            force_announce: Arc::new(AtomicBool::new(true)),
            multicast_joined: Arc::new(AtomicBool::new(false)),
            packets_sent: Arc::new(AtomicU64::new(0)),
            packets_received: Arc::new(AtomicU64::new(0)),
            notify_announce: Arc::new(Notify::new()),
            peers_changed_tx: tx,
            tasks: Mutex::new(Vec::new()),
        }
    }

    #[must_use]
    pub fn registry(&self) -> &PeerRegistry {
        &self.registry
    }

    #[must_use]
    pub fn subscribe_peers(&self) -> broadcast::Receiver<Vec<PeerInfo>> {
        self.peers_changed_tx.subscribe()
    }

    /// Insert or refresh a verified HTTPS/manual peer and notify UI subscribers immediately.
    pub fn register_verified_peer(&self, peer: PeerInfo) {
        if self.registry.upsert_verified_peer(peer) {
            let _ = self.peers_changed_tx.send(
                self.registry
                    .active_peers(Duration::from_secs(DEFAULT_PEER_TTL_SECONDS)),
            );
        }
    }

    pub fn update_alias(&self, new_alias: String) {
        if let Ok(mut guard) = self.profile.lock() {
            guard.alias = new_alias;
        }
        self.force_announce.store(true, Ordering::Relaxed);
        self.notify_announce.notify_one();
    }

    pub fn trigger_announce(&self) {
        self.force_announce.store(true, Ordering::Relaxed);
        self.notify_announce.notify_one();
    }

    /// Start async UDP multicast + subnet broadcast discovery loops on the Tokio runtime.
    ///
    /// # Errors
    ///
    /// Returns an error string if binding the UDP discovery socket fails.
    pub fn start(&self) -> Result<(), String> {
        {
            let mut running = self.running.lock().map_err(|e| e.to_string())?;
            if *running {
                self.force_announce.store(true, Ordering::Relaxed);
                self.notify_announce.notify_one();
                return Ok(());
            }
            *running = true;
        }

        let profile_snap = self.profile.lock().map_err(|e| e.to_string())?.clone();
        let (std_sock, joined_mcast) =
            build_multicast_udp_socket(profile_snap.discovery_port, profile_snap.multicast_addr)
                .map_err(|e| {
                    let msg = format!(
                        "Failed to bind UDP discovery port {}: {e}",
                        profile_snap.discovery_port
                    );
                    if let Ok(mut err_guard) = self.last_error.lock() {
                        *err_guard = Some(msg.clone());
                    }
                    if let Ok(mut r) = self.running.lock() {
                        *r = false;
                    }
                    msg
                })?;

        self.multicast_joined.store(joined_mcast, Ordering::Relaxed);
        self.force_announce.store(true, Ordering::Relaxed);

        let recv_sock = Arc::new(
            UdpSocket::from_std(std_sock).map_err(|e| format!("Tokio UDP socket error: {e}"))?,
        );
        let send_sock_std = build_sender_udp_socket()
            .map_err(|e| format!("Failed to create UDP sender socket: {e}"))?;
        let send_sock = Arc::new(
            UdpSocket::from_std(send_sock_std)
                .map_err(|e| format!("Tokio UDP sender error: {e}"))?,
        );

        if let Ok(mut err_guard) = self.last_error.lock() {
            *err_guard = None;
        }

        let rx_handle = self.spawn_receiver_task(Arc::clone(&recv_sock), Arc::clone(&send_sock));
        let tx_handle = self.spawn_announcer_task(recv_sock, send_sock);

        if let Ok(mut tasks) = self.tasks.lock() {
            tasks.push(rx_handle);
            tasks.push(tx_handle);
        }
        Ok(())
    }

    fn spawn_receiver_task(
        &self,
        rx_sock: Arc<UdpSocket>,
        rx_send_sock: Arc<UdpSocket>,
    ) -> JoinHandle<()> {
        let rx_registry = self.registry.clone();
        let rx_profile = Arc::clone(&self.profile);
        let rx_tx = self.peers_changed_tx.clone();
        let rx_running = Arc::clone(&self.running);
        let rx_err = Arc::clone(&self.last_error);
        let rx_recv_count = Arc::clone(&self.packets_received);
        let rx_sent_count = Arc::clone(&self.packets_sent);

        tokio::spawn(async move {
            let mut buf = [0_u8; MAX_BEACON_BYTES];
            loop {
                if !rx_running.lock().is_ok_and(|g| *g) {
                    break;
                }
                match tokio::time::timeout(Duration::from_secs(1), rx_sock.recv_from(&mut buf))
                    .await
                {
                    Ok(Ok((len, src))) => {
                        if let Ok(ann) =
                            serde_json::from_slice::<DiscoveryAnnouncement>(&buf[..len])
                        {
                            let my_profile = rx_profile.lock().ok().map(|p| p.clone());
                            if let Some(ref p) = my_profile {
                                if ann.device_id == p.device_id {
                                    continue;
                                }
                            }
                            rx_recv_count.fetch_add(1, Ordering::Relaxed);
                            let changed = rx_registry.upsert_from_announcement(&ann, src.ip());
                            if changed {
                                let _ =
                                    rx_tx.send(rx_registry.active_peers(Duration::from_secs(
                                        DEFAULT_PEER_TTL_SECONDS,
                                    )));
                            }
                            if ann.announce {
                                if let Some(p) = my_profile {
                                    let reply = DiscoveryAnnouncement {
                                        protocol_version: String::from(PROTOCOL_VERSION),
                                        device_id: p.device_id,
                                        alias: p.alias,
                                        platform: p.platform,
                                        port: p.transfer_port,
                                        fingerprint: p.fingerprint,
                                        announce: false,
                                        capabilities: DiscoveryCapabilities::default(),
                                    };
                                    if let Ok(bytes) = serde_json::to_vec(&reply) {
                                        if rx_sock.send_to(&bytes, src).await.is_ok()
                                            || rx_send_sock.send_to(&bytes, src).await.is_ok()
                                        {
                                            rx_sent_count.fetch_add(1, Ordering::Relaxed);
                                        }
                                        let std_target =
                                            SocketAddr::new(src.ip(), p.discovery_port);
                                        if std_target != src
                                            && rx_sock.send_to(&bytes, std_target).await.is_ok()
                                        {
                                            rx_sent_count.fetch_add(1, Ordering::Relaxed);
                                        }
                                    }
                                }
                            }
                        }
                    }
                    Ok(Err(e)) => {
                        if let Ok(mut g) = rx_err.lock() {
                            *g = Some(format!("UDP discovery recv error: {e}"));
                        }
                    }
                    Err(_) => {
                        let pruned = rx_registry
                            .prune_expired(Duration::from_secs(DEFAULT_PEER_TTL_SECONDS));
                        if pruned > 0 {
                            let _ = rx_tx.send(
                                rx_registry
                                    .active_peers(Duration::from_secs(DEFAULT_PEER_TTL_SECONDS)),
                            );
                        }
                    }
                }
            }
        })
    }

    #[allow(clippy::too_many_lines)]
    fn spawn_announcer_task(
        &self,
        tx_rx_sock: Arc<UdpSocket>,
        tx_sock: Arc<UdpSocket>,
    ) -> JoinHandle<()> {
        let tx_profile = Arc::clone(&self.profile);
        let tx_registry = self.registry.clone();
        let tx_running = Arc::clone(&self.running);
        let tx_notify = Arc::clone(&self.notify_announce);
        let tx_force = Arc::clone(&self.force_announce);
        let tx_mcast_joined = Arc::clone(&self.multicast_joined);
        let tx_sent_count = Arc::clone(&self.packets_sent);
        let tx_err = Arc::clone(&self.last_error);

        tokio::spawn(async move {
            let mut known_ips: HashSet<Ipv4Addr> = HashSet::new();
            let mut iface_sockets: HashMap<Ipv4Addr, Arc<UdpSocket>> = HashMap::new();
            let mut tick = 0_u64;
            loop {
                if !tx_running.lock().is_ok_and(|g| *g) {
                    break;
                }

                let ifaces = detect_active_interfaces();
                let current_ips: HashSet<Ipv4Addr> = ifaces
                    .iter()
                    .filter(|i| !i.is_virtual)
                    .filter_map(|i| i.ip.parse::<Ipv4Addr>().ok())
                    .collect();
                if current_ips != known_ips {
                    known_ips = current_ips.clone();
                    iface_sockets.retain(|ip, _| current_ips.contains(ip));
                    for ip in &current_ips {
                        if !iface_sockets.contains_key(ip) {
                            if let Ok(std_iface_sock) = build_interface_sender_socket(*ip) {
                                if let Ok(async_sock) = UdpSocket::from_std(std_iface_sock) {
                                    iface_sockets.insert(*ip, Arc::new(async_sock));
                                }
                            }
                        }
                    }
                    if let Some(p) = tx_profile.lock().ok().map(|g| g.clone()) {
                        let joined =
                            rejoin_multicast_interfaces(&tx_rx_sock, p.multicast_addr, &ifaces);
                        tx_mcast_joined.store(joined, Ordering::Relaxed);
                    }
                }

                if let Some(p) = tx_profile.lock().ok().map(|g| g.clone()) {
                    let forced = tx_force.swap(false, Ordering::Relaxed);
                    let solicit_reply = forced || tick < 5 || tick % 5 == 0;
                    let ann = DiscoveryAnnouncement {
                        protocol_version: String::from(PROTOCOL_VERSION),
                        device_id: p.device_id.clone(),
                        alias: p.alias.clone(),
                        platform: p.platform,
                        port: p.transfer_port,
                        fingerprint: p.fingerprint.clone(),
                        announce: solicit_reply,
                        capabilities: DiscoveryCapabilities::default(),
                    };
                    tick = tick.wrapping_add(1);

                    if let Ok(payload) = serde_json::to_vec(&ann) {
                        let mut sent_this_tick = 0_u64;

                        // Send multicast, directed subnet broadcast, and limited broadcast out of EVERY
                        // physical/hotspot IPv4 interface so multi-NIC / cellular+Wi-Fi hosts don't route
                        // announcements solely through a virtual or default interface.
                        for iface in ifaces.iter().filter(|i| !i.is_virtual) {
                            let Ok(iface_ip) = iface.ip.parse::<Ipv4Addr>() else {
                                continue;
                            };
                            let sender = iface_sockets.get(&iface_ip).unwrap_or(&tx_sock);
                            let mcast_target = SocketAddr::V4(SocketAddrV4::new(
                                p.multicast_addr,
                                p.discovery_port,
                            ));
                            if sender.send_to(&payload, mcast_target).await.is_ok() {
                                sent_this_tick += 1;
                            }
                            if let Some(ref bcast_str) = iface.broadcast {
                                if let Ok(bcast_ip) = bcast_str.parse::<Ipv4Addr>() {
                                    let bcast_target = SocketAddr::V4(SocketAddrV4::new(
                                        bcast_ip,
                                        p.discovery_port,
                                    ));
                                    if sender.send_to(&payload, bcast_target).await.is_ok() {
                                        sent_this_tick += 1;
                                    }
                                }
                            }
                            let global_bcast = SocketAddr::V4(SocketAddrV4::new(
                                Ipv4Addr::BROADCAST,
                                p.discovery_port,
                            ));
                            if sender.send_to(&payload, global_bcast).await.is_ok() {
                                sent_this_tick += 1;
                            }
                        }

                        if ifaces.iter().all(|i| i.is_virtual) {
                            let mcast_target = SocketAddr::V4(SocketAddrV4::new(
                                p.multicast_addr,
                                p.discovery_port,
                            ));
                            if tx_sock.send_to(&payload, mcast_target).await.is_ok() {
                                sent_this_tick += 1;
                            }
                        }

                        for peer in
                            tx_registry.active_peers(Duration::from_secs(DEFAULT_PEER_TTL_SECONDS))
                        {
                            if let Ok(peer_ip) = peer.primary_ip.parse::<IpAddr>() {
                                let target = SocketAddr::new(peer_ip, p.discovery_port);
                                if tx_rx_sock.send_to(&payload, target).await.is_ok()
                                    || tx_sock.send_to(&payload, target).await.is_ok()
                                {
                                    sent_this_tick += 1;
                                }
                            }
                        }

                        if sent_this_tick > 0 {
                            tx_sent_count.fetch_add(sent_this_tick, Ordering::Relaxed);
                            if let Ok(mut g) = tx_err.lock() {
                                *g = None;
                            }
                        } else if ifaces.is_empty() {
                            if let Ok(mut g) = tx_err.lock() {
                                *g = Some(String::from(
                                    "No active local network interface detected.",
                                ));
                            }
                        }
                    }
                }

                tokio::select! {
                    () = tokio::time::sleep(Duration::from_secs(2)) => {}
                    () = tx_notify.notified() => {}
                }
            }
        })
    }

    pub fn stop(&self) {
        if let Ok(mut r) = self.running.lock() {
            *r = false;
        }
        self.notify_announce.notify_waiters();
        if let Ok(mut tasks) = self.tasks.lock() {
            for handle in tasks.drain(..) {
                handle.abort();
            }
        }
    }

    #[must_use]
    pub fn diagnostics(&self) -> DiscoveryDiagnostics {
        let p = self.profile.lock().ok().map(|g| g.clone());
        let running = self.running.lock().is_ok_and(|g| *g);
        let last_error = self.last_error.lock().ok().and_then(|g| g.clone());
        let active_peer_count = self
            .registry
            .active_peers(Duration::from_secs(DEFAULT_PEER_TTL_SECONDS))
            .len();
        DiscoveryDiagnostics {
            running,
            discovery_port: p
                .as_ref()
                .map_or(DEFAULT_DISCOVERY_PORT, |x| x.discovery_port),
            multicast_group: p.map_or_else(
                || String::from(DEFAULT_MULTICAST_ADDR),
                |x| x.multicast_addr.to_string(),
            ),
            multicast_joined: self.multicast_joined.load(Ordering::Relaxed),
            active_interfaces: detect_active_interfaces(),
            last_error,
            active_peer_count,
            packets_sent: self.packets_sent.load(Ordering::Relaxed),
            packets_received: self.packets_received.load(Ordering::Relaxed),
        }
    }
}

/// Enumerate candidate IPv4 peers on local non-virtual private subnets (strictly capped to the
/// local `/24` window per adapter + gateway `.1`), never inventing remote or internet hosts.
#[must_use]
pub fn collect_lan_probe_candidates() -> Vec<Ipv4Addr> {
    let ifaces = detect_active_interfaces();
    let own_ips: HashSet<Ipv4Addr> = ifaces
        .iter()
        .filter_map(|i| i.ip.parse::<Ipv4Addr>().ok())
        .collect();

    let mut priority_gateways = Vec::new();
    let mut subnet_hosts = Vec::new();
    let mut seen = HashSet::new();

    for iface in ifaces.iter().filter(|i| !i.is_virtual) {
        let Ok(ip) = iface.ip.parse::<Ipv4Addr>() else {
            continue;
        };
        if !ip.is_private() {
            continue;
        }
        let mask_u32 = iface
            .netmask
            .as_deref()
            .and_then(|m| m.parse::<Ipv4Addr>().ok())
            .map_or(0xFFFF_FF00_u32, u32::from);

        let ip_u32 = u32::from(ip);
        let super_net = ip_u32 & mask_u32;
        let super_gw = Ipv4Addr::from(super_net | 1);
        if !own_ips.contains(&super_gw) && seen.insert(super_gw) {
            priority_gateways.push(super_gw);
        }

        let effective_mask = if !mask_u32 >= 256 {
            0xFFFF_FF00_u32
        } else {
            mask_u32
        };
        let net_base = ip_u32 & effective_mask;
        let host_span = (!effective_mask).min(255);
        if host_span < 2 {
            continue;
        }

        let local_gw = Ipv4Addr::from(net_base | 1);
        if !own_ips.contains(&local_gw) && seen.insert(local_gw) {
            priority_gateways.push(local_gw);
        }

        for offset in 1..host_span {
            let cand = Ipv4Addr::from(net_base | offset);
            if !own_ips.contains(&cand) && seen.insert(cand) {
                subnet_hosts.push(cand);
            }
        }
    }

    priority_gateways.extend(subnet_hosts);
    priority_gateways
}

fn build_multicast_udp_socket(
    port: u16,
    multicast_addr: Ipv4Addr,
) -> std::io::Result<(std::net::UdpSocket, bool)> {
    let sock = Socket::new(Domain::IPV4, Type::DGRAM, Some(Protocol::UDP))?;
    sock.set_reuse_address(true)?;
    #[cfg(all(unix, not(target_os = "solaris"), not(target_os = "illumos")))]
    {
        let _ = sock.set_reuse_port(true);
    }
    sock.set_nonblocking(true)?;
    sock.set_broadcast(true)?;
    sock.set_multicast_loop_v4(true)?;
    sock.set_multicast_ttl_v4(2)?;

    let bind_addr = SocketAddrV4::new(Ipv4Addr::UNSPECIFIED, port);
    sock.bind(&bind_addr.into())?;

    let mut joined_any = false;
    for iface in detect_active_interfaces() {
        if !iface.is_virtual {
            if let Ok(ip) = iface.ip.parse::<Ipv4Addr>() {
                if sock.join_multicast_v4(&multicast_addr, &ip).is_ok() {
                    joined_any = true;
                }
            }
        }
    }
    if !joined_any
        && sock
            .join_multicast_v4(&multicast_addr, &Ipv4Addr::UNSPECIFIED)
            .is_ok()
    {
        joined_any = true;
    }
    let _ = sock.join_multicast_v4(&multicast_addr, &Ipv4Addr::LOCALHOST);

    Ok((sock.into(), joined_any))
}

fn build_sender_udp_socket() -> std::io::Result<std::net::UdpSocket> {
    let sock = Socket::new(Domain::IPV4, Type::DGRAM, Some(Protocol::UDP))?;
    sock.set_nonblocking(true)?;
    sock.set_broadcast(true)?;
    sock.set_multicast_loop_v4(true)?;
    sock.set_multicast_ttl_v4(2)?;
    let bind_addr = SocketAddrV4::new(Ipv4Addr::UNSPECIFIED, 0);
    sock.bind(&bind_addr.into())?;
    Ok(sock.into())
}

fn build_interface_sender_socket(local_ip: Ipv4Addr) -> std::io::Result<std::net::UdpSocket> {
    let sock = Socket::new(Domain::IPV4, Type::DGRAM, Some(Protocol::UDP))?;
    sock.set_nonblocking(true)?;
    sock.set_broadcast(true)?;
    sock.set_multicast_loop_v4(true)?;
    sock.set_multicast_ttl_v4(2)?;
    let _ = sock.set_multicast_if_v4(&local_ip);
    let bind_addr = SocketAddrV4::new(local_ip, 0);
    sock.bind(&bind_addr.into())?;
    Ok(sock.into())
}

fn rejoin_multicast_interfaces(
    sock: &UdpSocket,
    multicast_addr: Ipv4Addr,
    ifaces: &[NetworkInterfaceInfo],
) -> bool {
    let mut joined_any = false;
    for iface in ifaces {
        if !iface.is_virtual {
            if let Ok(ip) = iface.ip.parse::<Ipv4Addr>() {
                if sock.join_multicast_v4(multicast_addr, ip).is_ok() {
                    joined_any = true;
                }
            }
        }
    }
    if !joined_any
        && sock
            .join_multicast_v4(multicast_addr, Ipv4Addr::UNSPECIFIED)
            .is_ok()
    {
        joined_any = true;
    }
    let _ = sock.join_multicast_v4(multicast_addr, Ipv4Addr::LOCALHOST);
    joined_any
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::{
        detect_active_interfaces, DiscoveryAnnouncement, DiscoveryService, LocalDiscoveryProfile,
        PeerRegistry,
    };
    use fastdrop_protocol::{DeviceType, DiscoveryCapabilities, PROTOCOL_VERSION};
    use std::net::{IpAddr, Ipv4Addr};
    use std::time::Duration;
    use tokio::net::UdpSocket;

    #[test]
    fn upserts_deduplicated_peers_using_real_source_ip() {
        let registry = PeerRegistry::new();
        let ann = DiscoveryAnnouncement {
            protocol_version: String::from(PROTOCOL_VERSION),
            device_id: String::from("peer-android-1"),
            alias: String::from("Pixel 8"),
            platform: DeviceType::Android,
            port: 53317,
            fingerprint: String::from("sha256:abc"),
            announce: true,
            capabilities: DiscoveryCapabilities::default(),
        };

        let src_ip = IpAddr::V4(Ipv4Addr::new(192, 168, 1, 42));
        assert!(registry.upsert_from_announcement(&ann, src_ip));
        assert!(!registry.upsert_from_announcement(&ann, src_ip));

        let peers = registry.active_peers(Duration::from_secs(10));
        assert_eq!(1, peers.len());
        assert_eq!("192.168.1.42", peers[0].primary_ip);
        assert_eq!(vec!["192.168.1.42:53317"], peers[0].addresses);
    }

    #[test]
    fn detects_real_os_interfaces_without_fakes() {
        let ifaces = detect_active_interfaces();
        for iface in ifaces {
            assert_ne!("127.0.0.1", iface.ip);
            assert!(!iface.ip.starts_with("169.254."));
        }
    }

    #[test]
    fn collects_lan_probe_candidates_without_own_ips() {
        let candidates = super::collect_lan_probe_candidates();
        let own_ips: std::collections::HashSet<String> = detect_active_interfaces()
            .into_iter()
            .map(|i| i.ip)
            .collect();
        for c in candidates {
            assert!(c.is_private());
            assert!(!own_ips.contains(&c.to_string()));
        }
    }

    #[test]
    fn upsert_verified_peer_updates_existing_and_dedups() {
        let registry = PeerRegistry::new();
        let peer = super::PeerInfo::new(
            String::from("peer-1"),
            String::from("Phone"),
            DeviceType::Android,
            53317,
            String::from("sha256:123"),
            String::from("10.40.89.93"),
        );
        assert!(registry.upsert_verified_peer(peer.clone()));
        assert!(!registry.upsert_verified_peer(peer));
        assert_eq!(1, registry.active_peers(Duration::from_secs(10)).len());
    }

    #[tokio::test]
    async fn discovery_service_receives_announcement_and_replies() {
        let port = 54322_u16;
        let svc_a = DiscoveryService::new(LocalDiscoveryProfile {
            device_id: String::from("dev-alpha"),
            alias: String::from("Alpha PC"),
            platform: DeviceType::Windows,
            transfer_port: 53317,
            discovery_port: port,
            fingerprint: String::from("sha256:1111"),
            multicast_addr: Ipv4Addr::new(224, 0, 0, 167),
        });
        svc_a.start().expect("start A");

        let peer_sock = UdpSocket::bind("127.0.0.1:0").await.expect("bind peer");
        let ann = DiscoveryAnnouncement {
            protocol_version: String::from(PROTOCOL_VERSION),
            device_id: String::from("dev-beta"),
            alias: String::from("Beta Phone"),
            platform: DeviceType::Android,
            port: 53319,
            fingerprint: String::from("sha256:2222"),
            announce: true,
            capabilities: DiscoveryCapabilities::default(),
        };
        let bytes = serde_json::to_vec(&ann).expect("serialize");
        peer_sock
            .send_to(&bytes, format!("127.0.0.1:{port}"))
            .await
            .expect("send ann");

        let mut buf = [0_u8; 4096];
        let (len, _) = tokio::time::timeout(Duration::from_secs(3), peer_sock.recv_from(&mut buf))
            .await
            .expect("reply timeout")
            .expect("recv reply");
        let reply: DiscoveryAnnouncement =
            serde_json::from_slice(&buf[..len]).expect("decode reply");
        assert_eq!("dev-alpha", reply.device_id);

        let peers = svc_a.registry().active_peers(Duration::from_secs(10));
        assert!(peers.iter().any(|p| p.device_id == "dev-beta"));

        svc_a.stop();
    }
}
