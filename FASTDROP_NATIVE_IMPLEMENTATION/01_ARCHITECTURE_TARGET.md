# 01 — TARGET ARCHITECTURE SPECIFICATION

**Target:** FastDrop Native Offline Wireless File-Transfer Application  
**Audit Date:** October 2026  
**Auditor:** Primary Engineering Agent (Antigravity)  
**Status:** Architecture Target Defined  

---

## 1. High-Level Architecture Overview

The ultimate goal of FastDrop is a **SHAREit-style, fully native, offline-first peer-to-peer file transfer application**.

### Target Production Topology

```text
               ┌──────────────────────────────────────────┐
               │         FASTDROP NATIVE APPLICATION      │
               │                                          │
               │   ┌──────────────────────────────────┐   │
               │   │      High-Fidelity Native UI     │   │
               │   │   (Tauri Native Shell / Window)  │   │
               │   └─────────────────▲────────────────┘   │
               │                     │ IPC / Rust API     │
               │   ┌─────────────────▼────────────────┐   │
               │   │      Application Controller      │   │
               │   │   (Session, State Machine, Tx)   │   │
               │   └─────────────────▲────────────────┘   │
               │                     │                    │
               │   ┌─────────────────▼────────────────┐   │
               │   │        FastDrop Rust Core        │   │
               │   │  ┌───────────┬───────────────┐   │   │
               │   │  │ Discovery │ Crypto/Pairing│   │   │
               │   │  ├───────────┼───────────────┤   │   │
               │   │  │ Transfer  │ Storage/Resume│   │   │
               │   │  └───────────┴───────────────┘   │   │
               │   └─────────────────▲────────────────┘   │
               │                     │                    │
               │   ┌─────────────────▼────────────────┐   │
               │   │        Transport Manager         │   │
               │   │  ┌───────────┬───────────────┐   │   │
               │   │  │    TCP    │ UDP Discovery │   │   │
               │   │  ├───────────┼───────────────┤   │   │
               │   │  │Wi-Fi Direct(Platform Ext) │   │   │
               │   │  └───────────┴───────────────┘   │   │
               │   └─────────────────▲────────────────┘   │
               └─────────────────────┼────────────────────┘
                                     │
                        Local Wireless Link / LAN
                   (No Internet / No Cloud / No Relay)
                                     │
               ┌─────────────────────▼────────────────────┐
               │             Target Peer Device           │
               └──────────────────────────────────────────┘
```

---

## 2. Core Architectural Pillars

1. **Strict Offline Independence**:
   - Zero reliance on external DNS, WAN routers, Firebase, Supabase, AWS, or cloud relays.
   - Operates across standard local Wi-Fi, device hotspot, or peer-to-peer Wi-Fi links.
2. **Native Runtime (No `server.js` Dependency)**:
   - The production application runs as a native standalone binary on Windows, Android, and macOS/Linux.
   - The transfer engine is 100% Rust, embedded directly in the application process.
   - `server.js` is isolated as a legacy development / browser-fallback tool and is not required for native execution.
3. **True Memory-Bounded Streaming**:
   - Chunks are read directly from disk via buffered `File::open` and written directly to disk.
   - Memory footprint remains strictly bounded (e.g. < 50 MB RAM) whether transferring 100 MB, 10 GB, or 100 GB.
4. **Deterministic End-to-End Cryptography**:
   - Every session derives ephemeral keys and visual SAS PINs.
   - All WireFrames carrying metadata or chunk payload are authenticated and encrypted.
5. **Multi-File & Folder Integrity**:
   - Full support for transmitting nested folder hierarchies, preserving relative paths.
   - Atomic staging (`.fastdrop.tmp`) followed by streaming SHA-256 verification before final commit.

---

## 3. Application State Machine

The native application and UI must be strictly driven by an explicit engine state machine:

