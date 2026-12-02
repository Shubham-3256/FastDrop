# FASTDROP — FINAL PRODUCTION ARCHITECTURE SPECIFICATION

## 1. High-Level System Architecture

FastDrop is an offline-first, peer-to-peer wireless file-transfer application. The application does not require Internet, cloud infrastructure, or external signaling servers.

```text
               ┌───────────────────────────────────────────────┐
               │              FASTDROP NATIVE APP              │
               │  (Cyberpunk Dark UI / Tauri v2 Desktop / CLI) │
               └───────────────────────┬───────────────────────┘
                                       │ Direct IPC / Rust API
                                       ▼
               ┌───────────────────────────────────────────────┐
               │             FastDropController                │
               │   (Session Orchestrator & State Coordinator)  │
               └───────┬───────────────────────────────┬───────┘
                       │                               │
       ┌───────────────┴──────────────┐ ┌──────────────┴──────────────┐
       │     Discovery Subsystem      │ │      Transfer Subsystem      │
       │ • UDP Multicast (Port 42425) │ │ • TCP Engine (Port 42426)   │
       │ • Peer Registry & TTL Prune  │ │ • SenderSession / Receiver   │
       │ • Beacon Encode / Decode     │ │ • Memory-Bounded Streaming   │
       └──────────────────────────────┘ └──────────────┬──────────────┘
                                                       │
                       ┌───────────────────────────────┴───────────────┐
                       │                                               │
                       ▼                                               ▼
       ┌──────────────────────────────┐                ┌──────────────────────────────┐
       │      Security Subsystem      │                │      Storage Subsystem       │
       │ • Ephemeral X25519 Keys      │                │ • Path Traversal Sanitizer   │
       │ • HKDF-SHA256 Key Derivation │                │ • Atomic `.part` Staging     │
       │ • ChaCha20-Poly1305 AEAD     │                │ • ChunkBitmap Resume State   │
       │ • Visual SAS 6-digit PIN     │                │ • Streaming SHA-256 Hasher   │
       └──────────────────────────────┘                └──────────────────────────────┘
                                       │
                                       ▼
                       ┌───────────────────────────────┐
                       │       Wire Protocol FDP1      │
                       │ • 18-Byte Magic WireHeader    │
                       │ • ChunkDescriptors (Multi-File│
                       │ • Validated TransferManifest  │
                       └───────────────────────────────┘
                                       │
                                       ▼
                       ┌───────────────────────────────┐
                       │    Direct Local Network       │
                       │   (Local Wi-Fi / Hotspot)     │
                       └───────────────────────────────┘
```

---

## 2. Component Layer Responsibilities

### 2.1 Native UI & Presentation Layer (`web-client` + `clients/desktop`)
- **Rendering**: Hardware-accelerated WebView2 on Windows via Tauri v2.
- **Theme**: Cyberpunk high-contrast dark aesthetic (`styles.css`).
- **IPC Interface**: Invokes Rust commands directly via `window.__TAURI__.core.invoke` (`get_device_info`, `pick_files`, `pick_folder`, `start_discovery`, `start_receiver`, `send_to_peer`, `get_transfer_status`, `pause_transfer`, `cancel_transfer`, `open_download_folder`).
- **Browser Fallback**: If running inside an ordinary browser without Tauri, gracefully routes through development HTTP/SSE endpoints.

### 2.2 Application Controller Layer (`fastdrop-core/src/controller.rs`)
- Bridges the UI/CLI and the lower-level protocol modules.
- **State Machine**: Tracks global `SessionState`:
  $$\text{Idle} \rightarrow \text{Discovering} \rightarrow \text{Pairing} \rightarrow \text{Authenticating} \rightarrow \text{Negotiating} \rightarrow \text{Ready} \rightarrow \text{Transferring} \rightleftarrows \text{Paused} \rightarrow \text{Verifying} \rightarrow \text{Completed}$$
- **Metrics Engine**: Samples bytes transferred, rolling throughput ($\text{MB/s}$), remaining ETA, and current file name.

### 2.3 Streaming Transfer Engine (`fastdrop-transfer`)
- **Zero-Copy Disk Streaming**: Uses `FileSource::Path` with `std::io::Seek` and `std::io::Read` to stream 1 MB buffers on demand. File data is never buffered completely into RAM.
- **Multi-File Chunk Multiplexing**: Every chunk carries a `file_index: u32` inside its `ChunkDescriptor`, enabling interleaved multi-file and folder transfers.

### 2.4 Cryptographic Security Layer (`fastdrop-crypto`)
- **Key Exchange**: Ephemeral X25519 Diffie-Hellman key pairs generated per session.
- **Transcript Binding**: Remote public key concatenated with local public key, hashed through HKDF-SHA256 to produce:
  1. 32-byte AEAD symmetric key
  2. 6-digit Short Authentication String (SAS) numeric PIN for out-of-band visual verification.
- **Wire Encryption**: ChaCha20-Poly1305 authenticated encryption with unique per-chunk nonces. Tampered frames are immediately rejected.

### 2.5 Storage & Verification Subsystem (`fastdrop-storage`)
- **Path Sanitization**: `sanitize_relative_path` rejects absolute paths, drive letters, `..` traversal, Windows reserved names (`CON`, `NUL`, `AUX`), and control characters.
- **Temporary Staging**: Incomplete transfers are staged in `<filename>.part`.
- **Streaming Verification**: Before moving to destination, `compute_file_sha256` reads the `.part` file in 8 KB streaming chunks. Only when the computed SHA-256 exactly matches the manifest is the file atomically finalized.

---

## 3. Protocol Wire Framing Specification

Every message on the wire begins with an 18-byte big-endian `WireHeader`:

```text
 0                   1                   2                   3
 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|       Magic: 'F' 'D' 'P' '1'  (0x46445031)                    |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|  Kind (1 Byte)  | Flags (1 Byte)|       Sequence Number       |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|                     Sequence Number (cont.)                   |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|                     Payload Length (4 Bytes)                  |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|                     Payload Data (Variable) ...               |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
```

### Message Kinds:
- `0x01` Discovery
- `0x02` PairRequest
- `0x03` PairResponse
- `0x04` Authenticate
- `0x05` Manifest
- `0x06` Transfer (ChunkDescriptor + Chunk Data)
- `0x07` ChunkAck
- `0x08` Complete
- `0x09` Error
- `0x0A` Pause
- `0x0B` Resume
