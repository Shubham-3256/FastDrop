#![forbid(unsafe_code)]
#![doc = "Chunked transfer engine planning, streaming, retry, and resume coordination."]

use fastdrop_protocol::{
    expected_chunk_count, ChunkDescriptor, FileMetadata, MessageKind, TransferManifest, WireFrame,
};
use fastdrop_storage::{compute_sha256, sanitize_relative_path, ChunkBitmap, StorageWriter};
use std::io::{Read, Write};
use std::path::Path;

pub const DEFAULT_CHUNK_SIZE_BYTES: u64 = 16 * 1024 * 1024; // 16 MB default chunk size

#[derive(Debug, Clone)]
pub enum FileSource {
    Memory(Vec<u8>),
    Path(std::path::PathBuf),
}

#[derive(Debug)]
pub struct SenderSession {
    pub manifest: TransferManifest,
    pub payload_files: Vec<Vec<u8>>,
    pub file_sources: Vec<FileSource>,
    pub sequence: u64,
}

impl SenderSession {
    #[must_use]
    pub fn new(transfer_id: String, root_name: String, chunk_size: u64) -> Self {
        let chunk_size = if chunk_size == 0 {
            DEFAULT_CHUNK_SIZE_BYTES
        } else {
            chunk_size
        };

        Self {
            manifest: TransferManifest {
                transfer_id,
                root_name,
                total_bytes: 0,
                chunk_size,
                files: Vec::new(),
            },
            payload_files: Vec::new(),
            file_sources: Vec::new(),
            sequence: 0,
        }
    }

    /// Add a file buffer to the sender transfer session.
    ///
    /// # Errors
    ///
    /// Returns [`TransferError`] if path is unsafe or manifest invalid.
    pub fn add_file(&mut self, relative_path: &str, content: Vec<u8>) -> Result<(), TransferError> {
        let safe_path = sanitize_relative_path(relative_path)
            .map_err(|e| TransferError::Storage(fastdrop_storage::StorageError::PathSafety(e)))?;

        let file_size = content.len() as u64;
        let chunk_count = expected_chunk_count(file_size, self.manifest.chunk_size)
            .map_err(|e| TransferError::Protocol(format!("{e:?}")))?;

        let hash = compute_sha256(&content);
        let file_id = format!("file-{}", self.manifest.files.len() + 1);

        let metadata = FileMetadata {
            file_id,
            relative_path: safe_path.display_path(),
            size: file_size,
            chunk_count,
            hash,
        };

        self.manifest.total_bytes += file_size;
        self.manifest.files.push(metadata);
        self.payload_files.push(content.clone());
        self.file_sources.push(FileSource::Memory(content));

        Ok(())
    }

    /// Add a disk-backed file to the sender transfer session without reading its content into memory.
    ///
    /// # Errors
    ///
    /// Returns [`TransferError`] if path is unsafe, file cannot be opened, or manifest invalid.
    pub fn add_file_path(
        &mut self,
        relative_path: &str,
        source_path: impl AsRef<Path>,
    ) -> Result<(), TransferError> {
        let source_path = source_path.as_ref().to_path_buf();
        let safe_path = sanitize_relative_path(relative_path)
            .map_err(|e| TransferError::Storage(fastdrop_storage::StorageError::PathSafety(e)))?;

        let metadata = std::fs::metadata(&source_path)?;
        let file_size = metadata.len();
        let chunk_count = expected_chunk_count(file_size, self.manifest.chunk_size)
            .map_err(|e| TransferError::Protocol(format!("{e:?}")))?;

        let mut file = std::fs::File::open(&source_path)?;
        let hash = fastdrop_storage::compute_reader_sha256(&mut file)?;
        let file_id = format!("file-{}", self.manifest.files.len() + 1);

        let file_meta = FileMetadata {
            file_id,
            relative_path: safe_path.display_path(),
            size: file_size,
            chunk_count,
            hash,
        };

        self.manifest.total_bytes += file_size;
        self.manifest.files.push(file_meta);
        self.file_sources.push(FileSource::Path(source_path));
        self.payload_files.push(Vec::new());

        Ok(())
    }

