# 00 — EXECUTIVE SUMMARY

## 1. Project Overview & Purpose
**FastDrop** is an offline-first, high-throughput wireless local file-transfer application inspired by classic SHAREit, designed to transfer files directly across heterogeneous devices (Windows, macOS, Linux, Android, iOS, and zero-install browsers) without internet connectivity, cloud servers, or external telemetry.

The project currently operates as a hybrid architecture:
1. **Low-Level Native Rust Core Engine (`core/` & `transports/`)**:
   - Implements a binary wire protocol (`FDP1` magic, 18-byte headers), chunk slicing (1 MB), SHA-256 chunk/manifest verification, session state machines, X25519/ChaCha20-Poly1305 AEAD cryptography, Short Authentication String (SAS) 6-digit visual PIN derivation, UDP multicast/broadcast beacon discovery on `239.255.60.60:53530`, and sandboxed path-traversal-resistant storage.
   - Fully compiled with zero compiler or Clippy warnings (`-D warnings`) and passes 33 native Rust tests.
2. **Local Bridge & Web Server Daemon (`server.js`)**:
   - A standalone Node.js HTTP/SSE daemon listening on `0.0.0.0:8080`.
   - Bridges devices across the local Wi-Fi / Hotspot LAN without requiring native apps on mobile devices.
   - Manages an in-memory device discovery lease registry, Server-Sent Events (SSE) room signaling, pair negotiation, streaming binary file uploads (`POST /api/upload`), and streaming file downloads (`GET /api/download/:fileId`).
3. **Web Frontend Client (`web-client/`)**:
   - Static single-page application (`index.html`, `styles.css`, `app.js`).
   - Implements a classic SHAREit-style UI: Home screen (giant `SEND` and `RECEIVE` buttons), multi-category file selector, animated radar device discovery screen, receiver PIN/QR screen, incoming connection confirmation modal, transfer progress view, and download link screen.

---

## 2. Subsystem Summary

| Subsystem | Underlying Technology | Actual Implemented Mechanism |
| :--- | :--- | :--- |
| **Backend Runtime** | Node.js (Bridge) + Rust (Core) | Node.js daemon `server.js` serves HTTP/SSE API and static client; Rust core provides modular crates for native builds. |
| **Frontend Runtime** | Vanilla HTML5, CSS3, ES2020 JS | Zero-framework responsive SPA served directly from `web-client/` directory. |
| **Communication Bridge** | RESTful HTTP + SSE (Server-Sent Events) | Clients communicate with daemon via JSON REST endpoints and persistent `text/event-stream` on `/api/events?pin=...`. |
| **Discovery Mechanism** | **Web Bridge:** Sliding-window in-memory registry via `POST /api/discovery/register` and polling `GET /api/discovery/peers`.<br>**Rust Core:** UDP Multicast/Broadcast beacons on `239.255.60.60:53530`. |
| **Pairing Mechanism** | 6-digit numeric PIN matching + SSE `PAIR_REQUEST` / `PAIR_RESPONSE` modal confirmation. (Rust core derives SAS PIN via HKDF-SHA256 from X25519 shared secret). |
| **Transfer Mechanism** | Binary stream over HTTP POST with on-the-fly streaming SHA-256 digest calculation and SSE `UPLOAD_PROGRESS` / `FILE_AVAILABLE` event broadcasting. |
| **Storage Mechanism** | Node.js writes directly to `./uploads/<fileId>_<sanitizedName>` with atomic read streams on download. Rust storage crate implements `.part` write commit and chunk bitmap resume tracking. |
| **Security Mechanism** | Path traversal sanitization (rejection of `..`, absolute paths, Windows device syntax), origin header loosening for local LAN, 120s receiver lease expiration, in-memory state isolation. |

---

## 3. Current Working vs. Broken / Disconnected Features

