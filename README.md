# FastDrop.

**Fast. Local. Lightweight.**

A lightweight cross-platform local network file-transfer application built with **Rust**, **Tauri**, **React**, and **TypeScript**.

**Version:** `3.0.1` · **Platforms:** Windows (x64) · Android (ARM64) · CLI

---

## Key Features

- **Local Network Transfers**: Direct peer-to-peer file and folder transfers over Wi-Fi or LAN without internet access.
- **Device Discovery**: Automatic mDNS/UDP discovery with manual IP connection and QR pairing support.
- **Protocol Support**: Automatic protocol selection with HTTPS/TCP, parallel TCP streams, and QUIC.
- **Individual File Queue**: Independent per-file progress, status (`Waiting`, `Sending`, `Completed`, `Paused`, `Interrupted`, `Cancelled`), and exact byte accounting.
- **Integrity & Recovery**: SHA-256 file verification, chunk bitmaps, and pause/resume support.
- **Browser Sharing**: Optional local HTTP web portal with session-token access for devices without FastDrop installed.
- **Lightweight UI**: Retro-futuristic dark and light themes with `prefers-reduced-motion` support.

---

## System Architecture

```mermaid
flowchart LR
  UI["React + TypeScript UI"] --> Bridge["Tauri Bridge"]
  Bridge --> Core["Rust Core (fastdrop-core)"]
  Core --> Discovery["Device Discovery (mDNS / UDP)"]
  Core --> Transfer["Transfer Engine (fastdrop-transfer)"]
  Core --> Storage["SQLite & Storage (fastdrop-storage)"]
  Core --> Portal["Local Browser Portal (Axum HTTP)"]
  Transfer --> TCP["HTTPS / TCP & Parallel TCP"]
  Transfer --> QUIC["QUIC (quinn)"]
  TCP --> Peer["Remote FastDrop Device"]
  QUIC --> Peer
  Portal --> Browser["Browser Client"]
```

---

## Security & Privacy

- **Native Transfers**: Use TLS-pinned HTTPS/TCP or QUIC with device fingerprint verification and SHA-256 integrity checks.
- **Local Browser Portal**: Uses plain HTTP on the local network protected by a single-session access token. Use only on trusted local networks.
- **Filesystem Safety**: Path-traversal protection, explicit allowlists for shared files, and safe duplicate-filename handling.

---

## Build from Source

### Prerequisites
- **Rust** (stable toolchain) + **MSVC Build Tools** (Desktop development with C++ on Windows)
- **Node.js** (18+) & `npm`
- **Android**: Android SDK, NDK, and JDK 17 (for APK builds)

### Commands
```powershell
# Run Rust workspace tests
cargo test --offline

# Run frontend tests & build
cd clients/desktop
npm test
npm run build

# Build Windows desktop release (.exe, .msi, -setup.exe)
npm run tauri build

# Build CLI release
cargo build --release -p fastdrop-cli --offline
```

---

## Project Structure

```text
FastDrop/
├── core/                 # Rust core, transfer engine, crypto, discovery, storage, session
├── transports/           # TCP, QUIC, HTTP fallback, Wi-Fi Direct/Aware transports
├── clients/
│   ├── desktop/          # React + TypeScript UI, Tauri backend, and Android project
│   └── fastdrop-cli/     # Command-line client
├── docs/                 # Architecture, protocols, troubleshooting, and website (docs/site/)
├── tests/                # Shared integration tests
├── Cargo.toml            # Rust workspace manifest
└── SHA256SUMS.txt        # Release binary SHA-256 checksums
```

---

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Build Guide](docs/BUILD_GUIDE.md)
- [Protocol Details](docs/PROTOCOL.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)
- [Security Policy](SECURITY.md)
