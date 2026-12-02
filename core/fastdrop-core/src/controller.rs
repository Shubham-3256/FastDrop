#![forbid(unsafe_code)]
#![doc = "Unified `FastDrop` 2.0 Application Controller integrating discovery, TLS identity, HTTPS transfer, SQLite persistence, and network diagnostics."]

use crate::db::{AppSettingsRecord, LocalDatabase, TransferHistoryRecord, TrustedDeviceRecord};
use fastdrop_crypto::DeviceTlsIdentity;
use fastdrop_discovery::{
    collect_lan_probe_candidates, detect_active_interfaces, DiscoveryDiagnostics, DiscoveryService,
    LocalDiscoveryProfile, NetworkInterfaceInfo, PeerInfo, DEFAULT_PEER_TTL_SECONDS,
};
use fastdrop_observability::{init_tracing, LogEntry, LogLevel, MetricsCollector};
use fastdrop_protocol::{
    DeviceInfoDto, DeviceType, DuplicatePolicy, TransferProtocolMode, TransferState,
    DEFAULT_DISCOVERY_PORT, DEFAULT_MULTICAST_ADDR, DEFAULT_TRANSFER_PORT, PROTOCOL_VERSION,
};
use fastdrop_storage::available_space_bytes;
use fastdrop_transfer::{
    hash_outbound_file, probe_peer_device, send_files_with_options, BrowserGatewayServer,
    BrowserGatewayStatus, GatewaySharedFile, OutboundFileSpec, ReceiverConfig,
    TransferClientIdentity, TransferDispatchOptions, TransferEvent, TransferServer,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::runtime::{Builder as RuntimeBuilder, Handle, Runtime};
use tokio::sync::broadcast;

#[derive(Debug, Clone)]
pub struct ControllerConfig {
    pub data_dir: PathBuf,
    pub download_dir: PathBuf,
    pub default_alias: String,
    pub platform: DeviceType,
    pub transfer_port: u16,
    pub discovery_port: u16,
}

impl ControllerConfig {
    #[must_use]
    pub fn new(
        data_dir: impl AsRef<Path>,
        download_dir: impl AsRef<Path>,
        default_alias: String,
        platform: DeviceType,
    ) -> Self {
        Self {
            data_dir: data_dir.as_ref().to_path_buf(),
            download_dir: download_dir.as_ref().to_path_buf(),
            default_alias,
            platform,
            transfer_port: DEFAULT_TRANSFER_PORT,
            discovery_port: DEFAULT_DISCOVERY_PORT,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferProgressSnapshot {
    pub transfer_id: Option<String>,
    pub is_sender: bool,
    pub state: TransferState,
    pub bytes_transferred: u64,
    pub total_bytes: u64,
    pub current_file: String,
    pub file_index: u32,
    pub total_files: u32,
    pub speed_mbps: f64,
    pub eta_seconds: u64,
    pub sas_code: Option<String>,
    pub remote_peer_name: Option<String>,
    pub error_message: Option<String>,
}

impl Default for TransferProgressSnapshot {
    fn default() -> Self {
        Self {
            transfer_id: None,
            is_sender: true,
            state: TransferState::Idle,
            bytes_transferred: 0,
            total_bytes: 0,
            current_file: String::new(),
            file_index: 0,
            total_files: 0,
            speed_mbps: 0.0,
            eta_seconds: 0,
            sas_code: None,
            remote_peer_name: None,
            error_message: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkDiagnosticsReport {
    pub app_version: String,
    pub protocol_version: String,
    pub device_id: String,
    pub alias: String,
    pub platform: DeviceType,
    pub fingerprint: String,
    pub transfer_server_running: bool,
    pub transfer_port: u16,
    pub transfer_server_error: Option<String>,
    pub discovery: DiscoveryDiagnostics,
    pub primary_ip: Option<String>,
    pub download_dir: String,
    pub available_storage_bytes: Option<u64>,
    pub storage_error: Option<String>,
    pub troubleshooting_hints: Vec<String>,
    pub recent_logs: Vec<LogEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalDeviceSummary {
    pub device_id: String,
    pub alias: String,
    pub platform: DeviceType,
    pub fingerprint: String,
    pub transfer_port: u16,
    pub discovery_port: u16,
    pub download_dir: String,
    pub primary_ip: Option<String>,
    pub is_hotspot: bool,
    pub hotspot_type: Option<String>,
}

pub struct FastDropController {
    runtime: Option<Runtime>,
    rt_handle: Handle,
    db: Arc<LocalDatabase>,
    identity: Arc<DeviceTlsIdentity>,
    device_id: String,
    settings: Mutex<AppSettingsRecord>,
    discovery: Arc<DiscoveryService>,
    server: Arc<TransferServer>,
    gateway: Arc<BrowserGatewayServer>,
    metrics: MetricsCollector,
    snapshot: Arc<Mutex<TransferProgressSnapshot>>,
    is_paused: Arc<AtomicBool>,
    is_cancelled: Arc<AtomicBool>,
    lan_scan_in_flight: Arc<AtomicBool>,
    events_tx: broadcast::Sender<TransferEvent>,
}

impl FastDropController {
    /// Initialize the unified `FastDrop` 2.0 controller, SQLite database, and TLS identity.
    ///
    /// # Errors
    ///
    /// Returns error string if database, TLS identity, or Tokio runtime fails to initialize.
    #[allow(clippy::needless_pass_by_value)]
    pub fn new(config: ControllerConfig) -> Result<Self, String> {
        init_tracing();

        let (runtime, rt_handle) = if let Ok(h) = Handle::try_current() {
            (None, h)
        } else {
            let rt = RuntimeBuilder::new_multi_thread()
                .enable_all()
                .thread_name("fastdrop-core")
                .build()
                .map_err(|e| format!("Failed creating Tokio runtime: {e}"))?;
            let h = rt.handle().clone();
            (Some(rt), h)
        };

        let db = Arc::new(LocalDatabase::open(&config.data_dir.join("fastdrop.db"))?);
        let device_id = db.load_or_create_device_id(&config.default_alias, config.platform)?;

        let defaults = AppSettingsRecord {
            alias: config.default_alias.clone(),
            download_dir: config.download_dir.display().to_string(),
            theme: String::from("system"),
            transfer_port: config.transfer_port,
            discovery_port: config.discovery_port,
            requires_approval: true,
            duplicate_policy: DuplicatePolicy::KeepBoth,
            browser_gateway_enabled: false,
            transfer_protocol: TransferProtocolMode::Auto,
        };
        let settings = db.load_settings(&defaults)?;

        let identity = Arc::new(
            DeviceTlsIdentity::load_or_create(
                &config.data_dir.join("identity"),
                &device_id,
                &settings.alias,
            )
            .map_err(|e| format!("TLS identity error: {e:?}"))?,
        );

        let multicast_addr: Ipv4Addr = DEFAULT_MULTICAST_ADDR
            .parse()
            .unwrap_or_else(|_| Ipv4Addr::new(224, 0, 0, 167));

        let discovery = DiscoveryService::new(LocalDiscoveryProfile {
            device_id: device_id.clone(),
            alias: settings.alias.clone(),
            platform: config.platform,
            transfer_port: settings.transfer_port,
            discovery_port: settings.discovery_port,
            fingerprint: identity.fingerprint.clone(),
            multicast_addr,
        });

        let (events_tx, _) = broadcast::channel(256);

        let server = Arc::new(TransferServer::new(
            ReceiverConfig {
                device_id: device_id.clone(),
                alias: settings.alias.clone(),
                platform: config.platform,
                port: settings.transfer_port,
                download_dir: PathBuf::from(&settings.download_dir),
                requires_approval: settings.requires_approval,
                duplicate_policy: settings.duplicate_policy,
            },
            Arc::clone(&identity),
            events_tx.clone(),
        ));

        let gateway = Arc::new(BrowserGatewayServer::new(
            settings.alias.clone(),
            PathBuf::from(&settings.download_dir),
            settings.duplicate_policy,
        ));

        let snapshot = Arc::new(Mutex::new(TransferProgressSnapshot::default()));
        let metrics = MetricsCollector::new();
        metrics.log_event(
            LogLevel::Info,
            "CORE",
            format!("FastDrop 2.0 core initialized (device_id={device_id})"),
        );

        let ctrl = Self {
            runtime,
            rt_handle,
            db,
            identity,
            device_id,
            settings: Mutex::new(settings),
            discovery: Arc::new(discovery),
            server,
            gateway,
            metrics,
            snapshot,
            is_paused: Arc::new(AtomicBool::new(false)),
            is_cancelled: Arc::new(AtomicBool::new(false)),
            lan_scan_in_flight: Arc::new(AtomicBool::new(false)),
            events_tx,
        };

        ctrl.sync_trusted_peers_to_server();
        ctrl.spawn_event_listener();

        Ok(ctrl)
    }

    #[allow(clippy::too_many_lines)]
    fn spawn_event_listener(&self) {
        let mut rx = self.events_tx.subscribe();
        let snap_arc = Arc::clone(&self.snapshot);
        let db_arc = Arc::clone(&self.db);
        let metrics = self.metrics.clone();

        self.rt_handle.spawn(async move {
            let mut meta_map: HashMap<String, (String, u64, u32)> = HashMap::new();
            while let Ok(ev) = rx.recv().await {
                match ev {
                    TransferEvent::StateChanged {
                        transfer_id,
                        is_sender,
                        state,
                        peer_name,
                        sas_code,
                        error,
                    } => {
                        let (mut total, mut xfer, mut files, mut summary) =
                            (0, 0, 1, String::new());
                        if let Ok(mut s) = snap_arc.lock() {
                            s.transfer_id = Some(transfer_id.clone());
                            s.is_sender = is_sender;
                            s.state = state;
                            s.remote_peer_name = Some(peer_name.clone());
                            if sas_code.is_some() {
                                s.sas_code = sas_code;
                            }
                            if state == TransferState::Completed && s.total_bytes > 0 {
                                s.bytes_transferred = s.total_bytes;
                                s.eta_seconds = 0;
                            }
                            s.error_message.clone_from(&error);
                            total = s.total_bytes;
                            xfer = s.bytes_transferred;
                            files = s.total_files.max(1);
                            summary.clone_from(&s.current_file);
                        }
                        if let Some((m_name, m_total, m_files)) = meta_map.get(&transfer_id) {
                            if summary.is_empty() {
                                summary.clone_from(m_name);
                            }
                            if total == 0 {
                                total = *m_total;
                            }
                            files = files.max(*m_files);
                        }
                        if state == TransferState::Completed {
                            xfer = total.max(xfer);
                        }
                        if summary.is_empty() {
                            summary = if files > 1 {
                                format!("{files} files")
                            } else {
                                String::from("Transfer")
                            };
                        }
                        if state.is_terminal() {
                            meta_map.remove(&transfer_id);
                            let _ = db_arc.upsert_transfer_history(
                                &transfer_id,
                                if is_sender { "sent" } else { "received" },
                                "peer",
                                &peer_name,
                                state,
                                total,
                                xfer,
                                files,
                                &summary,
                                error.as_deref(),
                            );
                        }
                    }
                    TransferEvent::IncomingOffer {
                        transfer_id,
                        sender_device_id,
                        sender_alias,
                        total_bytes,
                        file_count,
                        files,
                        ..
                    } => {
                        let first_name = files
                            .first()
                            .map_or_else(String::new, |f| f.relative_path.clone());
                        let summary_label = if file_count > 1 {
                            format!("{first_name} (+{} more)", file_count - 1)
                        } else {
                            first_name.clone()
                        };
                        let fc = u32::try_from(file_count).unwrap_or(1);
                        meta_map.insert(
                            transfer_id.clone(),
                            (summary_label.clone(), total_bytes, fc),
                        );
                        if let Ok(mut s) = snap_arc.lock() {
                            s.transfer_id = Some(transfer_id.clone());
                            s.is_sender = false;
                            s.state = TransferState::AwaitingAcceptance;
                            s.total_bytes = total_bytes;
                            s.bytes_transferred = 0;
                            s.total_files = fc;
                            s.current_file.clone_from(&first_name);
                            s.remote_peer_name = Some(sender_alias.clone());
                            s.error_message = None;
                        }
                        let _ = db_arc.upsert_transfer_history(
                            &transfer_id,
                            "received",
                            &sender_device_id,
                            &sender_alias,
                            TransferState::AwaitingAcceptance,
                            total_bytes,
                            0,
                            fc,
                            &summary_label,
                            None,
                        );
                    }
                    TransferEvent::Progress {
                        transfer_id,
                        is_sender,
                        current_file,
                        file_index,
                        total_files,
                        bytes_transferred,
                        total_bytes,
                        speed_bytes_per_sec,
                        eta_seconds,
                    } => {
                        let fc = u32::try_from(total_files).unwrap_or(1);
                        meta_map.entry(transfer_id.clone()).or_insert_with(|| {
                            let label = if total_files > 1 {
                                format!("{current_file} (+{} more)", total_files - 1)
                            } else {
                                current_file.clone()
                            };
                            (label, total_bytes, fc)
                        });
                        if let Ok(mut s) = snap_arc.lock() {
                            let already_done = s.transfer_id.as_deref() == Some(&transfer_id)
                                && s.state.is_terminal();
                            if !already_done {
                                s.transfer_id = Some(transfer_id);
                                s.is_sender = is_sender;
                                s.state = TransferState::Transferring;
                                s.current_file = current_file;
                                s.file_index = u32::try_from(file_index).unwrap_or(0);
                                s.total_files = fc;
                                s.bytes_transferred = bytes_transferred;
                                s.total_bytes = total_bytes;
                                s.speed_mbps = speed_bytes_per_sec / (1024.0 * 1024.0);
                                s.eta_seconds = eta_seconds;
                            }
                        }
                    }
                    TransferEvent::FileCompleted {
                        transfer_id,
                        relative_path,
                        size_bytes,
                        saved_path,
                        ..
                    } => {
                        if let Some(sp) = saved_path.as_deref() {
                            let _ = db_arc.set_transfer_saved_path(&transfer_id, sp);
                        }
                        metrics.log_event(
                            LogLevel::Info,
                            "TRANSFER",
                            format!("Verified file {relative_path} ({size_bytes} bytes)"),
                        );
                    }
                }
            }
        });
    }

    fn sync_trusted_peers_to_server(&self) {
        if let Ok(list) = self.db.list_trusted_devices() {
            let map: HashMap<String, String> = list
                .into_iter()
                .map(|d| (d.device_id, d.fingerprint))
                .collect();
            let server = Arc::clone(&self.server);
            self.rt_handle.spawn(async move {
                server.set_trusted_peers(map).await;
            });
        }
    }

    #[must_use]
    pub fn subscribe_events(&self) -> broadcast::Receiver<TransferEvent> {
        self.events_tx.subscribe()
    }

    #[must_use]
    pub fn subscribe_peers(&self) -> broadcast::Receiver<Vec<PeerInfo>> {
        self.discovery.subscribe_peers()
    }

    /// Start both the HTTPS transfer server and UDP multicast/broadcast discovery.
    ///
    /// # Errors
    ///
    /// Returns error string if transfer server fails to bind.
    pub fn start_services(&self) -> Result<(), String> {
        let server = Arc::clone(&self.server);
        let bound = self
            .rt_handle
            .block_on(async move { server.start().await })?;
        self.metrics.log_event(
            LogLevel::Info,
            "SERVER",
            format!("HTTPS transfer server listening on {bound}"),
        );

        let _guard = self.rt_handle.enter();
        if let Err(e) = self.discovery.start() {
            self.metrics.log_event(
                LogLevel::Warn,
                "DISCOVERY",
                format!("Discovery warning: {e}"),
            );
        } else {
            self.metrics
                .log_event(LogLevel::Info, "DISCOVERY", "UDP discovery active");
        }

        let settings = self.settings();
        if settings.browser_gateway_enabled {
            let gw_port = settings.transfer_port.saturating_add(2);
            let gw = Arc::clone(&self.gateway);
            self.rt_handle.spawn(async move {
                let _ = gw.start(gw_port).await;
            });
        }

        self.spawn_lan_https_probe();
        self.spawn_peer_keepalive_loop();
        Ok(())
    }

    pub fn stop_services(&self) {
        self.discovery.stop();
        self.server.stop();
        self.gateway.stop();
    }

    /// Start background UDP discovery.
    ///
    /// # Errors
    ///
    /// Returns error string if UDP discovery socket fails to bind.
    pub fn start_discovery(&self) -> Result<(), String> {
        let _guard = self.rt_handle.enter();
        self.discovery.start()
    }

    pub fn refresh_discovery(&self) {
        self.discovery.trigger_announce();
        self.spawn_lan_https_probe();
    }

    fn spawn_lan_https_probe(&self) {
        if self
            .lan_scan_in_flight
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .is_err()
        {
            return;
        }
        let scan_flag = Arc::clone(&self.lan_scan_in_flight);
        let discovery = Arc::clone(&self.discovery);
        let self_device_id = self.device_id.clone();
        let transfer_port = self
            .settings
            .lock()
            .map_or(DEFAULT_TRANSFER_PORT, |s| s.transfer_port);

        self.rt_handle.spawn(async move {
            let candidates = collect_lan_probe_candidates();
            let sem = Arc::new(tokio::sync::Semaphore::new(64));
            let mut handles = Vec::with_capacity(candidates.len());

            for ip in candidates {
                let permit_sem = Arc::clone(&sem);
                let disc = Arc::clone(&discovery);
                let my_id = self_device_id.clone();
                handles.push(tokio::spawn(async move {
                    let Ok(_permit) = permit_sem.acquire_owned().await else {
                        return;
                    };
                    let addr = SocketAddr::new(IpAddr::V4(ip), transfer_port);
                    if let Ok(Ok(stream)) = tokio::time::timeout(
                        Duration::from_millis(320),
                        tokio::net::TcpStream::connect(addr),
                    )
                    .await
                    {
                        drop(stream);
                        if let Ok(info) = probe_peer_device(addr).await {
                            if info.device_id != my_id {
                                let peer = PeerInfo::new(
                                    info.device_id,
                                    info.alias,
                                    info.platform,
                                    info.port,
                                    info.fingerprint,
                                    ip.to_string(),
                                );
                                disc.register_verified_peer(peer);
                            }
                        }
                    }
                }));
            }

            for h in handles {
                let _ = h.await;
            }
            scan_flag.store(false, Ordering::Release);
        });
    }

    fn spawn_peer_keepalive_loop(&self) {
        let discovery = Arc::clone(&self.discovery);
        let scan_flag = Arc::clone(&self.lan_scan_in_flight);
        let self_device_id = self.device_id.clone();
        let transfer_port = self
            .settings
            .lock()
            .map_or(DEFAULT_TRANSFER_PORT, |s| s.transfer_port);

        self.rt_handle.spawn(async move {
            loop {
                tokio::time::sleep(Duration::from_secs(8)).await;
                if !discovery.diagnostics().running {
                    continue;
                }
                let peers = discovery
                    .registry()
                    .active_peers(Duration::from_secs(DEFAULT_PEER_TTL_SECONDS));
                if peers.is_empty() {
                    if scan_flag
                        .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
                        .is_ok()
                    {
                        let candidates = collect_lan_probe_candidates();
                        let sem = Arc::new(tokio::sync::Semaphore::new(64));
                        let mut handles = Vec::with_capacity(candidates.len());
                        for ip in candidates {
                            let permit_sem = Arc::clone(&sem);
                            let disc = Arc::clone(&discovery);
                            let my_id = self_device_id.clone();
                            handles.push(tokio::spawn(async move {
                                let Ok(_permit) = permit_sem.acquire_owned().await else {
                                    return;
                                };
                                let addr = SocketAddr::new(IpAddr::V4(ip), transfer_port);
                                if let Ok(Ok(stream)) = tokio::time::timeout(
                                    Duration::from_millis(320),
                                    tokio::net::TcpStream::connect(addr),
                                )
                                .await
                                {
                                    drop(stream);
                                    if let Ok(info) = probe_peer_device(addr).await {
                                        if info.device_id != my_id {
                                            let peer = PeerInfo::new(
                                                info.device_id,
                                                info.alias,
                                                info.platform,
                                                info.port,
                                                info.fingerprint,
                                                ip.to_string(),
                                            );
                                            disc.register_verified_peer(peer);
                                        }
                                    }
                                }
                            }));
                        }
                        for h in handles {
                            let _ = h.await;
                        }
                        scan_flag.store(false, Ordering::Release);
                    }
                } else {
                    for peer in peers {
                        if let Ok(ip) = peer.primary_ip.parse::<IpAddr>() {
                            let addr = SocketAddr::new(ip, peer.port);
                            if let Ok(info) = probe_peer_device(addr).await {
                                if info.device_id != self_device_id {
                                    discovery.register_verified_peer(PeerInfo::new(
                                        info.device_id,
                                        info.alias,
                                        info.platform,
                                        info.port,
                                        info.fingerprint,
                                        ip.to_string(),
                                    ));
                                }
                            }
                        }
                    }
                }
            }
        });
    }

    pub fn stop_discovery(&self) {
        self.discovery.stop();
    }

    #[must_use]
    pub fn active_peers(&self) -> Vec<PeerInfo> {
        self.discovery
            .registry()
            .active_peers(Duration::from_secs(DEFAULT_PEER_TTL_SECONDS))
    }

    /// Probe a peer manually by IP and port over HTTPS `/v1/device/info` and register it.
    ///
    /// # Errors
    ///
    /// Returns error string if IP parsing, TLS handshake, or probe fails.
    pub fn probe_and_add_peer(&self, ip_or_addr: &str) -> Result<PeerInfo, String> {
        let port = self
            .settings
            .lock()
            .map_or(DEFAULT_TRANSFER_PORT, |s| s.transfer_port);
        let socket_addr: SocketAddr = if let Ok(sa) = ip_or_addr.parse::<SocketAddr>() {
            sa
        } else if let Ok(ip) = ip_or_addr.parse::<IpAddr>() {
            SocketAddr::new(ip, port)
        } else {
            return Err(format!("Invalid IP address or endpoint: '{ip_or_addr}'"));
        };

        let info: DeviceInfoDto = self
            .rt_handle
            .block_on(async move { probe_peer_device(socket_addr).await })?;

        let peer = PeerInfo::new(
            info.device_id,
            info.alias,
            info.platform,
            info.port,
            info.fingerprint,
            socket_addr.ip().to_string(),
        );
        self.discovery.register_verified_peer(peer.clone());
        Ok(peer)
    }

    /// Accept a pending incoming transfer offer.
    ///
    /// # Errors
    ///
    /// Returns error string if offer is not found or cannot transition.
    pub fn accept_offer(&self, transfer_id: &str) -> Result<(), String> {
        let server = Arc::clone(&self.server);
        let tid = transfer_id.to_string();
        self.rt_handle
            .block_on(async move { server.accept_offer(&tid).await })
    }

    /// Reject a pending incoming transfer offer.
    ///
    /// # Errors
    ///
    /// Returns error string if offer is not found.
    pub fn reject_offer(&self, transfer_id: &str) -> Result<(), String> {
        let server = Arc::clone(&self.server);
        let tid = transfer_id.to_string();
        self.rt_handle
            .block_on(async move { server.reject_offer(&tid).await })
    }

    /// Send local disk files to a target peer over pinned HTTPS.
    ///
    /// # Errors
    ///
    /// Returns error string on file read, TLS verification, rejection, or transfer failure.
    #[allow(clippy::too_many_lines)]
    pub fn send_files<P: AsRef<Path>>(
        &self,
        peer_addr: SocketAddr,
        expected_fingerprint: Option<&str>,
        peer_name: Option<&str>,
        files: &[(String, P)],
    ) -> Result<String, String> {
        if files.is_empty() {
            return Err(String::from("No files selected to send"));
        }

        self.is_cancelled.store(false, Ordering::SeqCst);
        self.is_paused.store(false, Ordering::SeqCst);

        // If caller didn't pass fingerprint (e.g. CLI manual IP), probe first
        let (fingerprint, resolved_name) = if let Some(fp) = expected_fingerprint {
            (
                fp.to_string(),
                peer_name.unwrap_or("Target Peer").to_string(),
            )
        } else {
            let info = self
                .rt_handle
                .block_on(async move { probe_peer_device(peer_addr).await })?;
            (info.fingerprint, info.alias)
        };

        let transfer_id = format!("tx_{}", uuid::Uuid::new_v4().simple());
        let specs: Vec<OutboundFileSpec> = self.rt_handle.block_on(async {
            let mut out = Vec::with_capacity(files.len());
            for (idx, (rel_path, disk_path)) in files.iter().enumerate() {
                let p = disk_path.as_ref().to_path_buf();
                let (size_bytes, sha256) = hash_outbound_file(&p)
                    .await
                    .map_err(|e| format!("Failed reading {}: {e}", p.display()))?;
                out.push(OutboundFileSpec {
                    file_id: format!("f_{idx}"),
                    relative_path: rel_path.clone(),
                    disk_path: p,
                    size_bytes,
                    sha256,
                    mime_type: String::from("application/octet-stream"),
                });
            }
            Ok::<_, String>(out)
        })?;

        let total_bytes: u64 = specs.iter().map(|s| s.size_bytes).sum();
        let file_count = u32::try_from(specs.len()).unwrap_or(0);
        let summary_name = if specs.len() == 1 {
            specs[0].relative_path.clone()
        } else {
            format!("{} files", specs.len())
        };

        let _ = self.db.upsert_transfer_history(
            &transfer_id,
            "sent",
            &peer_addr.to_string(),
            &resolved_name,
            TransferState::Connecting,
            total_bytes,
            0,
            file_count,
            &summary_name,
            None,
        );

        let settings_snap = self.settings();
        let client_id = TransferClientIdentity {
            device_id: self.device_id.clone(),
            alias: settings_snap.alias,
            platform: DeviceType::current_os(),
            fingerprint: self.identity.fingerprint.clone(),
        };

        let pause_flag = Arc::clone(&self.is_paused);
        let cancel_flag = Arc::clone(&self.is_cancelled);
        let events_tx = self.events_tx.clone();
        let tid_clone = transfer_id.clone();

        let transfer_protocol = self.settings().transfer_protocol;
        let res = self.rt_handle.block_on(async move {
            send_files_with_options(
                tid_clone,
                peer_addr,
                fingerprint,
                resolved_name,
                client_id,
                specs,
                pause_flag,
                cancel_flag,
                events_tx,
                TransferDispatchOptions {
                    protocol: transfer_protocol,
                    max_streams: 4,
                },
            )
            .await
        });

        match res {
            Ok(()) => Ok(transfer_id),
            Err(e) => {
                let already_terminal = self.snapshot.lock().is_ok_and(|s| s.state.is_terminal());
                if !already_terminal {
                    let _ = self.events_tx.send(TransferEvent::StateChanged {
                        transfer_id: transfer_id.clone(),
                        is_sender: true,
                        state: TransferState::Failed,
                        peer_name: peer_name.unwrap_or("Target Peer").to_string(),
                        sas_code: None,
                        error: Some(e.clone()),
                    });
                }
                let _ = self.db.upsert_transfer_history(
                    &transfer_id,
                    "sent",
                    &peer_addr.to_string(),
                    peer_name.unwrap_or("Target Peer"),
                    TransferState::Failed,
                    total_bytes,
                    0,
                    file_count,
                    &summary_name,
                    Some(&e),
                );
                Err(e)
            }
        }
    }

    pub fn dismiss_transfer(&self) {
        if let Ok(mut s) = self.snapshot.lock() {
            if s.state.is_terminal() || s.state == TransferState::Idle {
                *s = TransferProgressSnapshot::default();
            }
        }
    }

    pub fn pause_transfer(&self) {
        self.is_paused.store(true, Ordering::SeqCst);
        if let Ok(mut s) = self.snapshot.lock() {
            if s.state == TransferState::Transferring {
                s.state = TransferState::Paused;
            }
        }
    }

    pub fn resume_transfer(&self) {
        self.is_paused.store(false, Ordering::SeqCst);
        if let Ok(mut s) = self.snapshot.lock() {
            if s.state == TransferState::Paused {
                s.state = TransferState::Transferring;
            }
        }
    }

    pub fn cancel_transfer(&self, transfer_id: Option<&str>) {
        self.is_cancelled.store(true, Ordering::SeqCst);
        if let Some(tid) = transfer_id {
            let server = Arc::clone(&self.server);
            let tid_s = tid.to_string();
            self.rt_handle.spawn(async move {
                server.cancel_incoming(&tid_s).await;
            });
        }
        if let Ok(mut s) = self.snapshot.lock() {
            s.state = TransferState::Cancelled;
            s.error_message = Some(String::from("Cancelled"));
        }
    }

    #[must_use]
    pub fn progress_snapshot(&self) -> TransferProgressSnapshot {
        self.snapshot
            .lock()
            .map_or_else(|_| TransferProgressSnapshot::default(), |g| g.clone())
    }

    #[must_use]
    pub fn local_device_summary(&self) -> LocalDeviceSummary {
        let settings = self.settings();
        let ifaces = detect_active_interfaces();
        let primary = ifaces
            .iter()
            .find(|i| !i.is_virtual)
            .or_else(|| ifaces.first());
        LocalDeviceSummary {
            device_id: self.device_id.clone(),
            alias: settings.alias,
            platform: DeviceType::current_os(),
            fingerprint: self.identity.fingerprint.clone(),
            transfer_port: settings.transfer_port,
            discovery_port: settings.discovery_port,
            download_dir: settings.download_dir,
            primary_ip: primary.map(|i| i.ip.clone()),
            is_hotspot: primary.is_some_and(|i| i.is_hotspot),
            hotspot_type: primary.and_then(|i| i.hotspot_type.clone()),
        }
    }

    #[must_use]
    pub fn settings(&self) -> AppSettingsRecord {
        self.settings.lock().map_or_else(
            |_| AppSettingsRecord {
                alias: String::from("FastDrop Device"),
                download_dir: String::new(),
                theme: String::from("system"),
                transfer_port: DEFAULT_TRANSFER_PORT,
                discovery_port: DEFAULT_DISCOVERY_PORT,
                requires_approval: true,
                duplicate_policy: DuplicatePolicy::KeepBoth,
                browser_gateway_enabled: false,
                transfer_protocol: TransferProtocolMode::Auto,
            },
            |g| g.clone(),
        )
    }

    /// Update and persist settings in SQLite and live services.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite write error.
    pub fn update_settings(&self, new_settings: AppSettingsRecord) -> Result<(), String> {
        self.db.save_settings(&new_settings)?;
        if let Ok(mut g) = self.settings.lock() {
            *g = new_settings.clone();
        }
        self.discovery.update_alias(new_settings.alias.clone());
        let server = Arc::clone(&self.server);
        let gateway = Arc::clone(&self.gateway);
        let dl = PathBuf::from(&new_settings.download_dir);
        let dl_gw = dl.clone();
        let gw_alias = new_settings.alias.clone();
        let gw_policy = new_settings.duplicate_policy;
        let gw_enabled = new_settings.browser_gateway_enabled;
        let gw_port = new_settings.transfer_port.saturating_add(2);
        self.rt_handle.spawn(async move {
            server
                .update_config(
                    Some(new_settings.alias),
                    Some(dl),
                    Some(new_settings.requires_approval),
                    Some(new_settings.duplicate_policy),
                )
                .await;
            gateway.update_config(gw_alias, dl_gw, gw_policy).await;
            if gw_enabled {
                let _ = gateway.start(gw_port).await;
            } else {
                gateway.stop();
            }
        });
        Ok(())
    }

    /// Stage files currently queued in the desktop UI so authorized browser peers can download them.
    pub fn set_gateway_shared_files(&self, files: Vec<GatewaySharedFile>) {
        let gw = Arc::clone(&self.gateway);
        self.rt_handle.spawn(async move {
            gw.set_shared_files(files).await;
        });
    }

    /// Return current status, URL, and one-time access token for the optional Browser Gateway.
    #[must_use]
    pub fn gateway_status(&self) -> BrowserGatewayStatus {
        let settings = self.settings();
        let bound = self.gateway.bound_addr();
        let gw = Arc::clone(&self.gateway);
        let token = self.rt_handle.block_on(async move { gw.token().await });
        let port = bound.map_or_else(|| settings.transfer_port.saturating_add(2), |a| a.port());
        let primary_ip = self
            .active_interfaces()
            .into_iter()
            .find(|i| !i.is_virtual)
            .map(|i| i.ip);
        let url = if bound.is_some() {
            primary_ip.map(|ip| format!("http://{ip}:{port}/?token={token}"))
        } else {
            None
        };
        BrowserGatewayStatus {
            enabled: settings.browser_gateway_enabled,
            running: bound.is_some(),
            port,
            token,
            url,
            last_error: self.gateway.last_error(),
        }
    }

    /// Trust a peer fingerprint in SQLite.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn trust_device(
        &self,
        device_id: String,
        alias: String,
        platform: DeviceType,
        fingerprint: String,
    ) -> Result<(), String> {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .ok()
            .and_then(|d| i64::try_from(d.as_millis()).ok())
            .unwrap_or(0);
        self.db.upsert_trusted_device(&TrustedDeviceRecord {
            device_id,
            alias,
            platform,
            fingerprint,
            trusted_at_epoch_ms: now,
        })?;
        self.sync_trusted_peers_to_server();
        Ok(())
    }

    /// Revoke trust for a peer device.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn revoke_trusted_device(&self, device_id: &str) -> Result<(), String> {
        self.db.remove_trusted_device(device_id)?;
        self.sync_trusted_peers_to_server();
        Ok(())
    }

    #[must_use]
    pub fn list_trusted_devices(&self) -> Vec<TrustedDeviceRecord> {
        self.db.list_trusted_devices().unwrap_or_default()
    }

    #[must_use]
    pub fn list_transfer_history(&self) -> Vec<TransferHistoryRecord> {
        self.db.list_transfer_history(200).unwrap_or_default()
    }

    /// Clear local transfer history.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn clear_transfer_history(&self) -> Result<(), String> {
        self.db.clear_transfer_history()
    }

    /// Delete one transfer history entry by ID.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn delete_transfer_history_entry(&self, transfer_id: &str) -> Result<(), String> {
        self.db.delete_transfer_history(transfer_id)
    }

    /// Build real-time network, storage, and service diagnostics report.
    #[must_use]
    pub fn diagnostics_report(&self) -> NetworkDiagnosticsReport {
        let settings = self.settings();
        let disc = self.discovery.diagnostics();
        let server_addr = self.server.bound_addr();
        let server_err = self.server.last_error();

        let primary_ip = disc
            .active_interfaces
            .iter()
            .find(|i| !i.is_virtual)
            .or_else(|| disc.active_interfaces.first())
            .map(|i| i.ip.clone());

        let dl_path = PathBuf::from(&settings.download_dir);
        let (avail_space, storage_error) = match available_space_bytes(&dl_path) {
            Ok(bytes) => (Some(bytes), None),
            Err(e) => (None, Some(format!("Storage check failed: {e:?}"))),
        };

        let mut hints = Vec::new();
        if disc.active_interfaces.is_empty() {
            hints.push(String::from(
                "No active local network detected. Connect both devices to the same Wi-Fi router or enable a Mobile Hotspot.",
            ));
        }
        if server_addr.is_none() {
            hints.push(format!(
                "Transfer server is not listening on port {}. Another app may be using this port.",
                settings.transfer_port
            ));
        }
        if disc.last_error.is_some() || !disc.running {
            hints.push(format!(
                "UDP discovery on port {} reported an issue. Use Manual IP connection if router client isolation or firewall blocks multicast/broadcast.",
                settings.discovery_port
            ));
        } else if disc.packets_sent > 0 && disc.packets_received == 0 {
            hints.push(String::from(
                "Outbound discovery beacons sent, but 0 received. On Windows, run scripts/setup_firewall.bat as Administrator or allow FastDrop in Windows Defender Firewall.",
            ));
        }
        if disc
            .active_interfaces
            .iter()
            .filter(|i| !i.is_virtual)
            .count()
            > 1
        {
            hints.push(String::from(
                "Multiple physical network adapters active. Ensure the peer is on the same subnet.",
            ));
        }

        NetworkDiagnosticsReport {
            app_version: String::from(env!("CARGO_PKG_VERSION")),
            protocol_version: String::from(PROTOCOL_VERSION),
            device_id: self.device_id.clone(),
            alias: settings.alias,
            platform: DeviceType::current_os(),
            fingerprint: self.identity.fingerprint.clone(),
            transfer_server_running: server_addr.is_some(),
            transfer_port: server_addr.map_or(settings.transfer_port, |a| a.port()),
            transfer_server_error: server_err,
            discovery: disc,
            primary_ip,
            download_dir: settings.download_dir,
            available_storage_bytes: avail_space,
            storage_error,
            troubleshooting_hints: hints,
            recent_logs: self.metrics.log_entries(),
        }
    }

    #[must_use]
    pub fn active_interfaces(&self) -> Vec<NetworkInterfaceInfo> {
        detect_active_interfaces()
    }
}

impl Drop for FastDropController {
    fn drop(&mut self) {
        self.stop_services();
        if let Some(rt) = self.runtime.take() {
            rt.shutdown_background();
        }
    }
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::{ControllerConfig, FastDropController};
    use fastdrop_protocol::{DeviceType, TransferState};
    use std::fs;
    use std::net::SocketAddr;

    #[test]
    fn controller_starts_services_discovers_and_transfers_file() {
        let temp_root = std::env::temp_dir().join("fastdrop_ctrl_v2_test");
        let _ = fs::remove_dir_all(&temp_root);
        let rx_data = temp_root.join("rx_data");
        let rx_dl = temp_root.join("rx_dl");
        let tx_data = temp_root.join("tx_data");
        let tx_src = temp_root.join("tx_src");
        fs::create_dir_all(&tx_src).expect("tx src");

        let src_file = tx_src.join("sample.txt");
        fs::write(&src_file, b"Unified FastDrop 2.0 transfer bytes!").expect("write");

        let mut rx_cfg =
            ControllerConfig::new(&rx_data, &rx_dl, "RX Node".into(), DeviceType::Windows);
        rx_cfg.transfer_port = 54417;
        rx_cfg.discovery_port = 54418;
        let rx_ctrl = FastDropController::new(rx_cfg).expect("rx ctrl");
        rx_ctrl.start_services().expect("start rx");

        let mut s = rx_ctrl.settings();
        s.requires_approval = false;
        rx_ctrl
            .update_settings(s)
            .expect("disable approval for test");
        std::thread::sleep(std::time::Duration::from_millis(80));

        let mut tx_cfg = ControllerConfig::new(
            &tx_data,
            temp_root.join("tx_dl"),
            "TX Node".into(),
            DeviceType::Windows,
        );
        tx_cfg.transfer_port = 54419;
        tx_cfg.discovery_port = 54420;
        let tx_ctrl = FastDropController::new(tx_cfg).expect("tx ctrl");

        let target: SocketAddr = "127.0.0.1:54417".parse().expect("addr");
        let batch = vec![(String::from("docs/sample.txt"), src_file)];
        tx_ctrl
            .send_files(target, None, None, &batch)
            .expect("send files");

        assert!(rx_dl.join("docs").join("sample.txt").exists());
        assert_eq!(
            b"Unified FastDrop 2.0 transfer bytes!".as_slice(),
            fs::read(rx_dl.join("docs").join("sample.txt"))
                .expect("readback")
                .as_slice()
        );
        assert_eq!(TransferState::Completed, tx_ctrl.progress_snapshot().state);

        let diag = rx_ctrl.diagnostics_report();
        assert!(diag.transfer_server_running);
        assert_eq!(54417, diag.transfer_port);

        rx_ctrl.stop_services();
        tx_ctrl.stop_services();
        let _ = fs::remove_dir_all(&temp_root);
    }
}