### Working Features:
- **Server Bridge Daemon (`server.js`)**:
  - `GET /health`: Returns active server status and receiver count.
  - `POST /api/discovery/register`: Registers nearby receivers with 120-second sliding expiration leases.
  - `GET /api/discovery/peers`: Returns filtered list of active receivers on the subnet.
  - `POST /api/discovery/unregister`: Cleanly unregisters receivers leaving receive mode.
  - `POST /api/pair/initiate`: Routes connection attempt by PIN and notifies receiver room via SSE.
  - `POST /api/pair/respond`: Routes user acceptance/rejection back to sender.
  - `GET /api/events?pin=...`: Live SSE stream delivering events (`CONNECTED`, `PAIR_REQUEST`, `PAIR_RESPONSE`, `UPLOAD_PROGRESS`, `FILE_AVAILABLE`, `PEERS_UPDATED`).
  - `POST /api/upload?pin=...&name=...`: Streams file to disk, computes SHA-256 hash, generates unique `fileId`, broadcasts completion.
  - `GET /api/download/:fileId`: Serves saved file with proper MIME type and `Content-Disposition`.
  - Comprehensive live timestamp logging on console.
- **Rust Core Workspace**:
  - All 14 crates pass linting and unit/integration tests with zero errors.

### Broken / Partial / Disconnected Features:
- **Rust Core ↔ Node Bridge Disconnect**:
  - `server.js` currently implements its own lightweight JavaScript transfer engine and discovery registry in memory. It does **NOT** invoke the compiled Rust binaries via FFI, IPC, or WebAssembly. The Rust core and Node.js bridge are currently **two parallel backend implementations**.
- **Multi-File Batch Transfer in Web Client**:
  - In `app.js` line 467, `startTransferStream()` only grabs `queueFiles[0]`. If multiple files are added to the queue, only the first file is transferred.
- **Transfer Pause / Cancel Controls**:
  - In `app.js` line 571, clicking `btnPauseTransfer` flips a boolean flag `isTransferPaused`, but the underlying `XMLHttpRequest` upload stream continues without throttling or pausing.
- **Camera QR Scanner**:
  - The QR modal contains an HTML viewfinder mockup and a "Simulate QR Code Match" button; it does not yet invoke `navigator.mediaDevices.getUserMedia` for true camera video streaming.
- **Server Persistence**:
  - `server.js` stores `activeReceivers`, `roomSubscribers`, and `fileStore` in JavaScript `Map` objects. Restarting the server wipes the file lookup map (though physical files remain in `./uploads`).

---

## 4. Frontend Integration Status

- **Status:** **PARTIALLY INTEGRATED & FUNCTIONAL FOR SINGLE FILE TRANSFER**.
- The end-to-end flow from Home $\rightarrow$ Select 1 File $\rightarrow$ Discovery $\rightarrow$ Pair $\rightarrow$ Upload $\rightarrow$ Download works over Wi-Fi between desktop and mobile.
- Gaps exist in queue batching, transfer pausing, camera scanning, and direct integration with the Rust core engine.

---

## 5. Major Risks & Critical Mismatches

1. **Dual Backend Reality:**
   - Documentation often discusses the Rust core as the runtime backend, whereas the active browser-accessible application runs on `server.js`. Any frontend plan expecting native Rust IPC will fail unless targeting a Tauri/native wrapper.
2. **Batch Queue Silent Dropping:**
   - Users selecting 5 files will only have the 1st file sent because `startTransferStream` lacks batch serialization or multi-file iteration.
3. **In-Memory File Metadata Expiration:**
   - If the server restarts, previously uploaded files on disk cannot be downloaded because `fileStore.get(fileId)` returns `undefined`.

---

## 6. Recommended Integration Priorities

1. **Batch File Upload Loop**: Update `startTransferStream()` to iterate through all items in `queueFiles`, sequentially or as a multi-part manifest.
2. **True Camera QR Scanner**: Integrate `jsQR` or HTML5 BarcodeDetector API for real camera scanning.
3. **Rust Core FFI / Native Bridge Binding**: If a native Tauri/Electron desktop wrapper is planned, connect the frontend IPC to `fastdrop_core`.
4. **Persistent File Metadata**: Persist `fileStore` to a lightweight JSON manifest on disk so server restarts don't invalidate download links.

---

## 7. Overall Verdict

```text
OVERALL BACKEND STATUS:
WORKING (Node Bridge is 100% active and operational; Rust Core is 100% passing tests but decoupled from server.js)

OVERALL FRONTEND INTEGRATION STATUS:
PARTIALLY WORKING (End-to-end single file transfer is operational; multi-file queue, pause, and camera scanner remain incomplete)

CONFIDENCE:
HIGH (Verified directly from source code execution, live network daemon tests, and unit test suites)
```
