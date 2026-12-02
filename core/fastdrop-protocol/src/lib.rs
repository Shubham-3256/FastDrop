#![forbid(unsafe_code)]
#![doc = "Versioned FASTDROP protocol types, wire framing, and state definitions."]

use serde::{Deserialize, Serialize};
use std::io::{Read, Write};

pub const PROTOCOL_NAME: &str = "fastdrop";
pub const PROTOCOL_VERSION: &str = "0.1";
pub const DEFAULT_MAX_FILES_PER_MANIFEST: usize = 100_000;
pub const DEFAULT_MAX_RELATIVE_PATH_BYTES: usize = 4096;
pub const MAX_PAYLOAD_SIZE_BYTES: u32 = 64 * 1024 * 1024; // 64 MB max wire frame payload

pub const WIRE_MAGIC: [u8; 4] = *b"FDP1";

pub const WIRE_HEADER_SIZE: usize = 18;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SessionState {
    Idle,
    Discovering,
    Pairing,
    Authenticating,
    Negotiating,
    Ready,
    Transferring,
    Paused,
    Verifying,
    Completed,
    Failed(FailureCode),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum FailureCode {
    Rejected,
    Cancelled,
    Timeout,
    Disconnected,
    Corrupted,
    AuthFailed,
    StorageError,
    NetworkError,
    ProtocolError,
    ResourceLimit,
    UnsupportedVersion,
}

#[repr(u8)]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum MessageKind {
    Discover = 1,
    Pair = 2,
    Authenticate = 3,
    Negotiate = 4,
    Manifest = 5,
    Transfer = 6,
    Verify = 7,
    Complete = 8,
    Error = 9,
}

