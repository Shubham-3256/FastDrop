#![forbid(unsafe_code)]
#![doc = "Storage abstraction for safe streaming IO, path/symlink validation, disk space checks, duplicate resolution, .part temporary files, and SHA-256 verification."]

use fastdrop_protocol::DuplicatePolicy;
use sha2::{Digest, Sha256};
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use tokio::io::AsyncReadExt;

pub const CRATE_PURPOSE: &str =
    "safe file IO, path/symlink validation, temporary .part files, capacity checks, and SHA-256";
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
        .map_or(segment, |(name_before_extension, _)| name_before_extension);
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
    SymlinkEscape,
}

/// Ensure none of the existing path components beneath `base_dir` is a symlink escaping `base_dir`.
///
/// # Errors
///
/// Returns [`StorageError`] if a symlink is detected in the target chain or IO fails.
pub fn ensure_no_symlink_escape(
    base_dir: &Path,
    safe_path: &SanitizedRelativePath,
) -> Result<PathBuf, StorageError> {
    let mut current = base_dir.to_path_buf();
    if let Ok(meta) = fs::symlink_metadata(&current) {
        if meta.file_type().is_symlink() {
            return Err(StorageError::PathSafety(PathSafetyError::SymlinkEscape));
        }
    }
    for segment in safe_path.segments() {
        current.push(segment);
        if let Ok(meta) = fs::symlink_metadata(&current) {
            if meta.file_type().is_symlink() {
                return Err(StorageError::PathSafety(PathSafetyError::SymlinkEscape));
            }
        }
    }
    Ok(current)
}

/// Query available filesystem capacity in bytes at `dir` (creating `dir` if needed).
///
/// # Errors
///
/// Returns [`StorageError`] if directory cannot be accessed.
pub fn available_space_bytes(dir: &Path) -> Result<u64, StorageError> {
    fs::create_dir_all(dir)?;
    let space = fs4::available_space(dir)?;
    Ok(space)
}

/// Resolve duplicate destination filename under `base_dir` according to `policy`.
/// Returns `Ok(None)` when `DuplicatePolicy::Skip` applies to an existing file.
///
/// # Errors
///
/// Returns [`StorageError`] if a symlink escape is detected.
pub fn resolve_destination_path(
    base_dir: &Path,
    safe_path: &SanitizedRelativePath,
    policy: DuplicatePolicy,
) -> Result<Option<PathBuf>, StorageError> {
    let candidate = ensure_no_symlink_escape(base_dir, safe_path)?;
    if !candidate.exists() {
        return Ok(Some(candidate));
    }

    match policy {
        DuplicatePolicy::Replace => Ok(Some(candidate)),
        DuplicatePolicy::Skip => Ok(None),
        DuplicatePolicy::KeepBoth => {
            let parent = candidate.parent().unwrap_or(base_dir);
            let stem = candidate
                .file_stem()
                .map_or_else(|| String::from("file"), |s| s.to_string_lossy().to_string());
            let ext = candidate
                .extension()
                .map(|e| format!(".{}", e.to_string_lossy()))
                .unwrap_or_default();

            for counter in 1_u32..100_000 {
                let next_name = format!("{stem} ({counter}){ext}");
                let next_path = parent.join(next_name);
                if !next_path.exists() {
                    return Ok(Some(next_path));
                }
            }
            Err(StorageError::Io(std::io::Error::new(
                std::io::ErrorKind::AlreadyExists,
                "Exceeded duplicate filename attempts",
            )))
        }
    }
}

/// Format temporary `.fastdrop.part` path for an in-progress transfer file.
#[must_use]
pub fn format_part_path(final_path: &Path) -> PathBuf {
    let mut tmp = final_path.to_path_buf();
    let mut file_name = final_path.file_name().unwrap_or_default().to_os_string();
    file_name.push(".fastdrop.part");
    tmp.set_file_name(file_name);
    tmp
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
    hex::encode(hasher.finalize())
}

