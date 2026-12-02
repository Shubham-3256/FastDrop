# 01 — PROJECT STRUCTURE

## 1. Physical Repository Tree

```text
d:\NEW_PROJECT/
│
├── .editorconfig                          # Editor formatting settings
├── .gitignore                             # Git ignore specifications (target/, uploads/)
├── Cargo.lock                             # Locked Rust dependency tree
├── Cargo.toml                             # Rust root workspace manifest (14 crates)
├── PROGRESS.md                            # High-level sprint progress tracking
├── README.md                              # General project overview
├── rust-toolchain.toml                    # Pin to Rust 1.80+
├── server.js                              # Node.js Local Bridge Daemon & HTTP/SSE Server
│
├── core/                                  # Native Rust Core Engine Crates
│   ├── fastdrop-core/                     # Top-level orchestrator facade
│   ├── fastdrop-protocol/                 # Binary wire codecs, FDP1 magic, frame envelopes
│   ├── fastdrop-crypto/                   # X25519, HKDF-SHA256, SAS PIN, ChaCha20-Poly1305
│   ├── fastdrop-discovery/                # UDP Multicast / Broadcast beacon discovery
│   ├── fastdrop-session/                  # Session pairing finite state machine
│   ├── fastdrop-transfer/                 # Chunk streaming, 1MB chunks, backpressure
│   ├── fastdrop-storage/                  # Sandboxed storage, path traversal defenses, bitmap
│   ├── fastdrop-scheduler/                # Multi-receiver fair round-robin scheduling
│   └── fastdrop-observability/            # High-res throughput metrics & telemetry
│
├── transports/                            # Network Transport Implementations
│   ├── fastdrop-transport-tcp/            # Streaming raw TCP sockets
│   ├── fastdrop-transport-quic/           # Multiplexed QUIC UDP transport
│   ├── fastdrop-transport-http-fallback/  # HTTP fallback engine adapter
│   ├── fastdrop-transport-wifi-direct/    # Android Wi-Fi Direct P2P Group Owner/Client
│   └── fastdrop-transport-wifi-aware/     # Android Wi-Fi Aware (NAN) adapter
│
├── web-client/                            # Browser Client (Served by server.js)
│   ├── index.html                         # SHAREit-inspired UI single-page document
│   ├── styles.css                         # Custom dark-mode glassmorphic styling system
│   └── app.js                             # Client-side state machine, REST calls, SSE listener
│
├── tests/                                 # Integration & E2E Test Suites
│   └── integration/
│       └── e2e_integration_suite.js       # Node.js automated end-to-end integration test
│
├── scripts/                               # Developer Automation Scripts
│   └── check.ps1                          # PowerShell script running cargo check, clippy, test
│
├── uploads/                               # Local Server Staging Storage (Runtime generated)
│   └── ...                                # Transferred files: <fileId>_<sanitizedName>
│
└── docs/                                  # Technical & Architectural Documentation
    ├── BACKEND_ARCHITECTURE.md            # Comprehensive backend working architecture
    ├── ARCHITECTURE.md                    # Initial Phase 1 architectural blueprint
    ├── API_CONTRACT.md                    # REST API specifications
    ├── EVENT_PROTOCOL.md                  # SSE messaging protocol specification
    ├── PROTOCOL.md                        # Wire framing protocol details
    ├── NETWORKING.md                      # Wi-Fi / Hotspot networking topology
    ├── SECURITY_ARCHITECTURE.md           # Threat models and cryptographic design
    ├── KNOWN_ISSUES.md                    # Tracking log of known edge cases
    ├── TEST_RESULTS.md                    # Record of automated test runs
    └── ui/                                # UI design guidelines & design system docs
```

---

## 2. Directory & Component Details

