# 20 — FINAL AGENT CONTEXT & INTEGRATION HANDOFF

> **TO THE RECEIVING AI AGENT:**  
> Read this document first. This is the definitive, code-verified operational brief for FastDrop. It reflects the **actual working source code**, not assumptions or outdated design proposals.

---

## 1. What FastDrop Is
FastDrop is an offline-first wireless local file-sharing system inspired by classic SHAREit. It allows two devices on the same local Wi-Fi or personal hotspot (e.g., PC $\leftrightarrow$ iPhone, PC $\leftrightarrow$ Android) to discover each other, verify connection with a 6-digit PIN, and stream files at physical Wi-Fi speeds without internet access.

---

## 2. The Architectural Reality: Two Backends
The codebase contains two backends:
1. **The Native Rust Core (`core/`, `transports/`):** A 14-crate workspace implementing zero-copy wire frames (`FDP1`), X25519/ChaCha20-Poly1305 encryption, UDP multicast discovery on `239.255.60.60:53530`, and sandboxed storage. It compiles and passes 33 unit tests, but is **currently not linked** to the web application.
2. **The Active Runtime Bridge (`server.js`):** A zero-dependency Node.js HTTP/SSE daemon listening on `0.0.0.0:8080`. **This is the actual backend the web frontend connects to.** All REST endpoints, SSE streams, discovery leases, and upload/download pipelines live in `server.js`.

---

## 3. How the Backend Actually Works

### A. Endpoints That Really Exist in `server.js`
- `GET /health` $\rightarrow$ Checks daemon status.
- `POST /api/discovery/register` $\rightarrow$ Registers a receiver with `{ deviceId, deviceName, deviceType, pin }`. 120s sliding lease.
- `GET /api/discovery/peers` $\rightarrow$ Lists all receivers active within 120s.
- `POST /api/discovery/unregister` $\rightarrow$ Unregisters `{ deviceId }` when canceling.
- `POST /api/pair/initiate` $\rightarrow$ Sender asks to pair with `{ pin, senderName }`. Broadcasts `PAIR_REQUEST`.
- `POST /api/pair/respond` $\rightarrow$ Receiver accepts/declines with `{ pin, accepted }`. Broadcasts `PAIR_RESPONSE`.
- `GET /api/events?pin=<PIN>` $\rightarrow$ Real-time Server-Sent Events (SSE) stream.
- `POST /api/upload?pin=<PIN>&name=<fileName>` $\rightarrow$ Binary file stream. Writes to `./uploads/<fileId>_<sanitizedName>`, computes SHA-256 on the fly, emits `UPLOAD_PROGRESS` and `FILE_AVAILABLE`.
- `GET /api/download/:fileId` $\rightarrow$ Streams file back to receiver with `Content-Disposition: attachment`.

### B. SSE Events That Really Exist
1. `CONNECTED` $\rightarrow$ Initial ping on connection.
2. `PEERS_UPDATED` $\rightarrow$ Tells sender discovery list changed.
3. `PAIR_REQUEST` $\rightarrow$ Sent to receiver with `{ senderName, pin }`.
4. `PAIR_RESPONSE` $\rightarrow$ Sent to sender with `{ accepted, pin }`.
5. `UPLOAD_PROGRESS` $\rightarrow$ Sent to room with `{ fileId, fileName, transferred }`.
6. `FILE_AVAILABLE` $\rightarrow$ Sent to room with `{ file, downloadUrl }`.

---

## 4. How the Frontend Currently Works

- Built in `web-client/` as vanilla HTML (`index.html`), CSS (`styles.css`), and JS (`app.js`).
- **Home View (`#view-home`):** Dual giant buttons: `SEND` (`#btn-home-send`) and `RECEIVE` (`#btn-home-receive`).
- **Receiver Flow:**
  - Taps `RECEIVE` $\rightarrow$ Generates random 6-digit `activePin` (e.g. `842917`).
  - Calls `POST /api/discovery/register` and heartbeats every 4s.
  - Opens SSE: `/api/events?pin=842917`.
  - When `PAIR_REQUEST` arrives: shows modal `#modal-pairing-confirm`.
  - Taps "Accept" $\rightarrow$ emits `POST /api/pair/respond { accepted: true }`.
  - When `FILE_AVAILABLE` arrives $\rightarrow$ shows `#view-complete` with "Save File" link.
- **Sender Flow:**
  - Taps `SEND` $\rightarrow$ stages files in `#view-file-select`.
  - Taps "Continue to Discovery" $\rightarrow$ opens `#view-discovery` (animated radar).
  - Polls `GET /api/discovery/peers` every 2.5s.
  - Taps "Connect" on peer card or enters PIN manually in `#modal-enter-pin`.
  - Subscribes to SSE on that PIN.
  - Emits `POST /api/pair/initiate`.
  - When `PAIR_RESPONSE` arrives with `accepted: true` $\rightarrow$ calls `startTransferStream()`.
  - Streams file to `POST /api/upload` via `XMLHttpRequest` with progress tracking.

