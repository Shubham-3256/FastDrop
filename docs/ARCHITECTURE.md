# FastDrop 2.0 — Unified System Architecture

**Status:** Target Architecture (Phase 1 Migration)  
**Primary Platforms:** Windows (Desktop), Android (Mobile)  
**Prepared Future Targets:** Linux, macOS, iOS, Optional Browser Gateway

---

## 1. Architectural Principles

1. **Single Authoritative Rust Engine**: All device identity, discovery, pairing, TLS security, file transfer, storage, history, and diagnostics live in one unified Rust core.
2. **Zero Competing Backends**: The standalone Node.js `server.js` and duplicate `tiny_http` `embedded_server.rs` are being replaced by one `tokio` + `axum` + `reqwest` + `rustls` engine.
3. **Thin, Decoupled UI**: The React + TypeScript frontend communicates with the native core exclusively through typed Tauri IPC commands and events (or an authenticated browser gateway route when sharing with a non-installed browser).
4. **HTTPS over TCP as Primary Transport**: Inspired by LocalSend's proven cross-platform reliability, FastDrop 2.0 uses HTTPS (TLS 1.3 via `rustls`) over TCP as the primary transfer protocol, eliminating custom XOR ciphers and raw unencrypted TCP framing.
5. **Local-Only Privacy**: Zero internet checks, zero cloud relays, zero external telemetry, and local SQLite persistence.

---

## 2. High-Level Layered Diagram

```text
+-------------------------------------------------------------------+
|                     React + TypeScript UI                         |
|   Send | Receive | History | Settings | Diagnostics | Themes      |
+-------------------------------------------------------------------+
                                 |
                    Tauri v2 IPC Commands & Events
                                 |
+-------------------------------------------------------------------+
|                    FastDrop Unified Rust Core                     |
|  +---------------+  +---------------+  +-----------------------+  |
|  |   Discovery   |  |   Security    |  |   Transfer Engine     |  |
|  | (UDP Mcast +  |  | (Rustls TLS + |  | (Axum Server +        |  |
|  |  Broadcast)   |  |  SAS / Pin)   |  |  Reqwest Client +     |  |
|  +---------------+  +---------------+  |  State Machine)       |  +
|  +---------------+  +---------------+  +-----------------------+  |
|  |  SQLite Store |  |  Diagnostics  |  |  Sanitized Storage    |  |
|  |  (Metadata)   |  |  (Interfaces) |  |  (.part + SHA-256)    |  |
|  +---------------+  +---------------+  +-----------------------+  |
+-------------------------------------------------------------------+
                                 |
                   Platform Adapters (Windows / Android)
            (File Pickers, SAF/Content URI, Foreground Service)
```

---

## 3. Crate Responsibilities

| Crate / Module | Responsibility | Key Dependencies |
| :--- | :--- | :--- |
| `fastdrop-protocol` | Versioned `/v1/*` JSON schemas, UDP announcement DTOs, transfer state machine enums, error codes | `serde`, `serde_json` |
| `fastdrop-crypto` / `security` | Persistent Ed25519/ECDSA TLS identity, self-signed X.509 cert + SHA-256 fingerprint, SAS verification, session tokens, rate/replay guards | `rustls`, `rcgen`, `sha2`, `rand` |
| `fastdrop-discovery` / `network` | Multi-interface detection (`if-addrs` / `socket2`), UDP multicast (`224.0.0.167:53318`) + subnet broadcast fallback, deduplication, TTL pruning | `socket2`, `tokio` |
| `fastdrop-storage` | Path traversal/reserved-name/symlink validation, `.part` partial files, disk space check, duplicate resolution, streaming SHA-256 | `tokio::fs`, `sha2` |
| `fastdrop-transfer` | Centralized state machine, `axum` HTTPS receiver server, `reqwest` HTTPS sender client, bounded-memory chunk/file streaming, pause/resume/cancel | `axum`, `reqwest`, `tokio`, `bytes` |
| `fastdrop-core` | Unified `FastDropEngine` / `FastDropController`, SQLite persistence (`rusqlite`), event broadcasting, network diagnostics | `rusqlite`, `tracing`, `tokio` |
| `clients/desktop/src-tauri` | Tauri v2 desktop & Android runtime, IPC command surface, native dialogs, platform adapters | `tauri`, `fastdrop-core` |
| `clients/fastdrop-cli` | Headless diagnostic, transfer, discovery, and benchmarking CLI | `fastdrop-core` |

---

## 4. Platform Adapter Boundary

- **Windows**: `rfd` native file/folder pickers, Tauri drag-and-drop paths, `~/Downloads/FastDrop`, Windows Defender Firewall diagnostics/guidance.
- **Android**: Kotlin `MainActivity` / Tauri Android plugin bridge for Storage Access Framework (`OpenDocument` / `OpenDocumentTree` content URIs -> streaming `ParcelFileDescriptor` / `InputStream`), `WifiManager.MulticastLock`, and `ForegroundService` (`dataSync`) for active background transfers.
- **Linux / macOS / iOS**: Prepared behind trait/cfg boundaries; explicitly marked untested until verified on target OS hardware.

---

## 5. SQLite Local Persistence Schema

Stored in app data directory (separate from private identity key material):
- `devices`: Local device metadata (`device_id`, `alias`, `platform`).
- `trusted_devices`: Approved peers (`peer_id`, `alias`, `cert_fingerprint`, `trusted_at`).
- `transfers`: Transfer session records (`transfer_id`, `direction`, `peer_id`, `peer_name`, `status`, `total_bytes`, `transferred_bytes`, `started_at`, `finished_at`, `error_message`).
- `transfer_files`: Per-file records (`transfer_id`, `file_id`, `relative_path`, `size_bytes`, `sha256`, `status`, `saved_path`).
- `resume_checkpoints`: Verified byte/chunk offsets for interrupted transfers (`transfer_id`, `file_id`, `source_fingerprint`, `bytes_verified`, `part_path`, `updated_at`).
- `settings`: Key-value user preferences (`theme`, `download_dir`, `port`, `require_approval`, `chunk_size`).
