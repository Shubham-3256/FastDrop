# 08 — STORAGE & RESUME SUBSYSTEM AUDIT

**Target:** FastDrop Native Offline Wireless File-Transfer Application  
**Audit Date:** October 2026  
**Auditor:** Primary Engineering Agent (Antigravity)  
**Status:** In-Depth Inspection Completed  

---

## 1. Overview of the Storage Layer

The storage subsystem in FastDrop is responsible for:
1. Sandboxed path mapping from remote relative paths to local filesystem paths.
2. Temporary file staging during active transfers to avoid corrupting existing files.
3. Random-access chunk writing to disk at specified offsets.
4. Resumption state tracking via bit-packed completion bitmaps.
5. Atomic finalization and streaming SHA-256 hash verification.

The storage implementation is primarily housed in `core/fastdrop-storage/src/lib.rs` (495 lines).

---

## 2. Temporary File Staging & Atomic Finalization

### 2.1 The Incomplete Transfer Hazard
If a network transfer is interrupted halfway through, partially written files must **never** be presented as complete or overwrite pre-existing valid user files.

### 2.2 Implemented Staging Pattern (`StorageWriter`)
```text
During Transfer:
   Chunk (Offset 0)   ──►  [Target_Dir]/photos/holiday.mp4.fastdrop.tmp (Seek & Write)
   Chunk (Offset 1M)  ──►  [Target_Dir]/photos/holiday.mp4.fastdrop.tmp (Seek & Write)
   Chunk (Offset 2M)  ──►  [Target_Dir]/photos/holiday.mp4.fastdrop.tmp (Seek & Write)

Upon 100% Chunks Received:
   Streaming SHA-256 Hash of ".fastdrop.tmp" ──► Compare with Manifest Hash
                              │
                    Matches Expected Hash?
                      ├── YES ──► Atomic Rename: ".fastdrop.tmp" ──► "holiday.mp4"
                      └── NO  ──► Mark CORRUPTED. Do not expose file. Delete tmp.
```

- **Naming Convention:** Appends `.fastdrop.tmp` to the destination filename.
- **Directory Hierarchy:** Calls `fs::create_dir_all()` on parent directories so nested folders (e.g., `Documents/2026/Taxes/receipt.pdf`) are recreated seamlessly.
- **Atomic Commit:** Uses `std::fs::rename(tmp_path, final_path)`. On modern filesystems (NTFS, ext4, APFS), renaming within the same volume is an atomic operation.

---

## 3. Resume State & Chunk Bitmaps (`ChunkBitmap`)

### 3.1 Memory Efficiency Analysis
FastDrop implements a dedicated bit-packed array for chunk completion tracking:

```rust
pub struct ChunkBitmap {
    total_chunks: u64,
    bits: Vec<u8>,
}
```

- Each byte tracks 8 chunks: bit $i$ is set via `bits[index / 8] |= 1 << (index % 8)`.
- **Memory Footprint Benchmark:**
  - 100 MB file (100 chunks @ 1 MB): **13 bytes** of RAM.
  - 1 GB file (1,024 chunks @ 1 MB): **128 bytes** of RAM.
  - 10 GB file (10,240 chunks @ 1 MB): **1.25 KB** of RAM.
  - 100 GB file (102,400 chunks @ 1 MB): **12.5 KB** of RAM.

This makes `ChunkBitmap` exceptionally memory-efficient, allowing millions of chunks to be tracked on low-memory mobile devices without overhead.

### 3.2 Resumption Workflow
When a transfer disconnects and reconnects:
1. Sender and Receiver renegotiate `transfer_id`.
2. Receiver provides its current `ChunkBitmap` state.
3. Sender only transmits chunks where `bitmap.is_completed(chunk_index) == false`.
4. Verified chunks on disk are preserved without redundant retransmission.

---

## 4. Critical Defect in Transfer Hash Verification

### 4.1 The Flaw in `fastdrop-transfer`
In `core/fastdrop-transfer/src/lib.rs` (lines 243–244):
```rust
// Current broken code:
self.writer.finalize_file(&safe_path)?;
let readback = self.writer.read_file(&safe_path)?; // <-- ALLOCATES ENTIRE FILE IN RAM!
let computed_hash = compute_sha256(&readback);
```
`read_file()` reads the entire file into `Vec<u8>`. For a 4 GB or 10 GB video, this causes an instant **Out Of Memory (OOM) panic**.

### 4.2 The Existing Solution in `fastdrop-storage`
Interestingly, `fastdrop-storage` **already contains** a high-performance streaming hash function in lines 247–264 of `lib.rs`:

```rust
pub fn compute_reader_sha256<R: Read>(reader: &mut R) -> Result<String, std::io::Error> {
    let mut hasher = Sha256::new();
    let mut buffer = [0_u8; 8192];
    loop {
        let n = reader.read(&mut buffer)?;
        if n == 0 { break; }
        hasher.update(&buffer[..n]);
    }
    // Returns hex string
}
```

### 4.3 Required Remediation:
Update `fastdrop-transfer` so that verification opens a streaming `fs::File` and invokes `compute_reader_sha256`:
```rust
let mut finalized_file = fs::File::open(&final_path)?;
let computed_hash = compute_reader_sha256(&mut finalized_file)?;
if computed_hash != file_metadata.hash {
    let _ = fs::remove_file(&final_path); // Remove corrupt file
    return Err(TransferError::IntegrityMismatch { ... });
}
```
This reduces memory consumption during verification to **8 KB flat**, regardless of file size.

---

## 5. Storage Collision & Path Traversal Protections

1. **Path Sanitization:** Every path in the manifest passes through `sanitize_relative_path()`, stripping root slashes, Windows device names (`AUX`, `CON`), and directory traversal symbols (`..`).
2. **File Collisions:** If `report.pdf` already exists in the download folder, the application must safely generate an indexed filename (`report (1).pdf`) before finalizing rather than silently overwriting existing user data.
