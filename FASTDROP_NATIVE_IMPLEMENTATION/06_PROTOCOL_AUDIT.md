# 06 — WIRE PROTOCOL & FRAMING SUBSYSTEM AUDIT

**Target:** FastDrop Native Offline Wireless File-Transfer Application  
**Audit Date:** October 2026  
**Auditor:** Primary Engineering Agent (Antigravity)  
**Status:** In-Depth Inspection Completed  

---

## 1. Overview of the FastDrop Protocol

FastDrop uses a custom binary streaming wire protocol designed for efficient device-to-device file transfer over TCP. It avoids the overhead and complexity of HTTP/2, HTTP/3, or WebSockets for raw chunk transmission, while maintaining strict versioning, integrity, and safety invariants.

The protocol implementation resides in `core/fastdrop-protocol/src/lib.rs` (512 lines).

---

## 2. Binary Wire Framing (`WireFrame`)

### 2.1 Header Specification
Every protocol message on the wire begins with an exact **18-byte fixed binary header**, followed by the payload:

```text
 0                   1                   2                   3
 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|                       Magic: "FDP1"                           |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|  Kind (1 Byte)| Flags (1 Byte)|        Sequence Number        |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+                               +
|                      Sequence Number (Cont.)                  |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|                   Payload Length (Big-Endian)                 |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|                                                               |
|                   Payload Bytes (Length bytes)                |
|                                                               |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
```

| Field | Size | Type | Description |
| :--- | :---: | :---: | :--- |
| **Magic** | 4 Bytes | Bytes | Constant `FDP1` (`0x46, 0x44, 0x50, 0x31`). Rejects alien protocols. |
| **Kind** | 1 Byte | `u8` Enum | Message type (`MessageKind`). |
| **Flags** | 1 Byte | `u8` | Bit flags (e.g., compression, encryption, continuation). |
| **Sequence** | 8 Bytes | `u64` BE | Monotonically increasing sequence number. Protects against replays. |
| **Payload Length** | 4 Bytes | `u32` BE | Exact byte length of the payload ($0 \le L \le 64\text{ MB}$). |
| **Payload** | $L$ Bytes | Bytes | Message content (JSON manifest, chunk metadata + data, etc.). |

### 2.2 Message Types (`MessageKind`)

```rust
#[repr(u8)]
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
```

---

## 3. Protocol Data Structures

### 3.1 Transfer Manifest (`TransferManifest`)
The manifest describes the entire batch of files to be transferred before any chunk data is sent:

```rust
pub struct TransferManifest {
    pub transfer_id: String,
    pub root_name: String,
    pub total_bytes: u64,
    pub chunk_size: u64,
    pub files: Vec<FileMetadata>,
}
```

**Manifest Validation Invariants (`validate()`):**
1. `transfer_id` must not be blank.
2. `chunk_size` must be $> 0$.
3. `files` must not be empty.
4. Total file count $\le 100\,000$ (`DEFAULT_MAX_FILES_PER_MANIFEST`).
5. Cumulative size of all files must not overflow `u64` and must exactly equal declared `total_bytes`.
6. Each file's relative path, chunk count, and SHA-256 hash are independently validated.

### 3.2 File Metadata (`FileMetadata`)
```rust
pub struct FileMetadata {
    pub file_id: String,
    pub relative_path: String,
    pub size: u64,
    pub chunk_count: u64,
    pub hash: String,
}
```
- `relative_path` max length: 4096 bytes (`DEFAULT_MAX_RELATIVE_PATH_BYTES`).
- `chunk_count` must match $\lceil \text{size} / \text{chunk\_size} \rceil$.

---

## 4. Chunk Framing & Identified Protocol Gap

### 4.1 Current Chunk Payload Format
During the `Transfer` phase, each `WireFrame` payload contains:
1. 4 bytes `u32` Big-Endian: `desc_len` (Length of the chunk descriptor JSON).
2. `desc_len` bytes: UTF-8 JSON of `ChunkDescriptor`.
3. Remaining bytes: Raw binary chunk data.

### 4.2 Current `ChunkDescriptor`:
```rust
pub struct ChunkDescriptor {
    pub file_size: u64,
    pub chunk_size: u64,
    pub chunk_index: u64,
    pub offset: u64,
    pub length: u64,
}
```

### 4.3 CRITICAL PROTOCOL GAP IDENTIFIED:
`ChunkDescriptor` contains no `file_index` or `file_id`!
- When transferring multiple files (e.g. `File 0` of 5 MB and `File 1` of 10 MB):
  - Chunk 0 of File 0: `chunk_index=0, offset=0`.
  - Chunk 0 of File 1: `chunk_index=0, offset=0`.
- If chunks are sent sequentially without an explicit file tag, the receiver has no way of verifying when File 0 ends and File 1 begins without maintaining fragile external state. If chunks are ever interleaved, data will corrupt immediately.

### 4.4 Protocol Upgrade:
Add `file_index: u32` to `ChunkDescriptor`:
```rust
pub struct ChunkDescriptor {
    pub file_index: u32,  // Index of file in manifest.files
    pub file_size: u64,
    pub chunk_size: u64,
    pub chunk_index: u64,
    pub offset: u64,
    pub length: u64,
}
```
This enables unambiguous, deterministic routing of every chunk to its destination file.

---

## 5. End-to-End Protocol Flow

```text
Sender                                                  Receiver
  │                                                        │
  ├──────── WireFrame(Pair, Ephemeral PK) ────────────────►│
  │◄─────── WireFrame(Pair, Ephemeral PK) ─────────────────┤
  │                                                        │
  │                  [User SAS PIN Match]                  │
  │                                                        │
  ├──────── WireFrame(Authenticate, Confirm) ─────────────►│
  │◄─────── WireFrame(Authenticate, Confirm) ──────────────┤
  │                                                        │
  ├──────── WireFrame(Manifest, TransferManifest JSON) ───►│
  │◄─────── WireFrame(Negotiate, Accepted) ────────────────┤
  │                                                        │
  ├──────── WireFrame(Transfer, Chunk 0 File 0) ──────────►│
  ├──────── WireFrame(Transfer, Chunk 1 File 0) ──────────►│
  ├──────── WireFrame(Transfer, Chunk 0 File 1) ──────────►│
  │                     ...                                │
  ├──────── WireFrame(Verify, All Chunks Done) ───────────►│
  │◄─────── WireFrame(Verify, Hashes Confirmed) ───────────┤
  │                                                        │
  ├──────── WireFrame(Complete, Done) ────────────────────►│
  │                                                        │
```
