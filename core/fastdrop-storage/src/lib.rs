#![forbid(unsafe_code)]
#![doc = "Storage abstraction for safe streaming reads, temporary writes, atomic finalization, and chunk bitmap resume state."]

use sha2::{Digest, Sha256};
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};

pub const CRATE_PURPOSE: &str =
    "safe file IO, path validation, temporary files, and resume-state persistence";
pub const MAX_PATH_SEGMENTS: usize = 256;
pub const MAX_SEGMENT_BYTES: usize = 255;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SanitizedRelativePath {
    segments: Vec<String>,
}

impl SanitizedRelativePath {
    #[must_use]
    pub fn segments(&self) -> &[String] {
        &self.segments
    }

    #[must_use]
    pub fn display_path(&self) -> String {
        self.segments.join("/")
    }

    #[must_use]
    pub fn to_path_buf(&self, base_dir: &Path) -> PathBuf {
        let mut full = base_dir.to_path_buf();
        for segment in &self.segments {
            full.push(segment);
        }
        full
    }
}

/// Sanitize a remote-provided relative file path before mapping it to local storage.
///
/// # Errors
///
/// Returns [`PathSafetyError`] when the path is empty, absolute, traverses upward,
/// contains unsafe Windows device syntax, or exceeds project limits.
pub fn sanitize_relative_path(input: &str) -> Result<SanitizedRelativePath, PathSafetyError> {
    if input.trim().is_empty() {
        return Err(PathSafetyError::Empty);
    }

    if input.contains('\0') {
        return Err(PathSafetyError::ContainsNul);
    }

    if input.starts_with('/') || input.starts_with('\\') {
        return Err(PathSafetyError::Absolute);
    }

    if input.len() >= 2 && input.as_bytes()[1] == b':' {
        return Err(PathSafetyError::Absolute);
    }

    let mut segments = Vec::new();
    for segment in input.split(['/', '\\']) {
        validate_segment(segment)?;
        segments.push(String::from(segment));
    }

    if segments.len() > MAX_PATH_SEGMENTS {
        return Err(PathSafetyError::TooManySegments {
            actual: segments.len(),
            max: MAX_PATH_SEGMENTS,
        });
    }

    Ok(SanitizedRelativePath { segments })
}

fn validate_segment(segment: &str) -> Result<(), PathSafetyError> {
    if segment.is_empty() {
        return Err(PathSafetyError::EmptySegment);
    }

    if segment == "." {
        return Err(PathSafetyError::CurrentDirectory);
    }

    if segment == ".." {
        return Err(PathSafetyError::ParentDirectory);
    }

    if segment.len() > MAX_SEGMENT_BYTES {
        return Err(PathSafetyError::SegmentTooLong {
            actual: segment.len(),
            max: MAX_SEGMENT_BYTES,
        });
    }

    if segment.contains(':') {
        return Err(PathSafetyError::WindowsDeviceSyntax);
    }

    let trimmed = segment.trim_end_matches([' ', '.']);
    if trimmed.len() != segment.len() {
        return Err(PathSafetyError::TrailingSpaceOrDot);
    }

    if is_reserved_windows_name(trimmed) {
        return Err(PathSafetyError::ReservedWindowsName);
    }

    Ok(())
}

