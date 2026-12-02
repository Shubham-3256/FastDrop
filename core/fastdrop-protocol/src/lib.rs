#![forbid(unsafe_code)]
#![doc = "Versioned `FastDrop` 2.0 protocol types, /v1 API schemas, UDP discovery announcements, and centralized transfer state machine."]

use serde::{Deserialize, Serialize};
use std::fmt;

pub const PROTOCOL_NAME: &str = "fastdrop";
pub const PROTOCOL_VERSION: &str = "1.0";
pub const DEFAULT_TRANSFER_PORT: u16 = 53317;
pub const DEFAULT_DISCOVERY_PORT: u16 = 53318;
pub const DEFAULT_MULTICAST_ADDR: &str = "224.0.0.167";
pub const MAX_FILES_PER_OFFER: usize = 100_000;
pub const MAX_RELATIVE_PATH_BYTES: usize = 4096;
pub const MAX_JSON_BODY_BYTES: usize = 1024 * 1024; // 1 MB JSON request limit

/// Centralized transfer lifecycle state machine.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum TransferState {
    Idle,
    Discovering,
    Connecting,
    Authenticating,
    AwaitingAcceptance,
    Transferring,
    Paused,
    Verifying,
    Completed,
    Failed,
    Cancelled,
    Rejected,
}

impl TransferState {
    #[must_use]
    pub const fn is_terminal(self) -> bool {
        matches!(
            self,
            Self::Completed | Self::Failed | Self::Cancelled | Self::Rejected
        )
    }

    #[must_use]
    pub const fn is_active(self) -> bool {
        matches!(
            self,
            Self::Connecting
                | Self::Authenticating
                | Self::AwaitingAcceptance
                | Self::Transferring
                | Self::Paused
                | Self::Verifying
        )
    }

