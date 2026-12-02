# 11 — FRONTEND CURRENT STATE

## 1. Frontend Technology Stack & Architecture

- **Architecture:** Zero-framework single-page application (SPA).
- **Entry Point:** `d:\NEW_PROJECT\web-client\index.html` (352 lines).
- **Styling:** `d:\NEW_PROJECT\web-client\styles.css` (480 lines of custom CSS3, no Tailwind or Bootstrap).
- **Controller Logic:** `d:\NEW_PROJECT\web-client\app.js` (661 lines of vanilla JavaScript, ES2020).
- **State Management:** In-memory module-scoped closure variables:
  - `currentView`: Active view string (`'home'`, `'select'`, `'discovery'`, `'receiver'`, `'transfer'`, `'complete'`).
  - `queueFiles`: Array of DOM `File` objects staged for upload.
  - `activePin`: 6-digit numeric string for the current pairing session.
  - `eventSource`: Reference to active `EventSource` instance.
  - `myDeviceInfo`: Object `{ id, name, type }` persisted in `localStorage`.
  - `discoveryPollInterval`: Polling timer ID for `/api/discovery/peers`.
  - `receiverHeartbeatInterval`: Heartbeat timer ID for `/api/discovery/register`.

---

## 2. Views & Screens Inventory

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                         WEB CLIENT VIEW PROGRESSION                         │
└─────────────────────────────────────────────────────────────────────────────┘

 [view-home]
   ├── [btn-home-send] ───────────> [view-file-select]
   │                                   ├── Drag & Drop / File Input
   │                                   ├── Category Filters
   │                                   └── [btn-continue-to-discovery]
   │                                          │
   │                                          ▼
   │                                    [view-discovery] (Radar)
   │                                       ├── Discovered Peer Cards
   │                                       ├── [btn-enter-pin-manual]
   │                                       └── [btn-show-qr-scanner]
   │                                              │ (Pairing)
   │                                              ▼
   │                                        [view-transfer]
   │                                           ├── Progress Bar & %
   │                                           ├── MB/s Speed Badges
   │                                           └── Chunk / ETA Metrics
   │                                              │ (Complete)
   │                                              ▼
   │                                        [view-complete]
   │                                           ├── Filename & Size
   │                                           └── Download Link
   │
   └── [btn-home-receive] ────────> [view-receiver]
                                       ├── Generated 6-digit PIN
                                       ├── QR Code Modal Toggle
                                       ├── Status Badge (Online)
                                       └── Modal Confirm on Pair Request
                                              │ (Accepted)
                                              ▼
                                        [view-transfer]
                                              │ (Complete)
                                              ▼
                                        [view-complete]
```

---

## 3. Feature Verification Matrix

| Feature | UI Exists | Logic Exists | Backend Connected | Actually Working | Detailed Status & Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Home Screen (Send/Receive)** | YES | YES | YES | **WORKING** | Big dual SHAREit action cards with pulse indicator. |
| **File Drag & Drop** | YES | YES | N/A | **WORKING** | Supports drag-and-drop, multiple files, category filtering. |
| **Queue Summary** | YES | YES | N/A | **WORKING** | Displays staged file count and formatted total byte size. |
| **Radar Discovery** | YES | YES | YES | **WORKING** | Animated concentric rings; polls `/api/discovery/peers` every 2.5s. |
| **Peer Card Rendering** | YES | YES | YES | **WORKING** | Dynamically lists nearby receivers with device icons and PINs. |
| **Receiver PIN Generation** | YES | YES | YES | **WORKING** | Generates pseudo-random 6-digit PIN; heartbeats every 4s to server. |
| **Live QR Code Display** | YES | YES | N/A | **WORKING** | Client-side procedural SVG QR code generator renders QR matching active PIN. |
| **Manual PIN Input Modal** | YES | YES | YES | **WORKING** | Opens dialog, validates 6-digit PIN, offers auto-fill chip if peer detected. |
| **Camera QR Scanner** | YES | PARTIAL | NO | **INCOMPLETE** | UI dialog has mock scanner line; lacks WebRTC camera API stream. |
| **Pairing Confirmation Modal**| YES | YES | YES | **WORKING** | Pops up on receiver when `PAIR_REQUEST` SSE event arrives. |
| **Pairing Acceptance / Decline**| YES | YES | YES | **WORKING** | Emits `POST /api/pair/respond`; triggers transfer stream on sender. |
| **Single File Upload Stream** | YES | YES | YES | **WORKING** | Streams binary payload via XHR; computes speed and updates progress bar. |
| **Batch Multi-File Upload** | YES | PARTIAL | NO | **BROKEN** | UI allows selecting multiple files, but transfer only sends `queueFiles[0]`. |
| **Transfer Progress Display** | YES | YES | YES | **WORKING** | Live percentage, bar fill, MB/s, Mbps, virtual chunks, and ETA. |
| **File Download on Complete** | YES | YES | YES | **WORKING** | Receiver downloads file via `/api/download/:fileId`. |
| **Transfer Pause Button** | YES | PARTIAL | NO | **BROKEN** | Toggles button text ("Resume"), but network stream is not paused. |
| **Dark / Light Theme Setting**| YES | PARTIAL | NO | **MOCK ONLY** | Dropdown exists in settings modal; no theme-switching CSS logic. |

---

## 4. Mobile & Browser Compatibility Assessment

- **Mobile Viewport Optimization:**
  - `meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"` correctly configured in `index.html`.
  - CSS uses flexible rem units and mobile-responsive media queries (`@media (max-width: 640px)`).
- **iOS Safari Gotchas Handled:**
  - `getPersistentDeviceInfo()` detects `iPhone (Safari)` from User Agent.
  - Server lease increased to 120s to tolerate mobile Safari background throttling.
- **Identified Mobile Issues:**
  - Mobile Safari auto-lock can still pause active XHR upload if the user does not touch the screen on transfers taking several minutes. (Screen Wake Lock API `navigator.wakeLock` is not yet implemented).
