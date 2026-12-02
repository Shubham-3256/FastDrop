# FastDrop 2.0 — Offline Local Peer-to-Peer File Sharing

**FastDrop 2.0** is an offline-first, cross-platform peer-to-peer local file transfer application inspired by LocalSend, powered by a single unified Rust core engine and a modern React + TypeScript + Tauri v2 interface.

Transfers happen directly across your local Wi-Fi, Ethernet, or Mobile Hotspot — with **zero internet connectivity, zero cloud servers, zero accounts, and zero telemetry**.

---

## Core Architecture

- **Unified Rust Engine (`core/`)**:
  - `fastdrop-core`: Unified `FastDropController` + SQLite (`rusqlite`) persistence (`devices`, `trusted_devices`, `transfers`, `transfer_files`, `resume_checkpoints`, `settings`).
  - `fastdrop-protocol`: Versioned `/v1/*` HTTPS-over-TCP contracts (`53317` TCP / `53318` UDP) and centralized transfer state machine.
  - `fastdrop-transfer`: Axum 0.8 + Tokio + Rustls 0.23 TLS 1.3 transfer server, Reqwest pinned streaming client (`ReaderStream`), `X-Offset` pause/resume, and optional token-protected `BrowserGatewayServer` (`53319` TCP).
  - `fastdrop-crypto`: ECDSA P-256 (`rcgen`) persistent TLS identity, certificate fingerprint pinning, HMAC-SHA256 SAS codes, constant-time bearer session tokens, and rate limiting.
  - `fastdrop-discovery`: Real OS network adapter enumeration (`if-addrs`), `socket2` UDP multicast (`224.0.0.167`) + subnet broadcast fallback, peer TTL deduplication, and diagnostics.
  - `fastdrop-storage`: Traversal & symlink-escape protection, `.fastdrop.part` atomic writes, disk space verification, duplicate policies (`Keep Both`, `Replace`, `Skip`), and streaming SHA-256 checks.
  - `fastdrop-observability`: Structured tracing and bounded in-memory log ring buffer.
- **Clients (`clients/`)**:
  - `clients/desktop`: Tauri v2 host + React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, Lucide icons, Motion, and offline QR pairing/scanning (`qrcode` + `jsqr`).
  - `clients/desktop/src-tauri/gen/android`: Android Tauri target with `WifiManager.MulticastLock`, Android 13+ permissions, SAF `ACTION_OPEN_DOCUMENT` / `ACTION_OPEN_DOCUMENT_TREE` staging bridge, and `FastDropTransferService` foreground sync.
  - `clients/fastdrop-cli`: Headless native CLI (`receive`, `send`, `discover`, `diagnostics`, `benchmark`).

---

## Quick Verification & Build Commands

```powershell
# Run Rust formatting, strict Clippy (-D warnings), and workspace tests
powershell -ExecutionPolicy Bypass -File .\scripts\check.ps1

# Run frontend Vitest unit tests and production Vite build
cd clients\desktop
npm install
npm test
npm run build

# Build Windows release executables (with embedded UI assets via custom-protocol)
cd D:\NEW_PROJECT\clients\desktop
npx tauri build --no-bundle -- --features custom-protocol

cd D:\NEW_PROJECT
cargo build --release -p fastdrop-cli

# Build Android APK (requires JDK 17, Android SDK/NDK, aarch64-linux-android target)
.\build_apk.bat
```

---

## Documentation Index

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Target & runtime architecture overview
- [`docs/PROTOCOL.md`](docs/PROTOCOL.md) — `/v1/*` HTTPS & UDP discovery protocol specification
- [`docs/SECURITY.md`](docs/SECURITY.md) — Threat model, TLS pinning, SAS, and filesystem safety
- [`docs/UI_DESIGN_SYSTEM.md`](docs/UI_DESIGN_SYSTEM.md) — Dark/Light design tokens & responsive layout rules
- [`docs/BUILD_GUIDE.md`](docs/BUILD_GUIDE.md) — Toolchain & reproducible Windows/Android builds
- [`docs/PLATFORM_COMPATIBILITY.md`](docs/PLATFORM_COMPATIBILITY.md) — Honest verification matrix & real-device test checklist
- [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md) & [`docs/PERFORMANCE_REPORT.md`](docs/PERFORMANCE_REPORT.md) — Executed test & loopback benchmark evidence
- [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md) & [`docs/KNOWN_ISSUES.md`](docs/KNOWN_ISSUES.md)
- [`docs/RELEASE_NOTES.md`](docs/RELEASE_NOTES.md) — Release summary & artifact SHA-256 hashes