    /// Enforce legal transitions in the centralized transfer state machine.
    #[must_use]
    pub const fn can_transition_to(self, next: Self) -> bool {
        if self as u8 == next as u8 {
            return true;
        }
        match (self, next) {
            // Resetting from terminal/idle states
            (_, Self::Idle | Self::Discovering | Self::Connecting)
                if matches!(
                    self,
                    Self::Idle
                        | Self::Discovering
                        | Self::Completed
                        | Self::Failed
                        | Self::Cancelled
                        | Self::Rejected
                ) =>
            {
                true
            }
            (
                Self::Connecting,
                Self::Authenticating | Self::AwaitingAcceptance | Self::Failed | Self::Cancelled,
            )
            | (
                Self::Authenticating,
                Self::AwaitingAcceptance
                | Self::Transferring
                | Self::Rejected
                | Self::Failed
                | Self::Cancelled,
            )
            | (
                Self::AwaitingAcceptance,
                Self::Transferring | Self::Rejected | Self::Failed | Self::Cancelled,
            )
            | (
                Self::Transferring,
                Self::Paused | Self::Verifying | Self::Completed | Self::Failed | Self::Cancelled,
            )
            | (Self::Paused, Self::Transferring | Self::Cancelled | Self::Failed)
            | (Self::Verifying, Self::Completed | Self::Failed | Self::Cancelled) => true,
            _ => false,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum FailureCode {
    InvalidRequest,
    UnsupportedVersion,
    Unauthorized,
    Rejected,
    Cancelled,
    Timeout,
    InsufficientStorage,
    PathSafetyViolation,
    HashMismatch,
    RateLimited,
    NetworkError,
    StorageError,
    Disconnected,
    ProtocolError,
    ResourceLimit,
    AuthFailed,
    Corrupted,
    InternalError,
}

impl fmt::Display for FailureCode {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{self:?}")
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiErrorBody {
    pub code: FailureCode,
    pub message: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DeviceType {
    Windows,
    Android,
    Linux,
    Macos,
    Ios,
    WebBrowser,
    Unknown,
}

impl DeviceType {
    #[must_use]
    pub const fn current_os() -> Self {
        #[cfg(target_os = "windows")]
        {
            Self::Windows
        }
        #[cfg(target_os = "android")]
        {
            Self::Android
        }
        #[cfg(target_os = "linux")]
        {
            Self::Linux
        }
        #[cfg(target_os = "macos")]
        {
            Self::Macos
        }
        #[cfg(target_os = "ios")]
        {
            Self::Ios
        }
        #[cfg(not(any(
            target_os = "windows",
            target_os = "android",
            target_os = "linux",
            target_os = "macos",
            target_os = "ios"
        )))]
        {
            Self::Unknown
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DuplicatePolicy {
    #[default]
    KeepBoth,
    Replace,
    Skip,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TransferProtocolMode {
    #[default]
    Auto,
    ParallelTcp,
    Quic,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveryCapabilities {
    pub tls: bool,
    pub resume: bool,
    pub folders: bool,
}

impl Default for DiscoveryCapabilities {
    fn default() -> Self {
        Self {
            tls: true,
            resume: true,
            folders: true,
        }
    }
}

/// JSON UDP announcement sent on multicast/broadcast discovery port.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveryAnnouncement {
    pub protocol_version: String,
    pub device_id: String,
    pub alias: String,
    pub platform: DeviceType,
    pub port: u16,
    pub fingerprint: String,
    pub announce: bool,
    #[serde(default)]
    pub capabilities: DiscoveryCapabilities,
}

/// `GET /v1/device/info`
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceInfoDto {
    pub device_id: String,
    pub alias: String,
    pub platform: DeviceType,
    pub protocol_version: String,
    pub fingerprint: String,
    pub port: u16,
    pub requires_approval: bool,
    pub capabilities: DiscoveryCapabilities,
}

/// `POST /v1/pair`
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairRequest {
    pub sender_device_id: String,
    pub sender_alias: String,
    pub sender_platform: DeviceType,
    pub sender_fingerprint: String,
    pub nonce: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairResponse {
    pub paired: bool,
    pub session_token: String,
    pub expires_at_epoch_ms: u64,
    pub sas_code: String,
    pub receiver_device_id: String,
    pub receiver_alias: String,
    pub receiver_fingerprint: String,
}

/// Single file entry inside a `/v1/transfer/offer`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferOfferFile {
    pub file_id: String,
    pub relative_path: String,
    pub size_bytes: u64,
    pub sha256: String,
    #[serde(default)]
    pub mime_type: String,
}

impl TransferOfferFile {
    /// Validate file metadata before accepting an offer.
    ///
    /// # Errors
    ///
    /// Returns [`ManifestError`] when IDs, relative paths, or SHA-256 hex are invalid.
    pub fn validate(&self) -> Result<(), ManifestError> {
        if self.file_id.trim().is_empty() {
            return Err(ManifestError::MissingFileId);
        }
        if self.relative_path.trim().is_empty() {
            return Err(ManifestError::MissingRelativePath);
        }
        if self.relative_path.len() > MAX_RELATIVE_PATH_BYTES {
            return Err(ManifestError::RelativePathTooLong {
                actual: self.relative_path.len(),
                max: MAX_RELATIVE_PATH_BYTES,
            });
        }
        if self.sha256.len() != 64 || !self.sha256.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err(ManifestError::InvalidHash);
        }
        Ok(())
    }
}

/// `POST /v1/transfer/offer`
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferOfferRequest {
    pub transfer_id: String,
    pub sender_device_id: String,
    pub sender_alias: String,
    pub sender_platform: DeviceType,
    pub sender_fingerprint: String,
    pub total_bytes: u64,
    pub files: Vec<TransferOfferFile>,
}

impl TransferOfferRequest {
    /// Validate offer-level invariants.
    ///
    /// # Errors
    ///
    /// Returns [`ManifestError`] if empty, oversized, or total size disagrees with files.
    pub fn validate(&self) -> Result<(), ManifestError> {
        if self.transfer_id.trim().is_empty() {
            return Err(ManifestError::MissingTransferId);
        }
        if self.files.is_empty() {
            return Err(ManifestError::EmptyFileSet);
        }
        if self.files.len() > MAX_FILES_PER_OFFER {
            return Err(ManifestError::TooManyFiles {
                actual: self.files.len(),
                max: MAX_FILES_PER_OFFER,
            });
        }

        let mut computed_total = 0_u64;
        for f in &self.files {
            f.validate()?;
            computed_total = computed_total
                .checked_add(f.size_bytes)
                .ok_or(ManifestError::TotalSizeOverflow)?;
        }

        if computed_total != self.total_bytes {
            return Err(ManifestError::TotalSizeMismatch {
                declared: self.total_bytes,
                computed: computed_total,
            });
        }

        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferOfferResponse {
    pub transfer_id: String,
    pub state: TransferState,
    pub accepted_files: Vec<String>,
    pub skipped_files: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FileStatusKind {
    Pending,
    Transferring,
    Verifying,
    Completed,
    Skipped,
    Failed,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileProgressDto {
    pub file_id: String,
    pub relative_path: String,
    pub size_bytes: u64,
    pub bytes_transferred: u64,
    pub status: FileStatusKind,
    pub sha256: String,
    #[serde(default)]
    pub saved_path: Option<String>,
}

/// `GET /v1/transfer/{id}/status`
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferStatusResponse {
    pub transfer_id: String,
    pub state: TransferState,
    pub bytes_transferred: u64,
    pub total_bytes: u64,
    pub error_message: Option<String>,
    pub files: Vec<FileProgressDto>,
}

/// `PUT /v1/transfer/{id}/file/{fileId}` response
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileUploadAck {
    pub transfer_id: String,
    pub file_id: String,
    pub bytes_received: u64,
    pub sha256: String,
    pub verified: bool,
    pub saved_path: String,
}

/// `POST /v1/transfer/{id}/resume`
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResumeFileRequest {
    pub file_id: String,
    pub size_bytes: u64,
    pub sha256: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResumeRequest {
    pub files: Vec<ResumeFileRequest>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResumeFileCheckpoint {
    pub file_id: String,
    pub verified_offset: u64,
    pub completed: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResumeResponse {
    pub transfer_id: String,
    pub state: TransferState,
    pub checkpoints: Vec<ResumeFileCheckpoint>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ManifestError {
    MissingTransferId,
    EmptyFileSet,
    TooManyFiles { actual: usize, max: usize },
    TotalSizeOverflow,
    TotalSizeMismatch { declared: u64, computed: u64 },
    MissingFileId,
    MissingRelativePath,
    RelativePathTooLong { actual: usize, max: usize },
    InvalidHash,
    ZeroChunkSize,
}

/// Compute chunk count for a file size and chunk size.
///
/// # Errors
///
/// Returns [`ManifestError::ZeroChunkSize`] if `chunk_size` is 0.
pub const fn expected_chunk_count(file_size: u64, chunk_size: u64) -> Result<u64, ManifestError> {
    if chunk_size == 0 {
        return Err(ManifestError::ZeroChunkSize);
    }
    if file_size == 0 {
        return Ok(0);
    }
    Ok(((file_size - 1) / chunk_size) + 1)
}

#[cfg(test)]
mod tests {
    use super::{
        expected_chunk_count, DeviceType, ManifestError, TransferOfferFile, TransferOfferRequest,
        TransferState,
    };

    #[test]
    fn validates_transfer_state_transitions() {
        assert!(TransferState::Idle.can_transition_to(TransferState::Connecting));
        assert!(TransferState::Connecting.can_transition_to(TransferState::Authenticating));
        assert!(TransferState::AwaitingAcceptance.can_transition_to(TransferState::Transferring));
        assert!(TransferState::Transferring.can_transition_to(TransferState::Paused));
        assert!(TransferState::Paused.can_transition_to(TransferState::Transferring));
        assert!(TransferState::Transferring.can_transition_to(TransferState::Verifying));
        assert!(TransferState::Verifying.can_transition_to(TransferState::Completed));
        assert!(!TransferState::Completed.can_transition_to(TransferState::Transferring));
        assert!(!TransferState::Idle.can_transition_to(TransferState::Completed));
    }

    #[test]
    fn validates_offer_totals_and_hashes() {
        let valid_hash = "a".repeat(64);
        let offer = TransferOfferRequest {
            transfer_id: "tx-1".to_string(),
            sender_device_id: "dev-1".to_string(),
            sender_alias: "Laptop".to_string(),
            sender_platform: DeviceType::Windows,
            sender_fingerprint: "sha256:1234".to_string(),
            total_bytes: 100,
            files: vec![TransferOfferFile {
                file_id: "f-1".to_string(),
                relative_path: "hello.txt".to_string(),
                size_bytes: 100,
                sha256: valid_hash.clone(),
                mime_type: "text/plain".to_string(),
            }],
        };
        assert!(offer.validate().is_ok());

        let bad_hash = TransferOfferFile {
            file_id: "f-1".to_string(),
            relative_path: "hello.txt".to_string(),
            size_bytes: 100,
            sha256: "not-a-hash".to_string(),
            mime_type: "text/plain".to_string(),
        };
        assert_eq!(Err(ManifestError::InvalidHash), bad_hash.validate());
        assert_eq!(Ok(0), expected_chunk_count(0, 1024));
        assert_eq!(Ok(3), expected_chunk_count(2500, 1024));
    }
}
