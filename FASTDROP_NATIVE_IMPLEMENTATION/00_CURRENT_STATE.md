# 00 — CURRENT STATE AUDIT

**Target:** FastDrop Native Offline Wireless File-Transfer Application  
**Audit Date:** October 2026  
**Auditor:** Primary Engineering Agent (Antigravity)  
**Status:** Complete Initial Engineering Audit  

---

## 1. Executive Summary of Current State

FastDrop is designed to be a high-performance, offline-first, local wireless device-to-device file transfer system (SHAREit-style) that operates with **zero Internet access, no external servers, no cloud storage, and no user accounts**.

Currently, the repository exists in a **dual-stack, partially integrated state**:
1. **The Rust Core Workspace (`core/`, `transports/`)**:
   - A 14-crate modular Rust workspace implementing protocol framing (`FDP1`), basic cryptographic derivation and simple AEAD encryption, peer registry, UDP beacon discovery sockets, single-file transfer sessions, path-sanitized storage with temporary files, and multi-receiver scheduling.
   - Passes all 33 existing Rust tests with zero warnings (`-D warnings` enforced, `#![forbid(unsafe_code)]`).
   - **Crucial Reality:** The Rust core is **completely disconnected** from the current running user interface. It has no active network runtime connecting discovery, pairing, and TCP transfer into a cohesive background daemon or client library.
2. **The Active Web Daemon & Frontend Bridge (`server.js`, `web-client/`)**:
   - A standalone Node.js HTTP server (`server.js`) listening on `0.0.0.0:8080`.
   - Manages an in-memory device registry, Server-Sent Events (SSE) rooms, REST endpoints (`/api/discovery/*`, `/api/pair/*`, `/api/upload`, `/api/download/*`), and saves files directly to `./uploads/`.
   - The web client (`web-client/app.js`, `index.html`, `styles.css`) is a vanilla JavaScript single-page application communicating exclusively with `server.js`.
   - **Crucial Reality:** `server.js` implements its own lightweight JavaScript upload/download logic. It does **not** invoke the Rust core.

---

## 2. Quantitative Codebase Audit

### 2.1 Workspace Structure

```text
fastdrop/
├── Cargo.toml                              [Workspace definition: 14 crates]
├── server.js                               [379 lines Node.js HTTP/SSE bridge]
├── core/
│   ├── fastdrop-core/                      [Top-level orchestration facade: 176 lines]
│   ├── fastdrop-protocol/                  [Wire framing & manifest definitions: 512 lines]
│   ├── fastdrop-crypto/                    [Identity, SAS, and simple AEAD: 240 lines]
│   ├── fastdrop-discovery/                 [UDP beacon & peer registry: 339 lines]
│   ├── fastdrop-session/                   [Pairing state machine: 172 lines]
│   ├── fastdrop-transfer/                  [Chunk sender & receiver sessions: 351 lines]
│   ├── fastdrop-storage/                   [Safe storage, sanitization & bitmaps: 495 lines]
│   ├── fastdrop-scheduler/                 [1-to-N multi-receiver scheduler: 278 lines]
│   └── fastdrop-observability/             [Safe telemetry & metrics: 182 lines]
├── transports/
│   ├── fastdrop-transport-tcp/             [TCP listener & stream framing: 160 lines]
│   ├── fastdrop-transport-quic/            [Stub descriptor: 38 lines]
│   ├── fastdrop-transport-http-fallback/   [Stub descriptor: 36 lines]
│   ├── fastdrop-transport-wifi-direct/     [Stub descriptor: 38 lines]
│   └── fastdrop-transport-wifi-aware/      [Stub descriptor: 38 lines]
├── web-client/
│   ├── app.js                              [661 lines frontend application logic]
│   ├── index.html                          [414 lines UI DOM structure]
│   └── styles.css                          [694 lines cyberpunk dark theme]
├── clients/
│   ├── README.md                           [Target descriptions]
│   ├── desktop/                            [Empty placeholder]
│   ├── android/                            [Empty placeholder]
│   └── ios/                                [Empty placeholder]
└── tests/
    ├── end_to_end_transfer_test.rs         [Integration test across core]
    ├── path_traversal_fuzz_test.rs         [Path safety tests]
    └── throughput_benchmark_test.rs        [1 MB chunk memory benchmark]
```

### 2.2 Test Results Baseline

Execution of `cargo test --workspace` confirms:
- Total test binaries: 16
- Total unit/integration tests: 33
- Tests passed: 33
- Tests failed: 0
- Ignored: 0
- Clippy status: 0 warnings, strict pedantic checks enabled.

---

## 3. Detailed Component State