fn is_reserved_windows_name(segment: &str) -> bool {
    let base_name = segment
        .split_once('.')
        .map_or(segment, |(name_before_extension, _extension)| {
            name_before_extension
        });
    let uppercase = base_name.to_ascii_uppercase();

    matches!(
        uppercase.as_str(),
        "CON"
            | "PRN"
            | "AUX"
            | "NUL"
            | "COM1"
            | "COM2"
            | "COM3"
            | "COM4"
            | "COM5"
            | "COM6"
            | "COM7"
            | "COM8"
            | "COM9"
            | "LPT1"
            | "LPT2"
            | "LPT3"
            | "LPT4"
            | "LPT5"
            | "LPT6"
            | "LPT7"
            | "LPT8"
            | "LPT9"
    )
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PathSafetyError {
    Empty,
    ContainsNul,
    Absolute,
    EmptySegment,
    CurrentDirectory,
    ParentDirectory,
    TooManySegments { actual: usize, max: usize },
    SegmentTooLong { actual: usize, max: usize },
    WindowsDeviceSyntax,
    TrailingSpaceOrDot,
    ReservedWindowsName,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChunkBitmap {
    total_chunks: u64,
    bits: Vec<u8>,
}

impl ChunkBitmap {
    #[must_use]
    pub fn new(total_chunks: u64) -> Self {
        let byte_len = usize::try_from(total_chunks.div_ceil(8)).unwrap_or(0);
        Self {
            total_chunks,
            bits: vec![0; byte_len],
        }
    }

    #[must_use]
    pub const fn total_chunks(&self) -> u64 {
        self.total_chunks
    }

    pub fn mark_completed(&mut self, chunk_index: u64) -> bool {
        if chunk_index >= self.total_chunks {
            return false;
        }
        let byte_idx = usize::try_from(chunk_index / 8).unwrap_or(0);
        let bit_idx = (chunk_index % 8) as u8;
        if byte_idx < self.bits.len() {
            self.bits[byte_idx] |= 1 << bit_idx;
            true
        } else {
            false
        }
    }

    #[must_use]
    pub fn is_completed(&self, chunk_index: u64) -> bool {
        if chunk_index >= self.total_chunks {
            return false;
        }
        let byte_idx = usize::try_from(chunk_index / 8).unwrap_or(0);
        let bit_idx = (chunk_index % 8) as u8;
        if byte_idx < self.bits.len() {
            (self.bits[byte_idx] & (1 << bit_idx)) != 0
        } else {
            false
        }
    }

    #[must_use]
    pub fn is_fully_completed(&self) -> bool {
        if self.total_chunks == 0 {
            return true;
        }
        for idx in 0..self.total_chunks {
            if !self.is_completed(idx) {
                return false;
            }
        }
        true
    }
}

/// Compute SHA-256 hash of a byte slice formatted as lower-hex.
#[must_use]
pub fn compute_sha256(data: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(data);
    let result = hasher.finalize();
    let mut hex = String::with_capacity(64);
    for byte in result {
        use std::fmt::Write;
        let _ = write!(hex, "{byte:02x}");
    }
    hex
}

/// Compute SHA-256 hash of a reader formatted as lower-hex.
///
/// # Errors
///
/// Returns [`std::io::Error`] if reading fails.
pub fn compute_reader_sha256<R: Read>(reader: &mut R) -> Result<String, std::io::Error> {
    let mut hasher = Sha256::new();
    let mut buffer = [0_u8; 8192];
    loop {
        let n = reader.read(&mut buffer)?;
        if n == 0 {
            break;
        }
        hasher.update(&buffer[..n]);
    }
    let result = hasher.finalize();
    let mut hex = String::with_capacity(64);
    for byte in result {
        use std::fmt::Write;
        let _ = write!(hex, "{byte:02x}");
    }
    Ok(hex)
}

#[derive(Debug)]
pub struct StorageWriter {
    target_dir: PathBuf,
}

impl StorageWriter {
    #[must_use]
    pub fn new(target_dir: impl AsRef<Path>) -> Self {
        Self {
            target_dir: target_dir.as_ref().to_path_buf(),
        }
    }

    /// Write chunk data to temporary file for the specified relative path.
    ///
    /// # Errors
    ///
    /// Returns [`StorageError`] on IO error or invalid path.
    pub fn write_chunk(
        &self,
        safe_path: &SanitizedRelativePath,
        offset: u64,
        chunk_data: &[u8],
    ) -> Result<(), StorageError> {
        let final_path = safe_path.to_path_buf(&self.target_dir);
        let tmp_path = format_tmp_path(&final_path);

        if let Some(parent) = tmp_path.parent() {
            fs::create_dir_all(parent)?;
        }

        let mut file = OpenOptions::new()
            .create(true)
            .write(true)
            .truncate(false)
            .open(&tmp_path)?;

        file.seek(SeekFrom::Start(offset))?;
        file.write_all(chunk_data)?;
        file.flush()?;

        Ok(())
    }

    /// Atomically finalize completed file from tmp location to target path.
    ///
    /// # Errors
    ///
    /// Returns [`StorageError`] on IO error.
    pub fn finalize_file(&self, safe_path: &SanitizedRelativePath) -> Result<(), StorageError> {
        let final_path = safe_path.to_path_buf(&self.target_dir);
        let tmp_path = format_tmp_path(&final_path);

        if let Some(parent) = final_path.parent() {
            fs::create_dir_all(parent)?;
        }

        fs::rename(tmp_path, final_path)?;
        Ok(())
    }

    /// Target download directory path.
    #[must_use]
    pub fn target_dir(&self) -> &Path {
        &self.target_dir
    }

    /// Compute streaming SHA-256 hash of a finalized file without loading it entirely into RAM.
    ///
    /// # Errors
    ///
    /// Returns [`StorageError`] on IO error.
    pub fn compute_file_sha256(
        &self,
        safe_path: &SanitizedRelativePath,
    ) -> Result<String, StorageError> {
        let final_path = safe_path.to_path_buf(&self.target_dir);
        let mut file = File::open(final_path)?;
        let hash = compute_reader_sha256(&mut file)?;
        Ok(hash)
    }

    /// Read completed or partially written file bytes.
    ///
    /// # Errors
    ///
    /// Returns [`StorageError`] if file cannot be read.
    pub fn read_file(&self, safe_path: &SanitizedRelativePath) -> Result<Vec<u8>, StorageError> {
        let final_path = safe_path.to_path_buf(&self.target_dir);
        let mut file = File::open(final_path)?;
        let mut data = Vec::new();
        file.read_to_end(&mut data)?;
        Ok(data)
    }
}

fn format_tmp_path(path: &Path) -> PathBuf {
    let mut tmp = path.to_path_buf();
    let mut file_name = path.file_name().unwrap_or_default().to_os_string();
    file_name.push(".fastdrop.tmp");
    tmp.set_file_name(file_name);
    tmp
}

#[derive(Debug)]
pub enum StorageError {
    Io(std::io::Error),
    PathSafety(PathSafetyError),
}

impl From<std::io::Error> for StorageError {
    fn from(err: std::io::Error) -> Self {
        Self::Io(err)
    }
}

impl From<PathSafetyError> for StorageError {
    fn from(err: PathSafetyError) -> Self {
        Self::PathSafety(err)
    }
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::{
        compute_sha256, sanitize_relative_path, ChunkBitmap, PathSafetyError, StorageWriter,
        MAX_PATH_SEGMENTS, MAX_SEGMENT_BYTES,
    };
    use std::fs;

    #[test]
    fn accepts_simple_relative_path() {
        let path = sanitize_relative_path("folder/video.mp4");
        assert!(path.is_ok());
        assert_eq!(
            String::from("folder/video.mp4"),
            path.map_or_else(|_| String::new(), |safe| safe.display_path())
        );
    }

    #[test]
    fn rejects_path_traversal() {
        assert_eq!(
            Err(PathSafetyError::ParentDirectory),
            sanitize_relative_path("../secret.txt")
        );
        assert_eq!(
            Err(PathSafetyError::ParentDirectory),
            sanitize_relative_path("folder/../secret.txt")
        );
    }

    #[test]
    fn rejects_absolute_paths() {
        assert_eq!(
            Err(PathSafetyError::Absolute),
            sanitize_relative_path("/tmp/a")
        );
        assert_eq!(
            Err(PathSafetyError::Absolute),
            sanitize_relative_path("\\tmp\\a")
        );
        assert_eq!(
            Err(PathSafetyError::Absolute),
            sanitize_relative_path("C:\\tmp\\a")
        );
    }

    #[test]
    fn rejects_windows_device_names() {
        assert_eq!(
            Err(PathSafetyError::ReservedWindowsName),
            sanitize_relative_path("CON")
        );
        assert_eq!(
            Err(PathSafetyError::ReservedWindowsName),
            sanitize_relative_path("folder/LPT1.txt")
        );
    }

    #[test]
    fn rejects_oversized_inputs() {
        let long_segment = "a".repeat(MAX_SEGMENT_BYTES + 1);
        assert_eq!(
            Err(PathSafetyError::SegmentTooLong {
                actual: MAX_SEGMENT_BYTES + 1,
                max: MAX_SEGMENT_BYTES,
            }),
            sanitize_relative_path(&long_segment)
        );

        let many_segments = vec!["a"; MAX_PATH_SEGMENTS + 1].join("/");
        assert_eq!(
            Err(PathSafetyError::TooManySegments {
                actual: MAX_PATH_SEGMENTS + 1,
                max: MAX_PATH_SEGMENTS,
            }),
            sanitize_relative_path(&many_segments)
        );
    }

    #[test]
    fn tracks_chunk_bitmap_completion() {
        let mut bitmap = ChunkBitmap::new(10);
        assert!(!bitmap.is_fully_completed());
        assert!(!bitmap.is_completed(0));

        bitmap.mark_completed(0);
        assert!(bitmap.is_completed(0));
        assert!(!bitmap.is_completed(1));

        for i in 1..10 {
            bitmap.mark_completed(i);
        }
        assert!(bitmap.is_fully_completed());
    }

    #[test]
    fn computes_correct_sha256_hash() {
        let hash = compute_sha256(b"hello world");
        assert_eq!(
            "b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9",
            hash
        );
    }

    #[test]
    fn storage_writer_writes_and_finalizes() {
        let temp_dir = std::env::temp_dir().join("fastdrop_test_storage");
        let _ = fs::remove_dir_all(&temp_dir);

        let writer = StorageWriter::new(&temp_dir);
        let safe_path = sanitize_relative_path("sub/hello.txt").expect("safe path");

        writer
            .write_chunk(&safe_path, 0, b"Hello ")
            .expect("write chunk 0");
        writer
            .write_chunk(&safe_path, 6, b"World!")
            .expect("write chunk 1");

        writer.finalize_file(&safe_path).expect("finalize file");

        let content = writer.read_file(&safe_path).expect("read file");
        assert_eq!(b"Hello World!", content.as_slice());

        let stream_hash = writer.compute_file_sha256(&safe_path).expect("stream hash");
        let direct_hash = compute_sha256(b"Hello World!");
        assert_eq!(direct_hash, stream_hash);

        let _ = fs::remove_dir_all(&temp_dir);
    }
}
