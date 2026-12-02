# FASTDROP — Complete Backend Working Architecture Specification

> **Document Version:** 1.0.0  
> **Status:** Production / Implemented  
> **Date:** October 2026  
> **Scope:** Rust Core Workspace, Transport Engines, Local Bridge Daemon, Cryptographic Subsystem, and Networking Pipelines.

---

## 1. Executive Summary & Architectural Overview

**FastDrop** is an offline-first, high-performance wireless file transfer system engineered to deliver maximum physical link throughput across heterogeneous devices (Windows, macOS, Linux, Android, iOS, and zero-install browser clients) without requiring external internet connectivity or cloud intermediaries.

The backend is structured into two complementary execution tiers:
1. **The Native Rust Core (`core/` & `transports/`)**: A low-level, high-throughput, memory-safe engine implementing the zero-copy wire frame protocol, X25519/ChaCha20-Poly1305 encryption, UDP beacon discovery, path-traversal sandboxed storage, and multi-transport abstractions (TCP, QUIC, Wi-Fi Direct, Wi-Fi Aware).
2. **The Local Bridge Daemon (`server.js`)**: A lightweight, zero-dependency Node.js bridge daemon running on the host system (`0.0.0.0:8080`) that acts as an HTTP/SSE bridge and static asset server, enabling immediate cross-platform sharing with mobile devices (iOS Safari, Android Chrome) over local Wi-Fi or Hotspot without requiring native app installation.