| Component | Language / Tech | Current Implementation | Completeness | Native Production Ready? |
| :--- | :--- | :--- | :--- | :--- |
| **Protocol Wire Framing** | Rust (`fastdrop-protocol`) | FDP1 18-byte binary framing, ChunkDescriptor, TransferManifest | 90% | Needs `file_index` / `file_id` in chunk header |
| **Cryptography** | Rust (`fastdrop-crypto`) | SHA-256 key derivation, SAS visual PIN, SimpleAeadCipher | 75% | Functional custom AEAD; disconnected from wire stream |
| **Peer Discovery** | Rust (`fastdrop-discovery`) | UDP socket beacon encode/decode, in-memory PeerRegistry | 60% | Missing background listener/broadcaster thread |
| **Session State** | Rust (`fastdrop-session`) | State machine (Idle, Pairing, Authenticating, Ready) | 85% | Needs network event integration |
| **File Transfer Engine** | Rust (`fastdrop-transfer`) | SenderSession, ReceiverSession | 40% | **Critical Flaw:** Loads full files to memory; receiver hardcoded to file 0 |
| **Storage & Resume** | Rust (`fastdrop-storage`) | Path sanitization, atomic tmp rename, ChunkBitmap | 90% | Safe, streams chunks to disk, needs streaming file hashing |
| **Scheduler** | Rust (`fastdrop-scheduler`) | 1-to-N multi-receiver progress tracking, bitmap per receiver | 85% | Ready for engine wiring |
| **Observability** | Rust (`fastdrop-observability`)| MetricsCollector, throughput calculation, safe logging | 90% | Complete |
| **TCP Transport** | Rust (`fastdrop-transport-tcp`)| TcpListener, TcpStream with WireFrame encode/decode | 75% | Functional blocking TCP adapter; needs buffer flow control |
| **Other Transports** | Rust (`transports/*`) | QUIC, Wi-Fi Direct, Wi-Fi Aware, HTTP fallback | 5% | Placeholder capability structs only |
| **Application Controller** | None | Not implemented | 0% | Missing top-level controller API |
| **Desktop Native App** | None | `clients/desktop` is empty | 0% | Needs Tauri / native UI layer |
| **Web Server Bridge** | Node.js (`server.js`) | HTTP/SSE server, in-memory discovery, single-file upload/download | 80% (Dev bridge) | **Not target architecture** |
| **Web Client UI** | HTML/JS/CSS (`web-client`) | SHAREit dark cyberpunk UI, single file upload, simulated QR | 70% (Web) | Dependent on `server.js`; has multi-file dropping bug |

---

## 4. Confirmed Bugs & Architectural Mismatches

1. **Dual Stack Disconnection**:
   - `server.js` and `web-client` do not interact with the Rust core in any way.
   - The user cannot run the Rust engine from the UI or perform native transfers without `server.js`.
2. **Multi-File Dropping Bug (`web-client/app.js` line 467)**:
   - When multiple files are queued in the UI, `startTransferStream()` executes:
     `const file = queueFiles[0];`
     Files index 1..N are silently discarded.
3. **Core In-Memory Exhaustion Bug (`fastdrop-transfer/src/lib.rs` line 16)**:
   - `SenderSession` stores `payload_files: Vec<Vec<u8>>`. Adding a 10 GB file will attempt to allocate 10 GB in heap memory and panic with OOM.
4. **Receiver Single-File Hardcoding (`fastdrop-transfer/src/lib.rs` line 224)**:
   - `ReceiverSession::receive_frame` hardcodes `let file_idx = 0;`. Chunks for any subsequent file in a multi-file transfer are written into the first file.
5. **Receiver Full-Memory Verification (`fastdrop-transfer/src/lib.rs` line 243)**:
   - Verification reads the entire file back into RAM via `self.writer.read_file(&safe_path)?` (`Vec<u8>`) to hash it, defeating the disk-streaming design.
6. **Fake Pause & Simulated QR in Web Client**:
   - `isTransferPaused` flips a boolean but does not throttle or pause the underlying `XMLHttpRequest`.
   - QR scan button simply sets a timeout and simulates a match rather than accessing the camera or decoding QR data.
7. **In-Memory Volatility in `server.js`**:
   - `fileStore` and `activeReceivers` reside in Node.js heap memory; restarting the server breaks download links for files already in `./uploads`.

---

## 5. Offline Operation Assessment

- **Current Web Stack**: Functions across local Wi-Fi without Internet because all assets and endpoints are hosted locally by `server.js`. However, it requires a browser and a running Node.js process.
- **Current Rust Core**: Functions fully offline in unit tests on loopback (`127.0.0.1`), but lacks the network daemon to bind them into an executable.

---

## 6. Audit Verdict

The codebase possesses solid, well-tested protocol and storage foundations in Rust, but has **zero connection between the Rust core and the user interface**, suffers from **in-memory RAM allocation bugs in the transfer crate**, and currently relies on an intermediate Node.js bridge (`server.js`) that is not suitable for the final native offline product.