---

## 5. What is Working vs. Broken

### Working:
- Single-file transfer from start to finish between any two devices (Desktop $\leftrightarrow$ Mobile).
- Radar peer discovery and manual PIN rendezvous.
- Modal handshake confirmation.
- Real-time progress bars, speed metrics (MB/s & Mbps), virtual chunk counts, and ETA.
- Direct download and saving of transferred files.

### Broken / Incomplete:
- **Multi-File Queue:** In `app.js` line 437, `startTransferStream()` only grabs `queueFiles[0]`. Files 1 through N are ignored.
- **Pause Transfer Button:** Toggles UI state, but does not pause the network upload.
- **Camera QR Scanner:** Modal button simulates match via API instead of accessing the camera.
- **In-Memory Metadata:** Server restarts erase `fileStore`, invalidating old download links.

---

## 6. What the Frontend Agent Must NOT Do
1. **DO NOT invent WebSocket protocols.** The backend uses HTTP and Server-Sent Events (`/api/events`), not WebSockets.
2. **DO NOT invent complex authentication tokens.** Pairing authentication is driven purely by the 6-digit numeric PIN room.
3. **DO NOT rewrite the backend.** `server.js` is fully working, stable, and tested.
4. **DO NOT attempt to call Rust functions directly in the browser.** Browsers cannot run native Rust binaries without a native wrapper (Tauri) or Wasm compilation. Target `server.js`.

---

## 7. What the Frontend Agent MUST Do
1. **Fix Multi-File Batch Transfers:** Update `startTransferStream()` in `app.js` to iterate over all files in `queueFiles` sequentially.
2. **Implement Real Camera Scanning:** Use `navigator.mediaDevices.getUserMedia` with a lightweight barcode detector in `#modal-qr-scanner`.
3. **Preserve UI Aesthetics:** Maintain the high-contrast dark-mode cyberpunk / SHAREit aesthetic in `styles.css`.
4. **Implement Screen Wake Lock:** Add `navigator.wakeLock` during active transfers to prevent mobile Safari auto-locking mid-transfer.

---

```text
================================================================================
                         FRONTEND INTEGRATION HANDOFF
================================================================================

Backend is:
  Node.js daemon (server.js) running on 0.0.0.0:8080.
  Zero npm dependencies. Fully operational and healthy.

Frontend is:
  Vanilla HTML5/CSS3/JS in web-client/ directory.
  Zero build steps (no Vite/Webpack required; served directly by server.js).

The most important backend endpoints are:
  - GET  /health
  - POST /api/discovery/register
  - GET  /api/discovery/peers
  - POST /api/discovery/unregister
  - POST /api/pair/initiate
  - POST /api/pair/respond
  - POST /api/upload?pin=<PIN>&name=<FileName>
  - GET  /api/download/:fileId

The most important SSE events are:
  - CONNECTED        (Handshake confirmation)
  - PEERS_UPDATED    (Receiver list changed)
  - PAIR_REQUEST     (Incoming pair request on receiver)
  - PAIR_RESPONSE    (Receiver approval/decline sent to sender)
  - UPLOAD_PROGRESS  (Chunk byte progress)
  - FILE_AVAILABLE   (Transfer completed; download URL ready)

The correct SEND flow is:
  Home -> Select Files -> Discovery Radar -> Select Peer / Enter PIN ->
  Wait for Accept -> XHR POST /api/upload -> Track onprogress -> Complete Screen

The correct RECEIVE flow is:
  Home -> Receive Screen -> Display PIN & QR -> Heartbeat register ->
  Receive PAIR_REQUEST modal -> Accept -> Stream Progress -> Complete -> Download

The current frontend problems are:
  1. app.js line 437 only uploads queueFiles[0], dropping remaining staged files.
  2. Pause button has no network effect.
  3. QR scanner uses simulated button instead of camera feed.
  4. Mobile Safari auto-lock can pause background transfers.

The most critical integration mismatches are:
  - MIS-01: Multi-file queue dropped to single file (HIGH)
  - MIS-02: No-op pause button (MEDIUM)
  - MIS-04: Server restart wipes in-memory fileStore (MEDIUM)

The frontend agent must NOT:
  - Rewrite server.js into WebSockets or GraphQL.
  - Break the existing 200 OK / 404 JSON response schemas.
  - Introduce heavy npm build steps into the web-client.
  - Assume the Rust core is callable from standard browser JavaScript.

The frontend agent MUST:
  - Iterate through queueFiles sequentially in startTransferStream().
  - Keep the 120s receiver lease and 4s heartbeat intact.
  - Preserve the 6-digit numeric PIN format and cleanPin stripping.
  - Use XMLHttpRequest for upload progress tracking.

Recommended implementation order:
  1. Batch transfer loop for multiple files in app.js.
  2. Camera QR scanner integration using standard browser APIs.
  3. Screen Wake Lock implementation for mobile reliability.
  4. LocalStorage / disk persistence for downloaded file history.
================================================================================
```