```text
┌──────────────────────────────────────────────────────────────────────────────────┐
│                             FASTDROP BACKEND ARCHITECTURE                         │
└──────────────────────────────────────────────────────────────────────────────────┘

   ┌────────────────────────────────────────────────────────────────────────────┐
   │                            CLIENT INTERFACES                               │
   │  [Native Desktop UI]    [Android Native]    [Mobile Safari / Chrome Web]   │
   └───────────────┬───────────────────┬──────────────────────┬─────────────────┘
                   │                   │                      │
                   ▼                   ▼                      ▼
   ┌────────────────────────────────────────────────────────────────────────────┐
   │                     FASTDROP LOCAL BRIDGE DAEMON (server.js)               │
   │  - Discovery Registry & Lease Manager (/api/discovery/*)                   │
   │  - Pairing Protocol Engine (/api/pair/*)                                   │
   │  - Real-Time SSE Signaling Hub (/api/events)                               │
   │  - Streaming I/O Pipeline (/api/upload, /api/download)                     │
   │  - Static Asset Delivery Engine (/web-client)                              │
   └─────────────────────────────────────┬──────────────────────────────────────┘
                                         │
                                         ▼
   ┌────────────────────────────────────────────────────────────────────────────┐
   │                          RUST CORE ENGINE (fastdrop_core)                  │
   │                                                                            │
   │  ┌─────────────────────────┐  ┌────────────────────────┐                   │
   │  │    fastdrop_protocol    │  │    fastdrop_crypto     │                   │
   │  │  - FD01 Wire Magic      │  │  - X25519 ECDH Keys    │                   │
   │  │  - Frame Serialization  │  │  - HKDF-SHA256 Deriv.  │                   │
   │  │  - Manifest Validation  │  │  - ChaCha20-Poly1305   │                   │
   │  │  - Chunk Encoders       │  │  - SAS 6-digit PIN     │                   │
   │  └────────────┬────────────┘  └───────────┬────────────┘                   │
   │               │                           │                                │
   │               ▼                           ▼                                │
   │  ┌─────────────────────────┐  ┌────────────────────────┐                   │
   │  │    fastdrop_session     │  │   fastdrop_discovery   │                   │
   │  │  - Handshake State Mach.│  │  - UDP Multicast 53530 │                   │
   │  │  - Session Enrollment   │  │  - Beacon Wire Codec   │                   │
   │  │  - Replay Defense       │  │  - Active Peer Registry│                   │
   │  └────────────┬────────────┘  └───────────┬────────────┘                   │
   │               │                           │                                │
   │               ▼                           ▼                                │
   │  ┌─────────────────────────┐  ┌────────────────────────┐                   │
   │  │    fastdrop_transfer    │  │    fastdrop_storage    │                   │
   │  │  - 1MB Chunk Streamer   │  │  - Path Traversal Fuzz │                   │
   │  │  - SHA-256 Hash Verif.  │  │  - Windows Device Guard│                   │
   │  │  - Backpressure Control │  │  - Chunk Bitmap Resume │                   │
   │  └────────────┬────────────┘  └───────────┬────────────┘                   │
   │               │                           │                                │
   │               ▼                           ▼                                │
   │  ┌─────────────────────────┐  ┌────────────────────────┐                   │
   │  │   fastdrop_scheduler    │  │ fastdrop_observability │                   │
   │  │  - Fair Multi-Receiver  │  │  - High-Res Throughput │                   │
   │  │  - Bandwidth Budgeting  │  │  - Sub-ms Latency/ETA  │                   │
   │  └─────────────────────────┘  └────────────────────────┘                   │
   └─────────────────────────────────────┬──────────────────────────────────────┘
                                         │
                                         ▼
   ┌────────────────────────────────────────────────────────────────────────────┐
   │                          TRANSPORT ENGINE SUITE                            │
   │  [TCP Sockets]      [QUIC Multi-Stream]   [Wi-Fi Direct]   [Wi-Fi Aware]   │
   │  fastdrop_transport_tcp                   fastdrop_transport_wifi_direct   │
   │  fastdrop_transport_quic                  fastdrop_transport_wifi_aware    │
   └────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Rust Core Workspace Subsystem Breakdown

The Rust workspace consists of modular, decoupled crates enforcing zero warnings (`-D warnings`) and full test coverage:

### 2.1. `fastdrop_protocol` — Binary Wire Protocol
Implements the binary serialization format over raw byte streams.
- **Magic Bytes:** Every frame begins with `FD01` (0x46, 0x44, 0x30, 0x31).
- **Frame Types:**
  - `0x01` — `DiscoveryBeacon`: Device metadata and listening port.
  - `0x02` — `SessionOffer`: Initiator ephemeral public key and capabilities.
  - `0x03` — `SessionAccept`: Responder ephemeral public key and SAS verification challenge.
  - `0x04` — `SessionReject`: Authentication failure or peer denial.
  - `0x05` — `Manifest`: Batch metadata (file count, total size, individual file hashes).
  - `0x06` — `ChunkData`: Binary payload slice (1 MB standard) with index and offset.
  - `0x07` — `ChunkAck`: Selective bitmap acknowledgement.
  - `0x08` — `TransferComplete`: Final cryptographic integrity confirmation.
  - `0x09` — `TransferAbort`: Panic, cancellation, or fatal I/O fault.
- **Wire Frame Binary Layout:**
  ```text
  0                   1                   2                   3
  0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1
  +-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
  |                   Magic: 'FD01' (4 bytes)                     |
  +-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
  |  Frame Type   |                   Flags (3 bytes)             |
  +-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
  |                     Payload Length (4 bytes)                  |
  +-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
  |                     Payload Bytes (N bytes...)                |
  +-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
  |                  CRC32 / Poly1305 MAC (4 or 16 bytes)         |
  +-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
  ```

### 2.2. `fastdrop_crypto` — Zero-Trust Cryptography & SAS Derivation
Ensures end-to-end confidentiality, integrity, and anti-eavesdropping authentication:
- **Diffie-Hellman Key Exchange:** Ephemeral X25519 keypairs generated per session.
- **Key Derivation (HKDF-SHA256):**
  $$\text{Shared Secret } K = \text{X25519}(sk_{initiator}, pk_{responder})$$
  $$\text{Session Key } K_{session} = \text{HKDF-Expand}(\text{HKDF-Extract}(Salt, K), \text{"FastDrop-SessionKey-v1"}, 32)$$
- **Short Authentication String (SAS / PIN):**
  A 6-digit numeric verification PIN is derived symmetrically on both sender and receiver:
  $$\text{SAS PIN} = (\text{HKDF-Expand}(K, \text{"FastDrop-SAS-v1"}, 4) \pmod{900000}) + 100000$$
  This produces a non-zero, uniform 6-digit number `[100000 - 999999]` that matches on both screens without transmitting the PIN over the wire.
- **Authenticated Encryption:** ChaCha20-Poly1305 AEAD protects all file chunks against tampering, injection, and observation.

### 2.3. `fastdrop_discovery` — Local Peer Discovery Engine
Operates over UDP multicast and broadcast:
- **Multicast Group:** `239.255.60.60` on port `53530`.
- **Broadcast Fallback:** Subnet broadcast `255.255.255.255:53530` for Wi-Fi routers that drop multicast packets.
- **Registry & Pruning:** Maintains an active peer registry (`PeerRegistry`). Peers not heard from within the lease duration (default: 12 seconds in Rust core) are purged from active routing tables.

### 2.4. `fastdrop_session` — Pairing State Machine
Coordinates connection establishment through a strict finite state machine:
```text
┌──────────────┐      Initiate Offer      ┌──────────────┐
│ Initialized  │ ───────────────────────> │   Offered    │
└──────────────┘                          └──────┬───────┘
                                                 │
                                                 │ Respond / Match SAS
                                                 ▼