    /// Send manifest frame over a stream writer.
    ///
    /// # Errors
    ///
    /// Returns [`TransferError`] on serialization or network IO error.
    pub fn send_manifest<W: Write>(&mut self, writer: &mut W) -> Result<(), TransferError> {
        self.manifest
            .validate()
            .map_err(|e| TransferError::Protocol(format!("{e:?}")))?;

        let manifest_bytes = serde_json::to_vec(&self.manifest)
            .map_err(|e| TransferError::Serialization(e.to_string()))?;

        self.sequence += 1;
        let frame = WireFrame::new(MessageKind::Manifest, self.sequence, manifest_bytes);
        frame.encode(writer)?;
        Ok(())
    }

    /// Send all chunk frames for all files over a stream writer.
    ///
    /// # Errors
    ///
    /// Returns [`TransferError`] on read or stream IO error.
    pub fn send_all_chunks<W: Write>(&mut self, writer: &mut W) -> Result<(), TransferError> {
        let chunk_size = usize::try_from(self.manifest.chunk_size)
            .map_err(|_| TransferError::Serialization(String::from("chunk size overflow")))?;

        for (file_idx, file_metadata) in self.manifest.files.iter().enumerate() {
            let total_len = file_metadata.size;
            let mut chunk_index = 0_u64;

            match &self.file_sources[file_idx] {
                FileSource::Memory(file_data) => {
                    let mem_len = file_data.len();
                    let mut mem_offset = 0_usize;

                    while mem_offset < mem_len {
                        let end = (mem_offset + chunk_size).min(mem_len);
                        let chunk_slice = &file_data[mem_offset..end];

                        let desc = ChunkDescriptor {
                            file_index: u32::try_from(file_idx).unwrap_or(0),
                            file_size: file_metadata.size,
                            chunk_size: self.manifest.chunk_size,
                            chunk_index,
                            offset: mem_offset as u64,
                            length: chunk_slice.len() as u64,
                        };

                        let desc_bytes = serde_json::to_vec(&desc)
                            .map_err(|e| TransferError::Serialization(e.to_string()))?;

                        let mut chunk_payload =
                            Vec::with_capacity(4 + desc_bytes.len() + chunk_slice.len());
                        let desc_len = u32::try_from(desc_bytes.len()).map_err(|_| {
                            TransferError::Serialization(String::from("header len overflow"))
                        })?;

                        chunk_payload.extend_from_slice(&desc_len.to_be_bytes());
                        chunk_payload.extend_from_slice(&desc_bytes);
                        chunk_payload.extend_from_slice(chunk_slice);

                        self.sequence += 1;
                        let frame =
                            WireFrame::new(MessageKind::Transfer, self.sequence, chunk_payload);
                        frame.encode(writer)?;

                        mem_offset = end;
                        chunk_index += 1;
                    }
                }
                FileSource::Path(source_path) => {
                    use std::io::Seek;
                    let mut file = std::fs::File::open(source_path)?;
                    let mut buffer = vec![0_u8; chunk_size];
                    let mut offset = 0_u64;

                    while offset < total_len {
                        let bytes_to_read =
                            usize::try_from((total_len - offset).min(self.manifest.chunk_size))
                                .map_err(|_| {
                                    TransferError::Serialization(String::from("chunk len overflow"))
                                })?;

                        file.seek(std::io::SeekFrom::Start(offset))?;
                        file.read_exact(&mut buffer[..bytes_to_read])?;
                        let chunk_slice = &buffer[..bytes_to_read];

                        let desc = ChunkDescriptor {
                            file_index: u32::try_from(file_idx).unwrap_or(0),
                            file_size: file_metadata.size,
                            chunk_size: self.manifest.chunk_size,
                            chunk_index,
                            offset,
                            length: bytes_to_read as u64,
                        };

                        let desc_bytes = serde_json::to_vec(&desc)
                            .map_err(|e| TransferError::Serialization(e.to_string()))?;

                        let mut chunk_payload =
                            Vec::with_capacity(4 + desc_bytes.len() + chunk_slice.len());
                        let desc_len = u32::try_from(desc_bytes.len()).map_err(|_| {
                            TransferError::Serialization(String::from("header len overflow"))
                        })?;

                        chunk_payload.extend_from_slice(&desc_len.to_be_bytes());
                        chunk_payload.extend_from_slice(&desc_bytes);
                        chunk_payload.extend_from_slice(chunk_slice);

                        self.sequence += 1;
                        let frame =
                            WireFrame::new(MessageKind::Transfer, self.sequence, chunk_payload);
                        frame.encode(writer)?;

                        offset += bytes_to_read as u64;
                        chunk_index += 1;
                    }
                }
            }
        }

        Ok(())
    }
}