```text
       ┌───────────┐
       │   IDLE    │
       └─────┬─────┘
             │ User selects SEND or RECEIVE
             ▼
       ┌───────────┐
       │DISCOVERING├────────────────────────┐
       └─────┬─────┘                        │
             │ Peer selected & beacon matched│
             ▼                              │
       ┌───────────┐                        │
       │  PAIRING  │                        │
       └─────┬─────┘                        │
             │ Ephemeral Key Exchange       │
             ▼                              │
       ┌───────────────┐                    │
       │AUTHENTICATING ├──── Rejected ──────┼──►┌──────────┐
       └─────┬─────────┘                    │   │  FAILED  │
             │ SAS PIN Confirmed by Both    │   └──────────┘
             ▼                              │        ▲
       ┌───────────┐                        │        │
       │NEGOTIATING│                        │        │
       └─────┬─────┘                        │        │
             │ Capability & Manifest Agreed │        │
             ▼                              │        │
       ┌───────────┐                        │        │
       │   READY   │                        │        │
       └─────┬─────┘                        │        │
             │ Start Chunk Stream           │        │
             ▼                              │        │
       ┌─────────────┐                      │        │
┌─────►│TRANSFERRING ├────── Timeout/Reset ─┘        │
│      └─────┬───────┘                               │
│            ├── User Clicked Pause ──►┌────────┐    │
│            │                         │ PAUSED │    │
│            │                         └───┬────┘    │
│            │ User Clicked Resume ────────┘         │
│            │                                       │
│            ▼ All Chunks Received                   │
│      ┌───────────┐                                 │
│      │ VERIFYING ├─────── Hash Mismatch ───────────┘
│      └─────┬─────┘
│            │ SHA-256 Verified ✓
│            ▼
│      ┌───────────┐
│      │ COMPLETED │
│      └───────────┘
│
└────── Reconnect & Resume from Verified Bitmaps
```

---

## 4. Subsystem Target Specifications

### 4.1 Native UI Layer
- **Selected Framework:** **Tauri v2 (Desktop + Mobile Ready)**.
- **Rationale:**
  - Preserves the existing, highly polished dark cyberpunk aesthetic (`web-client/styles.css` and `index.html`) without rewriting thousands of lines of CSS/DOM into a new framework.
  - Direct Rust IPC: The frontend invokes Rust functions (`#[tauri::command]`) and listens to asynchronous Rust events (`window.emit()`).
  - Ultra-lightweight memory footprint (uses OS webview: WebView2 on Windows, WebKit on macOS/iOS, Chrome/WebView on Android). No bloated Chromium binary.
  - Zero network overhead for local UI control (no HTTP REST/SSE latency).

### 4.2 Application Controller (`fastdrop-app`)
- Central coordinating facade in Rust that bridges UI IPC to core crates:
  - Manages engine lifecycle (`start_receiver`, `start_sender`, `cancel_transfer`).
  - Drives background UDP beacon broadcasting and socket listening.
  - Dispatches transfer jobs to `SenderSession` / `ReceiverSession`.
  - Publishes real-time transfer metrics (MB/s, ETA, progress %) via event stream.

### 4.3 Transfer Engine
- **Sender:**
  - Given a manifest of files and relative paths, opens files on demand using buffered seekable streams.
  - Slices files into configurable chunk sizes (default 1 MB, up to 16 MB).
  - Emits chunk frames sequentially or dynamically based on receiver bitmaps.
- **Receiver:**
  - Receives manifest, validates paths against traversal attacks, allocates `ChunkBitmap`.
  - Writes incoming chunks to `<download_dir>/<rel_path>.fastdrop.tmp`.
  - Once all chunks for a file are received, performs streaming SHA-256 hash check.
  - Atomically renames temporary file to finalized destination.

### 4.4 Transport & Discovery
- **UDP Discovery:**
  - Broadcasts beacons to `255.255.255.255:42425` and listens on `0.0.0.0:42425`.
  - Maintains `PeerRegistry` with sliding TTL (30s) and automatic stale peer eviction.
- **TCP Transfer Engine:**
  - Dedicated connection per transfer session.
  - Framed over binary `WireFrame` (`FDP1`).
  - Supports pause/resume via TCP flow control and session-level pause signals.

---

## 5. Migration & Decoupling Strategy for `server.js`

1. **Step 1 (Audit & Stabilization):** Maintain `server.js` untouched so existing browser testing remains functional.
2. **Step 2 (Native Core Completion):** Build and test the full Rust streaming engine, background discovery, and TCP transfer in pure native Rust tests.
3. **Step 3 (Controller & Native Shell):** Build the Tauri desktop shell and connect UI events directly to Rust commands.
4. **Step 4 (Native E2E Validation):** Verify native desktop-to-desktop offline transfers over Wi-Fi without `server.js` running.
5. **Step 5 (Deprecate or Retain as Dev Fallback):** Retain `server.js` strictly as an optional browser-based development utility, with clear documentation that native FastDrop does not use it.