### `server.js` (Root Directory)
- **Purpose:** Standalone Node.js HTTP/SSE bridge daemon.
- **Technology:** Pure Node.js (uses built-in `http`, `fs`, `path`, `crypto`). Zero external npm packages required.
- **Important Functions:**
  - `readJsonBody()`: Safe JSON body parser with 1 MB payload limiter.
  - `logWithTime()`: Console logger with live timestamps.
  - Periodic lease pruner (`setInterval` 5000ms): Purges receivers inactive > 120s.
  - Route handlers: `/health`, `/api/discovery/*`, `/api/pair/*`, `/api/events`, `/api/upload`, `/api/download/:fileId`.
  - `broadcastToRoom()`: Delivers SSE frames to connected room subscribers.
- **Frontend Relevance:** **Direct**. The web client talks exclusively to `server.js` for all operations.

### `web-client/`
- **Purpose:** Cross-platform web user interface accessible on Desktop, iOS Safari, Android Chrome.
- **Technology:** Vanilla HTML5, CSS3 (custom CSS variables, no Tailwind), Vanilla JavaScript.
- **Important Files:**
  - `index.html`: Defines 5 core views (`#view-home`, `#view-file-select`, `#view-discovery`, `#view-receiver`, `#view-transfer`, `#view-complete`) and 4 modals.
  - `styles.css`: High-contrast cyberpunk / SHAREit aesthetic with dark navy tones, vibrant cyan (`#00e5ff`) and purple (`#7c4dff`) accents.
  - `app.js`: Manages view transitions, drag-and-drop file staging, polling `/api/discovery/peers`, SSE subscriptions on `/api/events`, and binary file streaming via `XMLHttpRequest`.
- **Frontend Relevance:** **Direct**. This is the user-facing web application.

### `core/` (Rust Workspace Crates)
- **Purpose:** High-performance, offline-first local transfer engine written in safe Rust (`unsafe_code = "forbid"`).
- **Technology:** Rust 2021 Edition, `serde`, `sha2`.
- **Important Crates:**
  - `core/fastdrop-core`: Top-level facade (`FastDropEngine`, `EngineConfig`).
  - `core/fastdrop-protocol`: Binary frame encoders/decoders with `FDP1` wire magic.
  - `core/fastdrop-crypto`: X25519 ECDH key exchange, HKDF-SHA256, 6-digit visual SAS PIN.
  - `core/fastdrop-storage`: Path traversal fuzz-resistant storage manager (`validate_storage_path`), `.part` atomic commit, `ChunkBitmap`.
  - `core/fastdrop-discovery`: UDP Multicast / Broadcast socket exchange on `239.255.60.60:53530`.
  - `core/fastdrop-session`: Session pairing finite state machine.
  - `core/fastdrop-transfer`: 1 MB chunk slicing, backpressure control, SHA-256 validation.
  - `core/fastdrop-scheduler`: Fair round-robin multi-receiver distribution.
  - `core/fastdrop-observability`: Sub-millisecond throughput and ETA metrics.
- **Frontend Relevance:** **Indirect**. Designed for native desktop / mobile builds; currently decoupled from the web client HTTP bridge.

### `transports/` (Rust Transport Adapter Crates)
- **Purpose:** Network transport abstraction modules implementing socket I/O over specific physical channels.
- **Important Crates:**
  - `fastdrop-transport-tcp`: Raw TCP socket streaming.
  - `fastdrop-transport-quic`: UDP-based QUIC transport.
  - `fastdrop-transport-http-fallback`: Fallback HTTP engine.
  - `fastdrop-transport-wifi-direct`: P2P Group Owner / Client Wi-Fi Direct.
  - `fastdrop-transport-wifi-aware`: NAN (Neighbor Awareness Networking).
- **Frontend Relevance:** **Indirect**. Internal transport drivers for the Rust engine.

### `tests/`
- **Purpose:** End-to-end integration testing.
- **Important Files:**
  - `tests/integration/e2e_integration_suite.js`: Exercises all 6 stages of `server.js` (Health $\rightarrow$ Register $\rightarrow$ Discover $\rightarrow$ Pair $\rightarrow$ Upload $\rightarrow$ Download) with SHA-256 byte verification.
- **Frontend Relevance:** Validates the exact API contracts and payloads used by the frontend.