#[derive(Debug)]
pub struct ReceiverSession {
    writer: StorageWriter,
    pub manifest: Option<TransferManifest>,
    pub file_bitmaps: Vec<ChunkBitmap>,
}

impl ReceiverSession {
    #[must_use]
    pub fn new(target_dir: impl AsRef<Path>) -> Self {
        Self {
            writer: StorageWriter::new(target_dir),
            manifest: None,
            file_bitmaps: Vec::new(),
        }
    }

    /// Process next incoming wire frame from a stream reader.
    ///
    /// # Errors
    ///
    /// Returns [`TransferError`] on wire decoding, payload error, or storage write failure.
    pub fn receive_frame<R: Read>(&mut self, reader: &mut R) -> Result<MessageKind, TransferError> {
        let frame = WireFrame::decode(reader)?;

        match frame.kind {
            MessageKind::Manifest => {
                let manifest: TransferManifest = serde_json::from_slice(&frame.payload)
                    .map_err(|e| TransferError::Serialization(e.to_string()))?;

                manifest
                    .validate()
                    .map_err(|e| TransferError::Protocol(format!("{e:?}")))?;

                let mut bitmaps = Vec::with_capacity(manifest.files.len());
                for file in &manifest.files {
                    bitmaps.push(ChunkBitmap::new(file.chunk_count));
                }

                self.manifest = Some(manifest);
                self.file_bitmaps = bitmaps;
                Ok(MessageKind::Manifest)
            }
            MessageKind::Transfer => {
                let manifest = self.manifest.as_ref().ok_or_else(|| {
                    TransferError::Protocol(String::from("Received chunk before manifest"))
                })?;

                if frame.payload.len() < 4 {
                    return Err(TransferError::Protocol(String::from(
                        "Invalid chunk payload header",
                    )));
                }

                let desc_len_u32 =
                    u32::from_be_bytes(frame.payload[0..4].try_into().map_err(|_| {
                        TransferError::Protocol(String::from("desc len parse failed"))
                    })?);

                let desc_len = usize::try_from(desc_len_u32)
                    .map_err(|_| TransferError::Protocol(String::from("desc len overflow")))?;

                if frame.payload.len() < 4 + desc_len {
                    return Err(TransferError::Protocol(String::from(
                        "Truncated chunk descriptor payload",
                    )));
                }

                let desc_bytes = &frame.payload[4..4 + desc_len];
                let chunk_bytes = &frame.payload[4 + desc_len..];

                let desc: ChunkDescriptor = serde_json::from_slice(desc_bytes)
                    .map_err(|e| TransferError::Serialization(e.to_string()))?;

                desc.validate()
                    .map_err(|e| TransferError::Protocol(format!("{e:?}")))?;

                // Find corresponding file in manifest using desc.file_index
                let file_idx = desc.file_index as usize;
                let file_metadata = manifest.files.get(file_idx).ok_or_else(|| {
                    TransferError::Protocol(format!("Chunk file_index {file_idx} out of bounds"))
                })?;

                let safe_path =
                    sanitize_relative_path(&file_metadata.relative_path).map_err(|e| {
                        TransferError::Storage(fastdrop_storage::StorageError::PathSafety(e))
                    })?;

                self.writer
                    .write_chunk(&safe_path, desc.offset, chunk_bytes)?;

                if file_idx < self.file_bitmaps.len() {
                    self.file_bitmaps[file_idx].mark_completed(desc.chunk_index);
                }

                // If file chunks are fully received, finalize and verify with streaming hash
                if file_idx < self.file_bitmaps.len()
                    && self.file_bitmaps[file_idx].is_fully_completed()
                {
                    self.writer.finalize_file(&safe_path)?;

                    let computed_hash = self.writer.compute_file_sha256(&safe_path)?;
                    if computed_hash != file_metadata.hash {
                        return Err(TransferError::IntegrityMismatch {
                            expected: file_metadata.hash.clone(),
                            actual: computed_hash,
                        });
                    }
                }

                Ok(MessageKind::Transfer)
            }
            other => Ok(other),
        }
    }
}

