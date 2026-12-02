# 17 — FILE-BY-FILE IMPLEMENTATION INVENTORY

| File Path | Component Purpose | Important Functions / Symbols | Interacts With | Frontend Relevance | Status |
| :--- | :--- | :--- | :--- | :---: | :---: |
| `server.js` | Node.js Local Bridge Daemon & HTTP/SSE Server | `readJsonBody()`, `logWithTime()`, `broadcastToRoom()`, lease pruner | `web-client/*`, local disk (`uploads/`) | **Direct** (Sole API server) | **Working** |
| `web-client/index.html` | Client Single Page Application HTML markup | 6 View panels (`#view-home`, etc.), 4 Modals | `styles.css`, `app.js` | **Direct** (DOM structure) | **Working** |
| `web-client/styles.css` | Cyberpunk / SHAREit design system styling | Glassmorphic cards, radar keyframes, tokens | `index.html` | **Direct** (Visual styling) | **Working** |
| `web-client/app.js` | Client state machine, REST callers, SSE handler | `initReceiverScreen()`, `initiatePairingWithPin()`, `startTransferStream()`, `subscribeToRoomEvents()` | `server.js`, DOM | **Direct** (Application controller) | **Working** |
| `tests/integration/e2e_integration_suite.js` | End-to-end automated test runner for bridge | `runEndToEndIntegrationSuite()`, `httpGet()`, `httpPost()` | `server.js` | **Direct** (Validates API contract) | **Working** |
| `scripts/check.ps1` | Developer verification script for Rust core | `cargo check`, `cargo clippy`, `cargo test` | Entire Rust workspace | **Indirect** (Core health check) | **Working** |
| `core/fastdrop-core/src/lib.rs` | Top-level engine facade orchestrator | `FastDropEngine`, `EngineConfig`, `create_session_controller()` | All other Rust crates | **Indirect** (Native engine facade) | **Working** |
| `core/fastdrop-protocol/src/lib.rs` | Binary wire codecs, FDP1 framing, Manifests | `WIRE_MAGIC`, `MessageKind`, `TransferManifest`, `FileMetadata` | `fastdrop-core`, `fastdrop-transfer` | **Indirect** (Native framing) | **Working** |
| `core/fastdrop-crypto/src/lib.rs` | Cryptographic primitives & SAS PIN derivation | `DeviceIdentity`, `SessionKeys::derive()`, `sas_code` | `fastdrop-core`, `fastdrop-session` | **Indirect** (Native cryptography) | **Working** |
| `core/fastdrop-discovery/src/lib.rs` | UDP Multicast / Broadcast discovery socket | `DiscoveryBeacon`, `PeerRegistry`, `active_peers()` | `fastdrop-core` | **Indirect** (Native UDP discovery) | **Working** |
| `core/fastdrop-session/src/lib.rs` | 5-stage handshake pairing finite state machine | `SessionController`, `SessionState`, `confirm_sas_match()` | `fastdrop-core`, `fastdrop-crypto` | **Indirect** (Native session state) | **Working** |
| `core/fastdrop-transfer/src/lib.rs` | Chunk slicing, backpressure, SHA-256 validation | `SenderSession`, `ReceiverSession`, 1MB chunk streamer | `fastdrop-core`, `fastdrop-storage` | **Indirect** (Native transfer engine) | **Working** |
| `core/fastdrop-storage/src/lib.rs` | Sandboxed storage, path traversal defenses | `sanitize_relative_path()`, `StorageWriter`, `ChunkBitmap` | `fastdrop-core`, `fastdrop-transfer` | **Indirect** (Native storage engine) | **Working** |
| `core/fastdrop-scheduler/src/lib.rs` | Fair round-robin multi-receiver scheduler | `MultiReceiverScheduler`, `ReceiverProgress` | `fastdrop-core` | **Indirect** (Multi-receiver distribution) | **Working** |
| `core/fastdrop-observability/src/lib.rs` | High-res MB/s throughput telemetry calculator | `calculate_throughput_mbps()`, `MetricsCollector` | `fastdrop-core`, `fastdrop-transfer` | **Indirect** (Native metrics) | **Working** |
| `transports/fastdrop-transport-tcp/src/lib.rs` | Streaming raw TCP socket transport adapter | `TcpTransport`, `StreamCapabilities` | `fastdrop-core` | **Indirect** (Native TCP socket driver) | **Working** |
| `transports/fastdrop-transport-quic/src/lib.rs` | UDP QUIC multiplexed transport adapter | `QuicTransport`, `StreamCapabilities` | `fastdrop-core` | **Indirect** (Native QUIC driver) | **Working** |
| `transports/fastdrop-transport-http-fallback/src/lib.rs` | Fallback HTTP adapter for native engine | `HttpFallbackTransport` | `fastdrop-core` | **Indirect** (Native HTTP driver) | **Working** |
| `transports/fastdrop-transport-wifi-direct/src/lib.rs` | P2P Wi-Fi Direct interface adapter | `WifiDirectTransport` | `fastdrop-core` | **Indirect** (Android P2P Direct) | **Working** |
| `transports/fastdrop-transport-wifi-aware/src/lib.rs` | Neighbor Awareness Networking (NAN) adapter | `WifiAwareTransport` | `fastdrop-core` | **Indirect** (Android NAN driver) | **Working** |
| `Cargo.toml` | Root Cargo workspace configuration | Workspace members, lints (`unsafe_code = "forbid"`) | All Rust crates | **Indirect** (Build configuration) | **Working** |
| `rust-toolchain.toml` | Pinned toolchain definition | Pinned to Rust 1.80+ | Cargo | **Indirect** (Toolchain config) | **Working** |
| `docs/BACKEND_ARCHITECTURE.md` | Complete backend working architecture document | System architecture, crate specs, API contracts | Developer documentation | Reference | **Working** |