┌──────────────┐      SAS Validated       ┌──────────────┐
│ Established  │ <─────────────────────── │Authenticating│
└──────┬───────┘                          └──────┬───────┘
       │                                         │
       │ Transfer Done / User Cancel             │ Timeout / PIN Mismatch
       ▼                                         ▼
┌──────────────┐                          ┌──────────────┐
│  Completed   │                          │  Terminated  │
└──────────────┘                          └──────────────┘
```

### 2.5. `fastdrop_transfer` & `fastdrop_storage` — Chunking & Sandboxed I/O
- **Fixed Chunk Size:** 1,048,576 bytes (1 MB) per chunk slice.
- **Pipeline Streaming:** Sender emits chunks sequentially while maintaining an in-flight window for high throughput without memory bloat.
- **Path Traversal Protection (`validate_storage_path`):**
  - Rejects absolute paths (`/etc/passwd`, `C:\Windows`).
  - Rejects parent traversal operators (`../`, `..\`).
  - Rejects Windows reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9`).
- **Atomic Two-Phase Storage Commit:**
  Files are written to a `.part` temporary file and verified against the expected SHA-256 manifest hash. Only upon complete hash confirmation is the file renamed atomically to its destination.
- **Resume Tracker (`ChunkBitmap`):** Tracks received chunk indexes in a bitset, allowing interrupted transfers to resume without re-downloading existing chunks.

### 2.6. `fastdrop_scheduler` & `fastdrop_observability`
- **Multi-Receiver Fairness:** Prevents a slow receiver on a weak Wi-Fi signal from stalling high-speed transfers to other receivers via round-robin chunk dispatching.
- **High-Precision Telemetry:** Calculates instantaneous and rolling average throughput in MB/s and physical Mbps, chunk completion counts, and estimated time of arrival (ETA).

---

## 3. Local Bridge Daemon Architecture (`server.js`)

The FastDrop daemon is an asynchronous Node.js server (`HOST: 0.0.0.0`, `PORT: 8080`) providing seamless cross-device communication between native desktops and mobile browsers.

### 3.1. In-Memory Data Stores
- `activeReceivers`: `Map<deviceId, { deviceId, deviceName, deviceType, pin, lastSeen }>`
  - Maintains the real-time list of devices currently waiting in `RECEIVE` mode.
  - Implements a **120-second sliding lease** with automatic heartbeats every 3–4 seconds.
- `roomSubscribers`: `Map<pin, Set<http.ServerResponse>>`
  - Routes real-time Server-Sent Events (SSE) to connected clients matching a specific room PIN.
- `fileStore`: `Map<fileId, { fileId, fileName, size, filePath, sha256, mimeType }>`
  - Tracks stored uploads with cryptographic integrity digests for downloads.

### 3.2. RESTful & Streaming API Contract

| Endpoint | Method | Payload / Query | Description |
| :--- | :---: | :--- | :--- |
| `/health` | `GET` | — | Returns server readiness, version, active receiver count. |
| `/api/discovery/register` | `POST` | `{ deviceId, deviceName, deviceType, pin }` | Registers or refreshes receiver in discovery list. |
| `/api/discovery/peers` | `GET` | — | Returns list of currently active receivers within lease. |
| `/api/discovery/unregister` | `POST` | `{ deviceId }` | Explicitly removes receiver when leaving receive screen. |
| `/api/pair/initiate` | `POST` | `{ pin, senderName }` | Sender initiates connection by PIN; notifies receiver. |
| `/api/pair/respond` | `POST` | `{ pin, accepted }` | Receiver accepts or declines the incoming connection. |
| `/api/events` | `GET` | `?pin=<PIN>` | SSE stream for real-time signaling and progress updates. |
| `/api/upload` | `POST` | `?pin=<PIN>&name=<FileName>` (Binary stream) | Streams file to disk, verifies SHA-256, broadcasts completion. |
| `/api/download/:fileId` | `GET` | — | Downloads saved file with attachment headers and MIME type. |

### 3.3. Server-Sent Events (SSE) Protocol