#[derive(Debug)]
pub enum TransferError {
    Wire(fastdrop_protocol::WireFrameError),
    Storage(fastdrop_storage::StorageError),
    Protocol(String),
    Serialization(String),
    Io(std::io::Error),
    IntegrityMismatch { expected: String, actual: String },
}

impl From<fastdrop_protocol::WireFrameError> for TransferError {
    fn from(err: fastdrop_protocol::WireFrameError) -> Self {
        Self::Wire(err)
    }
}

impl From<fastdrop_storage::StorageError> for TransferError {
    fn from(err: fastdrop_storage::StorageError) -> Self {
        Self::Storage(err)
    }
}

impl From<std::io::Error> for TransferError {
    fn from(err: std::io::Error) -> Self {
        Self::Io(err)
    }
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {

    use super::{ReceiverSession, SenderSession};
    use std::fs;
    use std::io::Cursor;

    #[test]
    fn end_to_end_loopback_transfer() {
        let temp_dir = std::env::temp_dir().join("fastdrop_test_transfer");
        let _ = fs::remove_dir_all(&temp_dir);

        let mut sender = SenderSession::new(
            String::from("tx-100"),
            String::from("root"),
            1024, // 1 KB chunks
        );

        let test_payload = vec![b'A'; 2500]; // 3 chunks (1024 + 1024 + 452)
        sender
            .add_file("docs/report.pdf", test_payload.clone())
            .expect("add file");

        let mut wire_buffer = Vec::new();
        sender
            .send_manifest(&mut wire_buffer)
            .expect("send manifest");
        sender
            .send_all_chunks(&mut wire_buffer)
            .expect("send chunks");

        let mut receiver = ReceiverSession::new(&temp_dir);
        let mut cursor = Cursor::new(wire_buffer);

        // Receive manifest
        let kind1 = receiver
            .receive_frame(&mut cursor)
            .expect("receive manifest");
        assert_eq!(fastdrop_protocol::MessageKind::Manifest, kind1);

        // Receive chunk 1
        let kind2 = receiver
            .receive_frame(&mut cursor)
            .expect("receive chunk 1");
        assert_eq!(fastdrop_protocol::MessageKind::Transfer, kind2);

        // Receive chunk 2
        let kind3 = receiver
            .receive_frame(&mut cursor)
            .expect("receive chunk 2");
        assert_eq!(fastdrop_protocol::MessageKind::Transfer, kind3);

        // Receive chunk 3 (triggers finalization & hash check)
        let kind4 = receiver
            .receive_frame(&mut cursor)
            .expect("receive chunk 3");
        assert_eq!(fastdrop_protocol::MessageKind::Transfer, kind4);

        let safe_path = fastdrop_storage::sanitize_relative_path("docs/report.pdf").expect("path");
        let readback = receiver
            .writer
            .read_file(&safe_path)
            .expect("read finalized file");

        assert_eq!(test_payload, readback);

        let _ = fs::remove_dir_all(&temp_dir);
    }

    #[test]
    fn multi_file_nested_folder_transfer() {
        let temp_dir = std::env::temp_dir().join("fastdrop_test_multi_transfer");
        let _ = fs::remove_dir_all(&temp_dir);

        let mut sender = SenderSession::new(
            String::from("tx-multi"),
            String::from("root"),
            512, // 512-byte chunks
        );

        let payload_file1 = vec![b'1'; 1200]; // 3 chunks
        let payload_file2 = vec![b'2'; 800]; // 2 chunks
        sender
            .add_file("docs/summary.txt", payload_file1.clone())
            .expect("add file 1");
        sender
            .add_file("media/sub/image.png", payload_file2.clone())
            .expect("add file 2");

        let mut wire_buffer = Vec::new();
        sender
            .send_manifest(&mut wire_buffer)
            .expect("send manifest");
        sender
            .send_all_chunks(&mut wire_buffer)
            .expect("send chunks");

        let mut receiver = ReceiverSession::new(&temp_dir);
        let mut cursor = Cursor::new(wire_buffer);

        let kind = receiver.receive_frame(&mut cursor).expect("recv manifest");
        assert_eq!(fastdrop_protocol::MessageKind::Manifest, kind);

        // Receive all 5 chunks (3 for file 1, 2 for file 2)
        for _ in 0..5 {
            let chunk_kind = receiver.receive_frame(&mut cursor).expect("recv chunk");
            assert_eq!(fastdrop_protocol::MessageKind::Transfer, chunk_kind);
        }

        // Verify both files arrived at their nested folder paths with exact contents
        let path1 = fastdrop_storage::sanitize_relative_path("docs/summary.txt").expect("path1");
        let path2 = fastdrop_storage::sanitize_relative_path("media/sub/image.png").expect("path2");

        assert_eq!(
            payload_file1,
            receiver.writer.read_file(&path1).expect("read 1")
        );
        assert_eq!(
            payload_file2,
            receiver.writer.read_file(&path2).expect("read 2")
        );

        let _ = fs::remove_dir_all(&temp_dir);
    }

    #[test]
    fn disk_backed_streaming_file_transfer() {
        let temp_dir = std::env::temp_dir().join("fastdrop_test_disk_stream");
        let _ = fs::remove_dir_all(&temp_dir);
        fs::create_dir_all(&temp_dir).expect("create temp dir");

        let src_file_path = temp_dir.join("source_large.bin");
        let test_data = vec![0x42_u8; 100_000]; // 100 KB test payload
        fs::write(&src_file_path, &test_data).expect("write src");

        let mut sender = SenderSession::new(
            String::from("tx-disk"),
            String::from("root"),
            16384, // 16 KB chunks
        );

        sender
            .add_file_path("vault/large.bin", &src_file_path)
            .expect("add file path");

        let mut wire_buffer = Vec::new();
        sender
            .send_manifest(&mut wire_buffer)
            .expect("send manifest");
        sender
            .send_all_chunks(&mut wire_buffer)
            .expect("send chunks");

        let rx_dir = temp_dir.join("received");
        let mut receiver = ReceiverSession::new(&rx_dir);
        let mut cursor = Cursor::new(wire_buffer);

        let kind = receiver.receive_frame(&mut cursor).expect("recv manifest");
        assert_eq!(fastdrop_protocol::MessageKind::Manifest, kind);

        // Receive all chunks (100_000 / 16384 ceil = 7 chunks)
        for _ in 0..7 {
            let chunk_kind = receiver.receive_frame(&mut cursor).expect("recv chunk");
            assert_eq!(fastdrop_protocol::MessageKind::Transfer, chunk_kind);
        }

        let target_path =
            fastdrop_storage::sanitize_relative_path("vault/large.bin").expect("path");
        let readback = receiver.writer.read_file(&target_path).expect("readback");
        assert_eq!(test_data, readback);

        let _ = fs::remove_dir_all(&temp_dir);
    }
}
