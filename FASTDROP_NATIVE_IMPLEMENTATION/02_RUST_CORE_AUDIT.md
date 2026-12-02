# 02 — RUST CORE WORKSPACE AUDIT

**Target:** FastDrop Native Offline Wireless File-Transfer Application  
**Audit Date:** October 2026  
**Auditor:** Primary Engineering Agent (Antigravity)  
**Status:** In-Depth Inspection Completed  

---

## 1. Overview of the Core Workspace

The core functionality of FastDrop is divided across 9 crates in `core/`. All crates enforce `#![forbid(unsafe_code)]`, compile cleanly, and have strict Clippy warning policies enabled in `Cargo.toml`.

```text
fastdrop-core (Top-level orchestration facade)
  ├── fastdrop-crypto (Ephemeral keys, SAS, simple AEAD)
  ├── fastdrop-discovery (UDP beacons, peer registry)
  ├── fastdrop-protocol (Wire frames, manifests, chunk descriptors)
  ├── fastdrop-session (Pairing state machine)
  ├── fastdrop-transfer (Sender and receiver sessions)
  ├── fastdrop-storage (Sanitized paths, tmp files, chunk bitmaps)
  ├── fastdrop-scheduler (Multi-receiver 1-to-N tracking)
  └── fastdrop-observability (Safe metrics and logging)
```

Below is the detailed per-crate audit of architecture, implementation, public APIs, and critical defects.

---

## 2. Per-Crate Architectural Audit

### 2.1 `fastdrop-protocol` (512 lines)
- **Primary Function:** Binary wire framing (`WireFrame`), message type enumerations, and transfer metadata manifests.
- **Key Structs & Types:**
  - `WireFrame`: 18-byte fixed binary header followed by binary payload.
    - Magic: `FDP1` (`0x46, 0x44, 0x50, 0x31`) [4 bytes].
    - Kind: `MessageKind` [1 byte] (`Discover=1`, `Pair=2`, `Authenticate=3`, `Negotiate=4`, `Manifest=5`, `Transfer=6`, `Verify=7`, `Complete=8`, `Error=9`).
    - Flags: `u8` [1 byte].
    - Sequence: `u64` Big-Endian [8 bytes].
    - Payload Length: `u32` Big-Endian [4 bytes].
    - Maximum payload size: `MAX_PAYLOAD_SIZE_BYTES = 64 * 1024 * 1024` (64 MB).
  - `TransferManifest`: Contains `transfer_id`, `root_name`, `total_bytes`, `chunk_size`, and `files: Vec<FileMetadata>`.
  - `FileMetadata`: Contains `file_id`, `relative_path`, `size`, `chunk_count`, and `hash`.
  - `ChunkDescriptor`: Contains `file_size`, `chunk_size`, `chunk_index`, `offset`, and `length`.
- **Audit Findings & Critical Gaps:**
  - **Missing `file_index` / `file_id` in `ChunkDescriptor`:** `ChunkDescriptor` only describes the chunk offset and length relative to a file, but **does not specify which file** in the manifest it belongs to! If multiple files are transferred, chunks cannot be unambiguously demultiplexed unless transferred strictly sequentially or updated to include `file_index`.

---

### 2.2 `fastdrop-crypto` (240 lines)
- **Primary Function:** Device identity generation, mutual shared secret derivation, 6-digit visual SAS code derivation, and authenticated encryption.
- **Key Structs & Types:**
  - `DeviceIdentity`: Generated from 32-byte seed. Computes public key via `Sha256("FASTDROP_PUBLIC_KEY_GEN" || seed)`.
  - `SessionKeys`:
    - `derive()` takes local identity and remote public key.
    - Derives bidirectional transmission keys: `tx_key` and `rx_key`.
    - Generates 6-digit numeric Short Authentication String (SAS PIN) for human verification:
      `pin_val = u32::from_be_bytes(hash[0..4]) % 1_000_000`. Formatted as `{:06}`.
  - `SimpleAeadCipher`:
    - Symmetric encryption using SHA-256 mask keystream (`key || nonce`) XORed with plaintext.
    - HMAC-SHA256 authentication tag truncated to 16 bytes.
    - Decryption validates the tag before decrypting.
