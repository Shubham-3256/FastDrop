# FASTDROP Architecture

## Architecture Status

> 📘 **Comprehensive Working Specification:** For the complete, implemented backend architecture including Rust crates, binary wire frame protocols, REST/SSE APIs, cryptographic SAS derivation, and data pipelines, see [BACKEND_ARCHITECTURE.md](file:///d:/NEW_PROJECT/docs/BACKEND_ARCHITECTURE.md).

This document outlines the high-level system layers, components, and responsibilities.

## Initial Architecture Decision

Build FASTDROP around a Rust core that owns the transfer protocol, security state, chunking, integrity, resume, scheduling, and transport abstraction.

Native clients should stay thin:

- Android: Kotlin UI and platform networking adapter.
- Windows/Linux/macOS: Tauri or native Rust UI with Rust core.
- iOS/macOS native path: Swift UI and Apple networking adapter where needed.
- Browser fallback: local web client served by a native host.

## System Layers

```text
Clients
  |
  +-- Android UI
  +-- Desktop UI
  +-- iOS/macOS UI
  +-- Browser fallback UI
          |
          v
Application Controller
          |
          v
Session Manager
  |       |       |
  v       v       v
Discovery Security Transfer Engine
  |       |       |
  v       v       v
Transport Crypto  Storage
          |
          v
Observability and Diagnostics
```

## Core Components

### Application Controller

Coordinates user actions with the core:

- Start send flow.
- Start receive flow.
- Select files or folders.
- Approve or reject receivers.
- Pause, resume, or cancel transfers.
- Surface status to UI.

### Discovery Manager

Finds nearby devices through available discovery providers:

- mDNS.
- Manual IP.
- QR bootstrap.
- Android Wi-Fi Direct discovery.
- Android Wi-Fi Aware discovery.
- Apple Multipeer Connectivity discovery.
- Platform hotspot-assisted discovery.

Discovery output is not trusted. It only produces candidate peers.

### Session Manager

Owns transfer session state:

- Session creation.
- Pairing.
- Authentication.
- Capability negotiation.
- Receiver enrollment.
- Transfer lifecycle.
- Expiration.
- Reconnection.

### Security Manager

Owns:

- Ephemeral key exchange.
- Session key derivation.
- Verification code generation.
- Encrypted channel setup.
- Replay protection.
- Secure failure handling.

### Transfer Engine

Owns:

- Manifest generation.
- Chunk planning.
- Chunk queueing.
- Stream management.
- Sender-side reads.
- Receiver-side writes.
- Retry policy.
- Resume reconciliation.

### Scheduler

Allocates work across:

- Chunks.
- Streams.
- Receivers.
- Network transports.

The scheduler must favor measured throughput and fairness over static assumptions.

### Integrity Engine

Owns:

- Per-chunk hashing.
- Whole-file hashing.
- Manifest validation.
- Final verification.
- Corruption reporting.

### Storage Engine

Owns:

- Streaming file reads.
- Temporary receiver files.
- Atomic finalization where possible.
- Disk-space checks.
- Path sanitization.
- Resume-state persistence.

### Transport Layer

Provides a common interface over:

- TCP.
- QUIC, later.
- Platform Wi-Fi Direct.
- Platform peer networking.
- Local web fallback.

All transports must carry authenticated encrypted FASTDROP sessions unless the transport itself is only discovery/bootstrap.

### Observability

Collects local diagnostics:

- Transfer ID.
- Protocol version.
- Transport type.
- Connection status.
- Throughput.
- Chunk retry count.
- Receiver status.
- CPU/RAM/storage metrics where available.
- Error codes.

Observability must not log keys, secrets, file contents, or sensitive personal data.

## Initial Rust Workspace Shape

Target scaffold:

```text
core/
  fastdrop-core/
  fastdrop-protocol/
  fastdrop-crypto/
  fastdrop-transfer/
  fastdrop-storage/
  fastdrop-discovery/
  fastdrop-session/
  fastdrop-scheduler/
  fastdrop-observability/

transports/
  fastdrop-transport-tcp/
  fastdrop-transport-quic/
  fastdrop-transport-http-fallback/
  fastdrop-transport-wifi-direct/
  fastdrop-transport-wifi-aware/

clients/
  android/
  desktop/
  ios/

web-client/
tests/
benchmarks/
docs/
scripts/
```

The exact crate split can be simplified during scaffold creation if it makes early testing easier.

## Dependency Principles

- Use audited, maintained libraries.
- Avoid implementing cryptographic primitives manually.
- Keep protocol types explicit and versioned.
- Prefer deterministic serialization for signed/authenticated protocol metadata.
- Avoid dependencies that require Internet access at runtime.
- Keep platform-specific APIs behind adapters.

## First Implementation Milestone

The first buildable milestone should be:

- Rust workspace.
- Protocol message types.
- Manifest and chunk types.
- File-path sanitization.
- Local loopback TCP transfer.
- Authenticated session handshake.
- Encrypted chunk transfer.
- Per-chunk integrity check.
- Unit tests and loopback integration test.

No direct wireless feature should block this milestone.

