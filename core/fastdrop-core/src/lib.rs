#![forbid(unsafe_code)]
#![doc = "Top-level `FastDrop` 2.0 core orchestration engine integrating discovery, TLS security, HTTPS transfer, SQLite persistence, and network diagnostics."]

pub mod controller;
pub mod db;

pub use controller::{
    ControllerConfig, FastDropController, LocalDeviceSummary, NetworkDiagnosticsReport,
    TransferProgressSnapshot,
};
pub use db::{AppSettingsRecord, LocalDatabase, TransferHistoryRecord, TrustedDeviceRecord};
pub use fastdrop_crypto::{DeviceTlsIdentity, PinnedPeerCertVerifier};
pub use fastdrop_discovery::{
    detect_active_interfaces, DiscoveryDiagnostics, NetworkInterfaceInfo, PeerInfo, PeerRegistry,
};
pub use fastdrop_observability::{LogEntry, LogLevel, MetricsCollector};
pub use fastdrop_protocol::{
    DeviceType, DuplicatePolicy, FailureCode, TransferState, DEFAULT_DISCOVERY_PORT,
    DEFAULT_TRANSFER_PORT, PROTOCOL_NAME, PROTOCOL_VERSION,
};
pub use fastdrop_scheduler::{MultiReceiverScheduler, ReceiverProgress, ReceiverState};
pub use fastdrop_session::{SessionController, SessionSnapshot};
pub use fastdrop_storage::{SanitizedRelativePath, StorageWriter};
pub use fastdrop_transfer::{
    BrowserGatewayServer, BrowserGatewayStatus, GatewaySharedFile, TransferEvent,
};