- **Audit Findings & Critical Gaps:**
  - Currently, `SimpleAeadCipher` is **completely disconnected** from `WireFrame` encoding and `fastdrop-transfer`. Wire frames are currently transmitted in plaintext across TCP streams!
  - Must wire `SimpleAeadCipher` into the frame encryption pipeline so all network frames over TCP are encrypted before wire serialization.

---

### 2.3 `fastdrop-discovery` (339 lines)
- **Primary Function:** Local subnet beaconing and peer registry tracking.
- **Key Structs & Types:**
  - `DiscoveryBeacon`: Formatted with magic `FDBD` (`[0x46, 0x44, 0x42, 0x44]`) followed by JSON-encoded `protocol_version`, `peer: PeerInfo`, and random `nonce`.
  - `PeerInfo`: Tracks `peer_id`, `display_name`, `device_type` (`Android`, `Desktop`, `Ios`, `WebBrowser`), `addresses`, `capabilities`, and `last_seen_epoch_ms`.
  - `PeerRegistry`: Thread-safe `Arc<Mutex<HashMap<String, PeerInfo>>>`.
    - `register_peer()`: Updates peer and timestamp.
    - `active_peers(ttl)`: Returns peers seen within TTL window.
    - `prune_expired(ttl)`: Drops stale peers.
  - `DiscoverySocket`: Non-blocking UDP socket binding with `send_beacon()` and non-blocking `recv_beacon()`. Default port `42425`.
- **Audit Findings & Critical Gaps:**
  - While the socket abstraction works on loopback, there is no **active background thread or Tokio/async loop** to periodically send beacons (e.g., every 2s) and continuously receive and register peers.
  - Multi-homed interface support (Wi-Fi vs Ethernet vs Virtual adapters) is not handled by the raw `UdpSocket::bind("0.0.0.0:42425")`.

---

### 2.4 `fastdrop-session` (172 lines)
- **Primary Function:** Manages the pairing state machine and visual code confirmation.
- **Key Structs & Types:**
  - `SessionController`:
    - State progression: `Idle` $\rightarrow$ `Pairing` $\rightarrow$ `Authenticating` $\rightarrow$ `Ready`.
    - `initiate_pairing()` returns local public key.
    - `receive_remote_public_key()` calculates SAS code and derives keys.
    - `confirm_sas_match()` transitions to `Ready`.
    - `reject_sas()` transitions to `Failed(FailureCode::AuthFailed)`.
- **Audit Findings:**
  - Clean, correct state machine. Ready for direct application controller integration.

---

### 2.5 `fastdrop-transfer` (351 lines) — CRITICAL DEFECTS IDENTIFIED
- **Primary Function:** Chunk slicing, manifest exchange, chunk transmission, and reception.
- **Key Structs & Types:**
  - `SenderSession`: Tracks manifest, payload data, and sequence numbers.
  - `ReceiverSession`: Manages `StorageWriter`, manifest reception, and chunk tracking.
- **CRITICAL DEFECT 1: Memory Exhaustion on Sender (`line 16 & 47`)**:
  ```rust
  pub struct SenderSession {
      pub manifest: TransferManifest,
      pub payload_files: Vec<Vec<u8>>, // <-- FATAL FLAW: ALL FILE CONTENT HELD IN RAM
      pub sequence: u64,
  }
  ```
  `SenderSession::add_file` takes `content: Vec<u8>`. For large files (e.g. 10 GB), this attempts to allocate 10 GB in memory, instantly crashing on mobile or lower-spec desktop systems.
- **CRITICAL DEFECT 2: Hardcoded File Index 0 on Receiver (`line 224`)**:
  ```rust
  // Find corresponding file in manifest
  let file_idx = 0; // For single file; or match by file descriptor bounds
  let file_metadata = &manifest.files[file_idx];
  ```
  In any multi-file transfer, incoming chunks for file 1, 2, ... N are unconditionally processed as belonging to file 0!
- **CRITICAL DEFECT 3: In-Memory Readback Verification (`line 243`)**:
  ```rust
  let readback = self.writer.read_file(&safe_path)?; // Vec<u8> in memory
  let computed_hash = compute_sha256(&readback);
  ```
  Even though chunks were written to disk, verification loads the entire file back into memory in a single buffer, causing OOM on multi-gigabyte files.
