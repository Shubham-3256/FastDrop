#![forbid(unsafe_code)]
#![doc = "Discovery abstractions for peer candidate beaconing, registry management, capabilities negotiation, and local transport discovery."]

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::{SocketAddr, UdpSocket};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub const DEFAULT_DISCOVERY_PORT: u16 = 42425;
pub const DISCOVERY_BEACON_MAGIC: [u8; 4] = *b"FDBD";
pub const DEFAULT_PEER_TTL_SECONDS: u64 = 30;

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

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum DeviceType {
    Android,
    Desktop,
    Ios,
    WebBrowser,
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TransportMedium {
    LocalNetwork,
    WifiDirect,
    WifiAware,
    BluetoothLE,
    ManualIp,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DeviceCapabilities {
    pub supports_wifi_direct: bool,
    pub supports_wifi_aware: bool,
    pub supports_quic: bool,
    pub preferred_transport: TransportMedium,
    pub max_chunk_size: u64,
}

impl Default for DeviceCapabilities {
    fn default() -> Self {
        Self {
            supports_wifi_direct: false,
            supports_wifi_aware: false,
            supports_quic: true,
            preferred_transport: TransportMedium::LocalNetwork,
            max_chunk_size: 16 * 1024 * 1024,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PeerInfo {
    pub peer_id: String,
    pub display_name: String,
    pub device_type: DeviceType,
    pub addresses: Vec<String>,
    pub capabilities: DeviceCapabilities,
    pub last_seen_epoch_ms: u64,
}

impl PeerInfo {
    #[must_use]
    pub fn new(peer_id: String, display_name: String, device_type: DeviceType) -> Self {
        Self {
            peer_id,
            display_name,
            device_type,
            addresses: Vec::new(),
            capabilities: DeviceCapabilities::default(),
            last_seen_epoch_ms: current_time_epoch_ms(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DiscoveryBeacon {
    pub protocol_version: String,
    pub peer: PeerInfo,
    pub nonce: u64,
}

impl DiscoveryBeacon {
    /// Serialize discovery beacon to JSON payload with magic header.
    ///
    /// # Errors
    ///
    /// Returns [`DiscoveryError`] on serialization failure.
    pub fn encode(&self) -> Result<Vec<u8>, DiscoveryError> {
        let json_bytes =
            serde_json::to_vec(self).map_err(|e| DiscoveryError::Serialization(e.to_string()))?;

        let mut packet = Vec::with_capacity(4 + json_bytes.len());
        packet.extend_from_slice(&DISCOVERY_BEACON_MAGIC);
        packet.extend_from_slice(&json_bytes);
        Ok(packet)
    }

    /// Deserialize discovery beacon from raw packet payload.
    ///
    /// # Errors
    ///
    /// Returns [`DiscoveryError`] on invalid header or JSON parsing failure.
    pub fn decode(payload: &[u8]) -> Result<Self, DiscoveryError> {
        if payload.len() < 4 {
            return Err(DiscoveryError::InvalidHeader);
        }

        if payload[0..4] != DISCOVERY_BEACON_MAGIC {
            return Err(DiscoveryError::InvalidMagic);
        }

        let beacon: Self = serde_json::from_slice(&payload[4..])
            .map_err(|e| DiscoveryError::Serialization(e.to_string()))?;

        Ok(beacon)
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

    /// Register or update a discovered peer candidate.
    pub fn register_peer(&self, mut peer: PeerInfo) {
        peer.last_seen_epoch_ms = current_time_epoch_ms();

        if let Ok(mut guard) = self.peers.lock() {
            guard.insert(peer.peer_id.clone(), peer);
        }
    }

    /// List all currently active peers within TTL limit.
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

        active
    }

    /// Remove expired peers from the registry table.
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
}

pub struct DiscoverySocket {
    socket: UdpSocket,
}

impl DiscoverySocket {
    /// Bind UDP socket for local beacon discovery on loopback or wildcard.
    ///
    /// # Errors
    ///
    /// Returns [`DiscoveryError`] if binding or configuring socket fails.
    pub fn bind(bind_addr: &str) -> Result<Self, DiscoveryError> {
        let socket = UdpSocket::bind(bind_addr)?;
        socket.set_nonblocking(true)?;
        let _ = socket.set_broadcast(true);
        Ok(Self { socket })
    }

    /// Broadcast or send discovery beacon to a target address.
    ///
    /// # Errors
    ///
    /// Returns [`DiscoveryError`] if encoding or UDP sending fails.
    pub fn send_beacon(
        &self,
        beacon: &DiscoveryBeacon,
        target_addr: SocketAddr,
    ) -> Result<usize, DiscoveryError> {
        let encoded = beacon.encode()?;
        let sent = self.socket.send_to(&encoded, target_addr)?;
        Ok(sent)
    }

    /// Try receiving next discovery beacon payload without blocking.
    ///
    /// # Errors
    ///
    /// Returns [`DiscoveryError`] on decode or IO failure (except `WouldBlock`).
    pub fn recv_beacon(&self) -> Result<Option<(DiscoveryBeacon, SocketAddr)>, DiscoveryError> {
        let mut buffer = [0_u8; 4096];
        match self.socket.recv_from(&mut buffer) {
            Ok((len, src)) => {
                let beacon = DiscoveryBeacon::decode(&buffer[..len])?;
                Ok(Some((beacon, src)))
            }
            Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => Ok(None),
            Err(e) => Err(DiscoveryError::Io(e)),
        }
    }
}

#[derive(Debug)]
pub enum DiscoveryError {
    Io(std::io::Error),
    Serialization(String),
    InvalidHeader,
    InvalidMagic,
}

impl From<std::io::Error> for DiscoveryError {
    fn from(err: std::io::Error) -> Self {
        Self::Io(err)
    }
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::{
        DeviceType, DiscoveryBeacon, DiscoverySocket, PeerInfo, PeerRegistry,
        DISCOVERY_BEACON_MAGIC,
    };
    use std::time::Duration;

    #[test]
    fn encodes_and_decodes_discovery_beacon() {
        let peer = PeerInfo::new(
            String::from("peer-node-1"),
            String::from("Alice's Phone"),
            DeviceType::Android,
        );

        let beacon = DiscoveryBeacon {
            protocol_version: String::from("0.1"),
            peer,
            nonce: 987_654,
        };

        let encoded = beacon.encode().expect("encode beacon");
        assert_eq!(&encoded[0..4], &DISCOVERY_BEACON_MAGIC);

        let decoded = DiscoveryBeacon::decode(&encoded).expect("decode beacon");
        assert_eq!(beacon, decoded);
    }

    #[test]
    fn peer_registry_tracks_and_prunes_active_peers() {
        let registry = PeerRegistry::new();

        let peer1 = PeerInfo::new(
            String::from("peer-1"),
            String::from("Laptop"),
            DeviceType::Desktop,
        );
        registry.register_peer(peer1);

        let active = registry.active_peers(Duration::from_secs(5));
        assert_eq!(1, active.len());
        assert_eq!("peer-1", active[0].peer_id.as_str());

        let pruned = registry.prune_expired(Duration::from_secs(10));
        assert_eq!(0, pruned);
    }

    #[test]
    fn udp_discovery_socket_loopback_exchange() {
        let tx_socket = DiscoverySocket::bind("127.0.0.1:0").expect("bind tx socket");
        let rx_socket = DiscoverySocket::bind("127.0.0.1:0").expect("bind rx socket");

        let rx_addr = rx_socket.socket.local_addr().expect("local addr");

        let peer = PeerInfo::new(
            String::from("tx-peer"),
            String::from("Sender Device"),
            DeviceType::Desktop,
        );

        let beacon = DiscoveryBeacon {
            protocol_version: String::from("0.1"),
            peer,
            nonce: 12345,
        };

        tx_socket
            .send_beacon(&beacon, rx_addr)
            .expect("send beacon");

        std::thread::sleep(Duration::from_millis(50));

        let recvd = rx_socket.recv_beacon().expect("recv beacon");
        assert!(recvd.is_some());

        if let Some((rx_beacon, _src)) = recvd {
            assert_eq!("tx-peer", rx_beacon.peer.peer_id.as_str());
        }
    }
}