/// Compute SHA-256 hash of a synchronous reader formatted as lower-hex.
///
/// # Errors
///
/// Returns [`std::io::Error`] if reading fails.
pub fn compute_reader_sha256<R: Read>(reader: &mut R) -> Result<String, std::io::Error> {
    let mut hasher = Sha256::new();
    let mut buffer = vec![0_u8; 65_536];
    loop {
        let n = reader.read(&mut buffer)?;
        if n == 0 {
            break;
        }
        hasher.update(&buffer[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

/// Compute SHA-256 hash of an on-disk file asynchronously in bounded 64 KB blocks.
///
/// # Errors
///
/// Returns [`std::io::Error`] if opening or reading the file fails.
pub async fn compute_file_sha256_async(path: &Path) -> Result<String, std::io::Error> {
    let mut file = tokio::fs::File::open(path).await?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0_u8; 65_536];
    loop {
        let n = file.read(&mut buffer).await?;
        if n == 0 {
            break;
        }
        hasher.update(&buffer[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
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

    /// Write chunk data to temporary `.fastdrop.part` file.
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
        let final_path = ensure_no_symlink_escape(&self.target_dir, safe_path)?;
        let tmp_path = format_part_path(&final_path);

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

    /// Atomically finalize completed file from `.part` location to resolved target path.
    ///
    /// # Errors
    ///
    /// Returns [`StorageError`] on IO error.
    pub fn finalize_file(&self, safe_path: &SanitizedRelativePath) -> Result<(), StorageError> {
        let final_path = ensure_no_symlink_escape(&self.target_dir, safe_path)?;
        let tmp_path = format_part_path(&final_path);

        if let Some(parent) = final_path.parent() {
            fs::create_dir_all(parent)?;
        }

        fs::rename(tmp_path, final_path)?;
        Ok(())
    }

    #[must_use]
    pub fn target_dir(&self) -> &Path {
        &self.target_dir
    }

    /// Compute streaming SHA-256 hash of a finalized file without loading it into RAM.
    ///
    /// # Errors
    ///
    /// Returns [`StorageError`] on IO error.
    pub fn compute_file_sha256(
        &self,
        safe_path: &SanitizedRelativePath,
    ) -> Result<String, StorageError> {
        let final_path = ensure_no_symlink_escape(&self.target_dir, safe_path)?;
        let mut file = File::open(final_path)?;
        Ok(compute_reader_sha256(&mut file)?)
    }

    /// Read completed file bytes (primarily for small test verification).
    ///
    /// # Errors
    ///
    /// Returns [`StorageError`] if file cannot be read.
    pub fn read_file(&self, safe_path: &SanitizedRelativePath) -> Result<Vec<u8>, StorageError> {
        let final_path = ensure_no_symlink_escape(&self.target_dir, safe_path)?;
        let mut file = File::open(final_path)?;
        let mut data = Vec::new();
        file.read_to_end(&mut data)?;
        Ok(data)
    }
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
        available_space_bytes, compute_sha256, resolve_destination_path, sanitize_relative_path,
        ChunkBitmap, DuplicatePolicy, PathSafetyError, StorageWriter, MAX_PATH_SEGMENTS,
        MAX_SEGMENT_BYTES,
    };
    use std::fs;

    #[test]
    fn accepts_and_rejects_paths_safely() {
        assert!(sanitize_relative_path("folder/video.mp4").is_ok());
        assert!(sanitize_relative_path("folder/日本語ファイル.pdf").is_ok());
        assert_eq!(
            Err(PathSafetyError::ParentDirectory),
            sanitize_relative_path("../etc/passwd")
        );
        assert_eq!(
            Err(PathSafetyError::Absolute),
            sanitize_relative_path("C:\\boot.ini")
        );
        assert_eq!(
            Err(PathSafetyError::ReservedWindowsName),
            sanitize_relative_path("CON.txt")
        );
        assert_eq!(
            Err(PathSafetyError::ContainsNul),
            sanitize_relative_path("a\0b.txt")
        );

        let deep = vec!["a"; MAX_PATH_SEGMENTS + 1].join("/");
        assert!(sanitize_relative_path(&deep).is_err());

        let long_seg = "x".repeat(MAX_SEGMENT_BYTES + 1);
        assert!(sanitize_relative_path(&long_seg).is_err());
    }

    #[test]
    fn resolves_duplicates_and_checks_disk_space() {
        let temp_dir = std::env::temp_dir().join("fastdrop_storage_v2_test");
        let _ = fs::remove_dir_all(&temp_dir);
        fs::create_dir_all(&temp_dir).expect("create dir");

        let avail = available_space_bytes(&temp_dir).expect("avail space");
        assert!(avail > 0);

        let safe = sanitize_relative_path("photo.jpg").expect("safe");
        let first = resolve_destination_path(&temp_dir, &safe, DuplicatePolicy::KeepBoth)
            .expect("resolve")
            .expect("some");
        fs::write(&first, b"img1").expect("write");

        let second = resolve_destination_path(&temp_dir, &safe, DuplicatePolicy::KeepBoth)
            .expect("resolve 2")
            .expect("some 2");
        assert!(second.ends_with("photo (1).jpg"));

        let skipped = resolve_destination_path(&temp_dir, &safe, DuplicatePolicy::Skip)
            .expect("resolve skip");
        assert!(skipped.is_none());

        let _ = fs::remove_dir_all(&temp_dir);
    }

    #[test]
    fn chunk_bitmap_and_writer_work() {
        let mut bm = ChunkBitmap::new(3);
        assert!(!bm.is_fully_completed());
        bm.mark_completed(0);
        bm.mark_completed(1);
        bm.mark_completed(2);
        assert!(bm.is_fully_completed());

        let temp_dir = std::env::temp_dir().join("fastdrop_writer_v2_test");
        let _ = fs::remove_dir_all(&temp_dir);
        let writer = StorageWriter::new(&temp_dir);
        let safe = sanitize_relative_path("docs/test.txt").expect("safe");
        writer.write_chunk(&safe, 0, b"hello ").expect("w1");
        writer.write_chunk(&safe, 6, b"world").expect("w2");
        writer.finalize_file(&safe).expect("fin");
        assert_eq!(
            compute_sha256(b"hello world"),
            writer.compute_file_sha256(&safe).expect("hash")
        );
        let _ = fs::remove_dir_all(&temp_dir);
    }
}