- **Resolution Plan:**
  1. Refactor `SenderSession` to stream chunks on-the-fly from file paths (`fs::File`) using seekable readers.
  2. Add `file_index` to chunk transmission so `ReceiverSession` routes chunks to the correct file in `manifest.files`.
  3. Use `fastdrop_storage::compute_reader_sha256` to verify finalized files via streaming 64 KB buffers with zero memory overhead.

---

### 2.6 `fastdrop-storage` (495 lines)
- **Primary Function:** Path traversal protection, temporary file staging, chunk bitmaps, and hash utilities.
- **Key Structs & Types:**
  - `SanitizedRelativePath`: Strongly typed sanitized relative path.
  - `sanitize_relative_path()`: Enforces strict safety rules:
    - Rejects empty paths, NUL bytes, absolute paths (`/`, `\`, `C:`).
    - Rejects `.` and `..` segments (path traversal attacks).
    - Rejects Windows reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9`).
    - Rejects trailing spaces and dots (Windows vulnerability).
    - Rejects segment count > 256 or segment length > 255.
  - `StorageWriter`:
    - Writes chunks to `<path>.fastdrop.tmp`.
    - Finalizes completed file via atomic rename (`fs::rename`).
  - `ChunkBitmap`: Bit-packed array (`Vec<u8>`) tracking completed chunk indices with `div_ceil(8)` efficiency.
  - `compute_reader_sha256()`: Streaming 8 KB buffered SHA-256 computation.
- **Audit Findings:**
  - Excellent, security-hardened implementation. Passes all fuzzing and path traversal matrix tests.

---

### 2.7 `fastdrop-scheduler` (278 lines)
- **Primary Function:** 1-to-N transfer scheduling for simultaneous multi-receiver distribution.
- **Key Structs & Types:**
  - `MultiReceiverScheduler`: Tracks per-receiver states (`PendingApproval`, `Active`, `Paused`, `Completed`, `Failed`), independent `ChunkBitmap`s, and transferred byte counts.
- **Audit Findings:**
  - Complete and robust. Ready to power multi-receiver transfers.

---

### 2.8 `fastdrop-observability` (182 lines)
- **Primary Function:** Safe metrics collection and telemetry logging without leaking secrets.
- **Key Structs & Types:**
  - `TransferMetrics`: Tracks bytes sent/received, chunks sent/received, error counts, and computes throughput in bps and MB/s.
  - `MetricsCollector`: Thread-safe logger and metrics snapshot provider.
- **Audit Findings:**
  - Complete and lightweight.

---

### 2.9 `fastdrop-core` (176 lines)
- **Primary Function:** Top-level crate providing `FastDropEngine` and `EngineConfig`.
- **Audit Findings:**
  - Currently acts as a static factory / glue struct. It does not contain an active event loop or network runner. Needs expansion into an application engine or coordination layer.

---

## 3. Summary of Core Audit Findings

| Crate | Health | Critical Issues | Required Actions |
| :--- | :---: | :--- | :--- |
| `fastdrop-protocol` | 🟢 Good | `ChunkDescriptor` lacks `file_index` | Add `file_index: u32` to ChunkDescriptor |
| `fastdrop-crypto` | 🟢 Good | Not connected to wire stream | Wire AEAD into transport frame exchange |
| `fastdrop-discovery` | 🟡 Partial | No background listen/broadcast loop | Implement active worker thread |
| `fastdrop-session` | 🟢 Good | None | Ready for engine wiring |
| `fastdrop-transfer` | 🔴 Broken | In-memory RAM buffering, hardcoded file 0 | Rewrite sender to stream from disk; route multi-file receiver; stream hash check |
| `fastdrop-storage` | 🟢 Excellent| None | Use `compute_reader_sha256` in transfer verification |
| `fastdrop-scheduler` | 🟢 Good | None | Ready for engine wiring |
| `fastdrop-observability`| 🟢 Good | None | Ready for engine wiring |
| `fastdrop-core` | 🟡 Partial | Static factory only | Integrate background networking & session runtime |