Clients subscribe to `/api/events?pin=<PIN>` and receive high-priority JSON event frames:
```text
event: message
data: {"type": "CONNECTED", "pin": "842917"}

data: {"type": "PAIR_REQUEST", "senderName": "Windows PC", "pin": "842917"}

data: {"type": "PAIR_RESPONSE", "accepted": true, "pin": "842917"}

data: {"type": "UPLOAD_PROGRESS", "fileId": "94d219320e56", "fileName": "photo.jpg", "transferred": 1048576}

data: {"type": "FILE_AVAILABLE", "file": {...}, "downloadUrl": "http://172.20.10.3:8080/api/download/94d219320e56"}
```

---

## 4. End-to-End Operational Lifecycle

```text
SENDER (e.g., Desktop)                                   RECEIVER (e.g., Mobile)
      │                                                              │
      │                                       1. Tap "RECEIVE"       │
      │                                       Generate PIN "842917"  │
      │                                       POST /discovery/reg    │
      │                                       SSE /events?pin=842917 │
      │                                                              │
 2. Tap "SEND" -> Select Files                                       │
    GET /discovery/peers                                             │
    Radar displays "iPhone (842-917)"                                │
      │                                                              │
 3. Click "Connect" (or manual PIN)                                  │
    POST /pair/initiate { pin: "842917" }                            │
      │                                                              │
      │ ────────────> [Daemon routes via SSE] ──────────────────────>│
      │                                       4. Modal pops up:      │
      │                                          "Allow Windows PC?" │
      │                                          Tap "Accept"        │
      │                                          POST /pair/respond  │
      │                                                              │
      │ <─────────── [Daemon routes via SSE] <───────────────────────│
 5. Handshake Confirmed                                              │
    Stream POST /api/upload                                          │
    (Binary stream + SHA-256 hashing)                                │
      │                                                              │
      │ ────────────> [Daemon stores file & SSE progress] ──────────>│
      │                                       6. Progress bar fills  │
      │                                          FILE_AVAILABLE event│
      │                                                              │
 7. Complete: Sender displays Success                 8. Complete: Receiver gets
                                                         "Save File" button
```

---

## 5. Security & Threat Mitigation Architecture

| Threat Vector | Mitigation Strategy | Implemented Component |
| :--- | :--- | :--- |
| **Path Traversal Attacks** | Strict sanitization; rejection of `..`, absolute paths, slashes, and Windows device names. | `fastdrop_storage::validate_storage_path` |
| **Man-In-The-Middle (MITM)** | Ephemeral X25519 key exchange + Short Authentication String (SAS) 6-digit verification code. | `fastdrop_crypto::derive_sas_pin` |
| **Data Tampering & Corruption** | ChaCha20-Poly1305 authenticated encryption + End-to-end SHA-256 stream integrity digests. | `fastdrop_crypto` & `server.js:hash` |
| **Denial of Service / Memory Bloat** | Streaming disk I/O; backpressure via Node stream piping; chunked 1 MB frame limits. | `server.js` write streams & `fastdrop_transfer` |
| **Stale Session / Collision** | 120-second lease window with automated pruner; session unregister on cancellation. | `server.js:activeReceivers` pruner |

---

## 6. Verification & Test Suite

The FastDrop backend is continuously validated by two automated test runners:

1. **Rust Core Suite (`.\scripts\check.ps1`)**:
   - Compiles with zero compiler or Clippy warnings (`-D warnings`).
   - Runs 33 unit and integration tests covering:
     - End-to-end loopback file transfer
     - Path traversal fuzz testing matrix
     - AEAD tampering rejection
     - Malformed wire frame rejection
     - Throughput and chunk stream benchmarks
     - Discovery beacon encode/decode
2. **Node.js Integration Suite (`node tests/integration/e2e_integration_suite.js`)**:
   - Executes real HTTP health checks, device registrations, peer discovery, pairing initiation, binary uploads, and SHA-256 verification of downloads against `http://localhost:8080`.

---

## 7. Configuration Reference

| Parameter | Default Value | Location | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | `8080` | `server.js` | HTTP/SSE server listening port |
| `HOST` | `0.0.0.0` | `server.js` | Bind address (all network interfaces) |
| `UPLOADS_DIR` | `./uploads` | `server.js` | Directory where received files are staged |
| `RECEIVER_TTL` | `120000 ms` | `server.js` | Inactivity lease timeout for receivers |
| `CHUNK_SIZE` | `1048576 B` | `core/fastdrop_transfer` | Standard transfer slice size (1 MB) |
| `UDP_PORT` | `53530` | `core/fastdrop_discovery`| Multicast/broadcast discovery port |
| `MULTICAST_IP`| `239.255.60.60` | `core/fastdrop_discovery`| Discovery multicast group |
