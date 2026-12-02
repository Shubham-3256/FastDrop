# 16 — FRONTEND INTEGRATION REQUIREMENTS

> **Rule:** Derived strictly from the actual implemented API contract in `server.js`.

---

## 1. Core Integration Requirements

### Req 1: Host Health & Connectivity Check
- **Backend Dependency:** `server.js` lines 77-87
- **Endpoint:** `GET /health`
- **Required Frontend Behavior:**
  - On app launch, query `/health` to verify daemon responsiveness.
  - If successful, display green status dot: `"Local Wi-Fi Network Ready • Discovery Active"`.
- **Failure Behavior:**
  - If unreachable (network drop, incorrect host IP): Show amber/red alert: `"Cannot reach FastDrop server. Ensure both devices are connected to the same Wi-Fi."`

---

### Req 2: Receiver Registration & Keep-Alive Lease
- **Backend Dependency:** `server.js` lines 90-120
- **Endpoint:** `POST /api/discovery/register`
- **Payload:** `{ deviceId: string, deviceName: string, deviceType: string, pin: string }`
- **Required Frontend Behavior:**
  - When entering RECEIVE mode, generate 6-digit numeric PIN (`activePin`).
  - Send initial registration immediately.
  - Set a repeating interval (every 3000ms–4000ms) to re-post registration to refresh `lastSeen`.
- **Failure Behavior:**
  - If registration fails, display error badge on screen: `"Registration warning: Server unreachable."`

---

### Req 3: Real-Time SSE Stream Subscription
- **Backend Dependency:** `server.js` lines 222-246
- **Endpoint:** `GET /api/events?pin=<PIN>`
- **Required Frontend Behavior:**
  - Before initiating pairing or when entering RECEIVE mode, open `new EventSource('/api/events?pin=' + activePin)`.
  - Listen for events: `PAIR_REQUEST`, `PAIR_RESPONSE`, `UPLOAD_PROGRESS`, `FILE_AVAILABLE`, `PEERS_UPDATED`.
- **Failure Behavior:**
  - On `eventSource.onerror`, allow browser native auto-reconnect or close and re-instantiate if PIN changes.

---

### Req 4: Incoming Pairing Request Handling (Receiver Side)
- **Backend Dependency:** `server.js` line 188
- **Event:** `data: {"type": "PAIR_REQUEST", "senderName": string, "pin": string}`
- **Required Frontend Behavior:**
  - Intercept event in `eventSource.onmessage`.
  - Pop up `#modal-pairing-confirm` displaying sender name and confirmation PIN.
  - Present explicit "Accept" and "Decline" buttons.
- **Failure Behavior:**
  - If user ignores the modal for >60s, sender may time out or cancel.

---

### Req 5: Pairing Response Dispatch (Receiver Side)
- **Backend Dependency:** `server.js` lines 203-219
- **Endpoint:** `POST /api/pair/respond`
- **Payload:** `{ pin: string, accepted: boolean }`
- **Required Frontend Behavior:**
  - When user taps "Accept": emit `{ pin: activePin, accepted: true }`. Switch view to `#view-transfer`.
  - When user taps "Decline": emit `{ pin: activePin, accepted: false }`. Hide modal.
- **Failure Behavior:**
  - Log error if fetch fails; keep receiver active in receive mode.

---

### Req 6: Peer Discovery Polling (Sender Side)
- **Backend Dependency:** `server.js` lines 122-134
- **Endpoint:** `GET /api/discovery/peers`
- **Required Frontend Behavior:**
  - While on `#view-discovery`, poll `/api/discovery/peers` every 2500ms.
  - Also trigger immediate poll when SSE `PEERS_UPDATED` event arrives.
  - Filter out local `deviceId`.
  - Render nearby device cards with name, platform icon, and formatted PIN (`XXX-XXX`).
- **Failure Behavior:**
  - If peer array is empty, display scanning radar with text: `"Make sure FastDrop is open on the receiver device and you tapped RECEIVE."`

---

### Req 7: Pairing Initiation (Sender Side)
- **Backend Dependency:** `server.js` lines 151-201
- **Endpoint:** `POST /api/pair/initiate`
- **Payload:** `{ pin: string, senderName: string }`
- **Required Frontend Behavior:**
  - When sender clicks "Connect" on a card or enters manual PIN:
  - First subscribe to SSE: `GET /api/events?pin=<pin>`.
  - Post pairing request.
  - If 200 OK: Switch to `#view-transfer` ("Waiting for receiver to accept...").
- **Failure Behavior:**
  - If 404 (PIN mismatch / expired): Display server's error message directly to user. Keep input modal open for retry.

---

### Req 8: Binary Stream File Upload
- **Backend Dependency:** `server.js` lines 249-303
- **Endpoint:** `POST /api/upload?pin=<PIN>&name=<fileName>`
- **Request Format:** Binary payload body (octet-stream).
- **Required Frontend Behavior:**
  - Use `XMLHttpRequest` to stream file data.
  - Track `xhr.upload.onprogress` to update progress bar, percentage, MB/s rate, and ETA.
  - For multi-file batches: sequentially iterate through each file in `queueFiles`.
- **Failure Behavior:**
  - On `xhr.onerror` or non-200 status: Display transfer failure dialog with "Retry" button.

---

### Req 9: Terminal Transfer Notification & Download
- **Backend Dependency:** `server.js` lines 292, 305-328
- **Event:** `data: {"type": "FILE_AVAILABLE", "file": fileInfo, "downloadUrl": string}`
- **Endpoint:** `GET /api/download/:fileId`
- **Required Frontend Behavior:**
  - Sender: `xhr.onload` receives 200 OK $\rightarrow$ transitions to `#view-complete`.
  - Receiver: Receives `FILE_AVAILABLE` SSE $\rightarrow$ transitions to `#view-complete`.
  - Configure download button with `href = downloadUrl` and `download = fileName`.
- **Failure Behavior:**
  - If download returns 404: Notify user that the file has expired.

---

### Req 10: Clean Unregistration on Cancellation
- **Backend Dependency:** `server.js` lines 136-148
- **Endpoint:** `POST /api/discovery/unregister`
- **Payload:** `{ deviceId: string }`
- **Required Frontend Behavior:**
  - When receiver clicks "Cancel" or leaves receiver view, emit unregister request and clear heartbeat timer.