impl MessageKind {
    #[must_use]
    pub const fn from_u8(val: u8) -> Option<Self> {
        match val {
            1 => Some(Self::Discover),
            2 => Some(Self::Pair),
            3 => Some(Self::Authenticate),
            4 => Some(Self::Negotiate),
            5 => Some(Self::Manifest),
            6 => Some(Self::Transfer),
            7 => Some(Self::Verify),
            8 => Some(Self::Complete),
            9 => Some(Self::Error),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ProtocolEnvelope {
    pub protocol: String,
    pub version: String,
    pub session_id: String,
    pub message_id: String,
    pub sequence: u64,
    pub kind: MessageKind,
}

impl ProtocolEnvelope {
    #[must_use]
    pub fn is_supported_protocol(&self) -> bool {
        self.protocol == PROTOCOL_NAME && self.version == PROTOCOL_VERSION
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TransferManifest {
    pub transfer_id: String,
    pub root_name: String,
    pub total_bytes: u64,
    pub chunk_size: u64,
    pub files: Vec<FileMetadata>,
}

impl TransferManifest {
    /// Validate manifest-level invariants before accepting file data.
    ///
    /// # Errors
    ///
    /// Returns a [`ManifestError`] when the manifest is empty, oversized, internally
    /// inconsistent, or contains invalid file metadata.
    pub fn validate(&self) -> Result<(), ManifestError> {
        if self.transfer_id.trim().is_empty() {
            return Err(ManifestError::MissingTransferId);
        }

        if self.chunk_size == 0 {
            return Err(ManifestError::ZeroChunkSize);
        }

        if self.files.is_empty() {
            return Err(ManifestError::EmptyFileSet);
        }

        if self.files.len() > DEFAULT_MAX_FILES_PER_MANIFEST {
            return Err(ManifestError::TooManyFiles {
                actual: self.files.len(),
                max: DEFAULT_MAX_FILES_PER_MANIFEST,
            });
        }

        let mut computed_total = 0_u64;
        for file in &self.files {
            file.validate(self.chunk_size)?;
            computed_total = computed_total
                .checked_add(file.size)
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
pub struct FileMetadata {
    pub file_id: String,
    pub relative_path: String,
    pub size: u64,
    pub chunk_count: u64,
    pub hash: String,
}

impl FileMetadata {
    /// Validate file-level manifest metadata.
    ///
    /// # Errors
    ///
    /// Returns a [`ManifestError`] when IDs, paths, hashes, or chunk counts are invalid.
    pub fn validate(&self, chunk_size: u64) -> Result<(), ManifestError> {
        if self.file_id.trim().is_empty() {
            return Err(ManifestError::MissingFileId);
        }

        if self.relative_path.trim().is_empty() {
            return Err(ManifestError::MissingRelativePath);
        }

        if self.relative_path.len() > DEFAULT_MAX_RELATIVE_PATH_BYTES {
            return Err(ManifestError::RelativePathTooLong {
                actual: self.relative_path.len(),
                max: DEFAULT_MAX_RELATIVE_PATH_BYTES,
            });
        }

        if self.hash.trim().is_empty() {
            return Err(ManifestError::MissingHash);
        }

        let expected_chunks = expected_chunk_count(self.size, chunk_size)?;
        if self.chunk_count != expected_chunks {
            return Err(ManifestError::ChunkCountMismatch {
                declared: self.chunk_count,
                expected: expected_chunks,
            });
        }

        Ok(())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct ChunkDescriptor {
    #[serde(default)]
    pub file_index: u32,
    pub file_size: u64,
    pub chunk_size: u64,
    pub chunk_index: u64,
    pub offset: u64,
    pub length: u64,
}

impl ChunkDescriptor {
    /// Validate chunk metadata against the expected file size and chunk size.
    ///
    /// # Errors
    ///
    /// Returns a [`ManifestError`] when the chunk is outside the file bounds or has
    /// inconsistent offset/length metadata.
    pub fn validate(&self) -> Result<(), ManifestError> {
        if self.chunk_size == 0 {
            return Err(ManifestError::ZeroChunkSize);
        }

        if self.length == 0 {
            return Err(ManifestError::ZeroChunkLength);
        }

        if self.length > self.chunk_size {
            return Err(ManifestError::ChunkLengthTooLarge {
                length: self.length,
                chunk_size: self.chunk_size,
            });
        }

        let expected_offset = self
            .chunk_index
            .checked_mul(self.chunk_size)
            .ok_or(ManifestError::ChunkOffsetOverflow)?;

        if self.offset != expected_offset {
            return Err(ManifestError::ChunkOffsetMismatch {
                declared: self.offset,
                expected: expected_offset,
            });
        }

        let end_offset = self
            .offset
            .checked_add(self.length)
            .ok_or(ManifestError::ChunkOffsetOverflow)?;

        if end_offset > self.file_size {
            return Err(ManifestError::ChunkOutOfBounds {
                end_offset,
                file_size: self.file_size,
            });
        }

        Ok(())
    }
}

/// Compute the number of chunks required for a file size.
///
/// # Errors
///
/// Returns [`ManifestError::ZeroChunkSize`] when `chunk_size` is zero.
pub const fn expected_chunk_count(file_size: u64, chunk_size: u64) -> Result<u64, ManifestError> {
    if chunk_size == 0 {
        return Err(ManifestError::ZeroChunkSize);
    }

    if file_size == 0 {
        return Ok(0);
    }

    Ok(((file_size - 1) / chunk_size) + 1)
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ManifestError {
    MissingTransferId,
    ZeroChunkSize,
    EmptyFileSet,
    TooManyFiles { actual: usize, max: usize },
    TotalSizeOverflow,
    TotalSizeMismatch { declared: u64, computed: u64 },
    MissingFileId,
    MissingRelativePath,
    RelativePathTooLong { actual: usize, max: usize },
    MissingHash,
    ChunkCountMismatch { declared: u64, expected: u64 },
    ZeroChunkLength,
    ChunkLengthTooLarge { length: u64, chunk_size: u64 },
    ChunkOffsetOverflow,
    ChunkOffsetMismatch { declared: u64, expected: u64 },
    ChunkOutOfBounds { end_offset: u64, file_size: u64 },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WireFrame {
    pub kind: MessageKind,
    pub flags: u8,
    pub sequence: u64,
    pub payload: Vec<u8>,
}

impl WireFrame {
    #[must_use]
    pub fn new(kind: MessageKind, sequence: u64, payload: Vec<u8>) -> Self {
        Self {
            kind,
            flags: 0,
            sequence,
            payload,
        }
    }

    /// Encode wire frame to a byte writer.
    ///
    /// # Errors
    ///
    /// Returns [`WireFrameError`] on write failure or when payload exceeds max allowed wire frame size.
    pub fn encode<W: Write>(&self, writer: &mut W) -> Result<(), WireFrameError> {
        let payload_len: u32 = u32::try_from(self.payload.len())
            .map_err(|_| WireFrameError::PayloadExceedsMaxLength)?;

        if payload_len > MAX_PAYLOAD_SIZE_BYTES {
            return Err(WireFrameError::PayloadExceedsMaxLength);
        }

        let mut header = [0_u8; WIRE_HEADER_SIZE];
        header[0..4].copy_from_slice(&WIRE_MAGIC);
        header[4] = self.kind as u8;
        header[5] = self.flags;
        header[6..14].copy_from_slice(&self.sequence.to_be_bytes());
        header[14..18].copy_from_slice(&payload_len.to_be_bytes());

        writer.write_all(&header)?;
        if !self.payload.is_empty() {
            writer.write_all(&self.payload)?;
        }

        Ok(())
    }

    /// Decode wire frame from a byte reader with payload size validation.
    ///
    /// # Errors
    ///
    /// Returns [`WireFrameError`] on read failure, invalid magic header, unknown message kind, or oversized payload.
    pub fn decode<R: Read>(reader: &mut R) -> Result<Self, WireFrameError> {
        let mut header = [0_u8; WIRE_HEADER_SIZE];
        reader.read_exact(&mut header)?;

        if header[0..4] != WIRE_MAGIC {
            return Err(WireFrameError::InvalidMagicHeader);
        }

        let kind = MessageKind::from_u8(header[4]).ok_or(WireFrameError::UnknownMessageKind)?;
        let flags = header[5];
        let sequence = u64::from_be_bytes(
            header[6..14]
                .try_into()
                .map_err(|_| WireFrameError::HeaderParseFailed)?,
        );
        let payload_len = u32::from_be_bytes(
            header[14..18]
                .try_into()
                .map_err(|_| WireFrameError::HeaderParseFailed)?,
        );

        if payload_len > MAX_PAYLOAD_SIZE_BYTES {
            return Err(WireFrameError::PayloadExceedsMaxLength);
        }

        let mut payload = vec![0_u8; payload_len as usize];
        if payload_len > 0 {
            reader.read_exact(&mut payload)?;
        }

        Ok(Self {
            kind,
            flags,
            sequence,
            payload,
        })
    }
}

#[derive(Debug, PartialEq, Eq)]
pub enum WireFrameError {
    Io(String),
    InvalidMagicHeader,
    UnknownMessageKind,
    HeaderParseFailed,
    PayloadExceedsMaxLength,
}

impl From<std::io::Error> for WireFrameError {
    fn from(err: std::io::Error) -> Self {
        Self::Io(err.to_string())
    }
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {

    use super::{
        expected_chunk_count, ChunkDescriptor, FileMetadata, ManifestError, MessageKind,
        TransferManifest, WireFrame, WireFrameError, WIRE_MAGIC,
    };
    use std::io::Cursor;

    #[test]
    fn computes_expected_chunk_count() {
        assert_eq!(Ok(0), expected_chunk_count(0, 16));
        assert_eq!(Ok(1), expected_chunk_count(1, 16));
        assert_eq!(Ok(1), expected_chunk_count(16, 16));
        assert_eq!(Ok(2), expected_chunk_count(17, 16));
        assert_eq!(
            Err(ManifestError::ZeroChunkSize),
            expected_chunk_count(1, 0)
        );
    }

    #[test]
    fn validates_manifest_total_size() {
        let manifest = TransferManifest {
            transfer_id: String::from("transfer-1"),
            root_name: String::from("root"),
            total_bytes: 16,
            chunk_size: 16,
            files: vec![FileMetadata {
                file_id: String::from("file-1"),
                relative_path: String::from("video.mp4"),
                size: 17,
                chunk_count: 2,
                hash: String::from("hash"),
            }],
        };

        assert_eq!(
            Err(ManifestError::TotalSizeMismatch {
                declared: 16,
                computed: 17,
            }),
            manifest.validate()
        );
    }

    #[test]
    fn accepts_valid_manifest() {
        let manifest = TransferManifest {
            transfer_id: String::from("transfer-1"),
            root_name: String::from("root"),
            total_bytes: 17,
            chunk_size: 16,
            files: vec![FileMetadata {
                file_id: String::from("file-1"),
                relative_path: String::from("video.mp4"),
                size: 17,
                chunk_count: 2,
                hash: String::from("hash"),
            }],
        };

        assert_eq!(Ok(()), manifest.validate());
    }

    #[test]
    fn rejects_invalid_chunk_offset() {
        let chunk = ChunkDescriptor {
            file_index: 0,
            file_size: 32,
            chunk_size: 16,
            chunk_index: 1,
            offset: 15,
            length: 16,
        };

        assert_eq!(
            Err(ManifestError::ChunkOffsetMismatch {
                declared: 15,
                expected: 16,
            }),
            chunk.validate()
        );
    }

    #[test]
    fn roundtrips_wire_frame_encoding() {
        let payload = vec![1, 2, 3, 4, 5, 6, 7, 8];
        let original_frame = WireFrame::new(MessageKind::Manifest, 42, payload.clone());

        let mut buffer = Vec::new();
        original_frame.encode(&mut buffer).expect("encode frame");

        assert_eq!(&buffer[0..4], &WIRE_MAGIC);
        assert_eq!(buffer[4], MessageKind::Manifest as u8);

        let mut cursor = Cursor::new(buffer);
        let decoded_frame = WireFrame::decode(&mut cursor).expect("decode frame");

        assert_eq!(original_frame, decoded_frame);
    }

    #[test]
    fn rejects_invalid_wire_magic() {
        let mut buffer = vec![b'B', b'A', b'D', b'1']; // Bad magic
        buffer.extend_from_slice(&[0; 14]);

        let mut cursor = Cursor::new(buffer);
        let result = WireFrame::decode(&mut cursor);
        assert_eq!(Err(WireFrameError::InvalidMagicHeader), result);
    }
}
