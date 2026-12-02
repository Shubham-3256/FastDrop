#![forbid(unsafe_code)]
#![doc = "Top-level FASTDROP core orchestration engine integrating discovery, pairing, transfer, multi-receiver scheduling, and storage."]

pub use fastdrop_crypto::{DeviceIdentity, SessionKeys};
pub use fastdrop_discovery::{DeviceType, PeerInfo, PeerRegistry};
pub use fastdrop_protocol::{
    FailureCode, MessageKind, SessionState, PROTOCOL_NAME, PROTOCOL_VERSION,
};
pub use fastdrop_scheduler::{MultiReceiverScheduler, ReceiverProgress, ReceiverState};
pub use fastdrop_session::{SessionController, SessionSnapshot};
pub use fastdrop_storage::{SanitizedRelativePath, StorageWriter};
pub use fastdrop_transfer::{ReceiverSession, SenderSession};

pub mod controller;
pub use controller::{ControllerConfig, FastDropController, TransferProgressSnapshot};

use std::path::{Path, PathBuf};
use std::time::Duration;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EngineConfig {
    pub device_id: String,
    pub display_name: String,
    pub device_type: DeviceType,
    pub download_dir: PathBuf,
    pub chunk_size: u64,
}

impl EngineConfig {
    #[must_use]
    pub fn new(
        device_id: String,
        display_name: String,
        device_type: DeviceType,
        download_dir: impl AsRef<Path>,
    ) -> Self {
        Self {
            device_id,
            display_name,
            device_type,
            download_dir: download_dir.as_ref().to_path_buf(),
            chunk_size: 1024 * 1024, // 1 MB default
        }
    }
}

pub struct FastDropEngine {
    config: EngineConfig,
    registry: PeerRegistry,
    seed: [u8; 32],
}

impl FastDropEngine {
    #[must_use]
    pub fn new(config: EngineConfig, seed: [u8; 32]) -> Self {
        Self {
            config,
            registry: PeerRegistry::new(),
            seed,
        }
    }

    #[must_use]
    pub fn config(&self) -> &EngineConfig {
        &self.config
    }

    /// Register a discovered peer in local engine registry.
    pub fn register_peer(&self, peer: PeerInfo) {
        self.registry.register_peer(peer);
    }

    /// List active peers discovered within TTL window.
    #[must_use]
    pub fn active_peers(&self, ttl: Duration) -> Vec<PeerInfo> {
        self.registry.active_peers(ttl)
    }

    /// Create session controller for pairing with target peer.
    #[must_use]
    pub fn create_session_controller(
        &self,
        session_id: String,
        peer_id: String,
        is_initiator: bool,
    ) -> SessionController {
        SessionController::new(session_id, peer_id, &self.seed, is_initiator)
    }

    /// Create multi-receiver transfer scheduler for host distribution.
    #[must_use]
    pub fn create_scheduler(
        &self,
        transfer_id: String,
        total_bytes: u64,
        total_chunks: u64,
    ) -> MultiReceiverScheduler {
        MultiReceiverScheduler::new(transfer_id, total_bytes, total_chunks)
    }

    /// Create storage writer bound to engine's download directory.
    #[must_use]
    pub fn storage_writer(&self) -> StorageWriter {
        StorageWriter::new(&self.config.download_dir)
    }
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::{DeviceType, EngineConfig, FastDropEngine, PeerInfo, ReceiverState, SessionState};
    use std::fs;
    use std::time::Duration;

    #[test]
    fn engine_orchestrates_discovery_pairing_and_storage() {
        let temp_dir = std::env::temp_dir().join("fastdrop_test_engine");
        let _ = fs::remove_dir_all(&temp_dir);

        let config = EngineConfig::new(
            String::from("dev-1"),
            String::from("Host Laptop"),
            DeviceType::Desktop,
            &temp_dir,
        );

        let engine = FastDropEngine::new(config, [5_u8; 32]);

        // 1. Discovery
        let peer = PeerInfo::new(
            String::from("peer-phone"),
            String::from("Android Device"),
            DeviceType::Android,
        );
        engine.register_peer(peer);

        let peers = engine.active_peers(Duration::from_secs(10));
        assert_eq!(1, peers.len());
        assert_eq!("peer-phone", peers[0].peer_id.as_str());

        // 2. Session Controller
        let mut controller = engine.create_session_controller(
            String::from("sess-10"),
            String::from("peer-phone"),
            true,
        );

        let pk_a = controller.initiate_pairing().expect("initiate pairing");
        let sas = controller
            .receive_remote_public_key(pk_a)
            .expect("receive pk");
        assert_eq!(6, sas.len());

        controller.confirm_sas_match().expect("confirm sas");
        assert_eq!(SessionState::Ready, controller.state);

        // 3. Scheduler
        let mut scheduler = engine.create_scheduler(String::from("tx-1"), 5000, 5);
        scheduler
            .add_receiver(String::from("peer-phone"), String::from("Android Device"))
            .expect("add rx");
        scheduler
            .approve_receiver("peer-phone")
            .expect("approve rx");

        let active = scheduler.get_active_receivers();
        assert_eq!(1, active.len());

        scheduler
            .record_chunk_completed("peer-phone", 0, 1000)
            .expect("record chunk");

        let snap = scheduler.progress_snapshot();
        assert_eq!(ReceiverState::Active, snap[0].state);

        let _ = fs::remove_dir_all(&temp_dir);
    }
}
