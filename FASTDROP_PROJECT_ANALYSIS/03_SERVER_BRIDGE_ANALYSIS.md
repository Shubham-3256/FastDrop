# 03 — SERVER BRIDGE ANALYSIS (`server.js`)

## 1. Overview & Architectural Role

`server.js` is the primary runtime server for the FastDrop web-based experience. It acts as an HTTP REST API server, Server-Sent Events (SSE) signaling hub, static asset file server, and binary streaming storage pipeline.

- **File Path:** `d:\NEW_PROJECT\server.js`
- **Total Lines:** 379 lines of standard JavaScript (ES2020/CommonJS).
- **External Dependencies:** Zero (`package.json` not strictly required; uses core Node.js modules: `http`, `fs`, `path`, `crypto`).

---

## 2. Network Binding, Port & CORS

- **Port:** `8080` (Constant `PORT = 8080`, Line 6).
- **Host Binding:** `0.0.0.0` (Constant `HOST = '0.0.0.0'`, Line 7).
  - Binding to `0.0.0.0` ensures the server listens on all network interfaces: loopback (`127.0.0.1`), physical Ethernet, Wi-Fi LAN (`172.20.10.3`), and mobile hotspot interfaces.
- **CORS Headers:** Set globally on every response (Lines 66-68):
  ```javascript
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Room-PIN');
  ```
- **Preflight Handling:** Lines 70-74 handle `OPTIONS` requests immediately with status `204 No Content`.

---

## 3. In-Memory State Stores

The server uses three in-memory `Map` data structures (Lines 16-19):

1. **`roomSubscribers = new Map()`**:
   - **Key:** `pin` (`string`, alphanumeric room identifier, e.g., `'842917'` or `'discovery'`).
   - **Value:** `Set<http.ServerResponse>`: Set of open HTTP response sockets receiving SSE events.
2. **`fileStore = new Map()`**:
   - **Key:** `fileId` (`string`, 16-character hex string generated via `crypto.randomBytes(8).toString('hex')`).
   - **Value:** Object `{ fileId, fileName, size, filePath, sha256, mimeType }`.
3. **`activeReceivers = new Map()`**:
   - **Key:** `deviceId` (`string`, persistent client ID e.g. `'dev_8x9a2b'`).
   - **Value:** Object `{ deviceId, deviceName, deviceType, pin, lastSeen }`.

---

## 4. Request Parsing & Payload Limits

- **Function `readJsonBody(req)` (Lines 21-37):**
  - Accumulates incoming stream chunks into a string.
  - **Payload Limit Guard:** If accumulated data exceeds `1e6` (1,000,000 bytes / 1 MB), `req.destroy()` is called and rejects with `new Error('Payload too large')` (Line 26).
  - Safely falls back to `{}` if JSON parsing fails.
- **Binary Upload Stream:** Does **not** use `readJsonBody`; instead pipes raw request stream directly to disk write streams via `req.on('data')`.

---

## 5. Lease Timing, Timeouts & Garbage Collection

- **Receiver Lease Duration:** 120,000 milliseconds (120 seconds).
- **Pruning Interval (Lines 46-59):** Runs every 5,000 milliseconds (5 seconds).
  ```javascript
  setInterval(() => {
    const now = Date.now();
    let changed = false;
    for (const [id, dev] of activeReceivers.entries()) {
      if (now - dev.lastSeen > 120000) {
        logWithTime('⏱️ [EXPIRED]', `Receiver "${dev.deviceName}" (PIN: ${dev.pin}) expired...`);
        activeReceivers.delete(id);
        changed = true;
      }
    }
    if (changed) {
      broadcastToRoom('discovery', { type: 'PEERS_UPDATED' });
    }
  }, 5000);
  ```
- **Connection Cleanup:** When an SSE client disconnects, `req.on('close')` (Lines 238-245) removes the socket from the `Set`, and deletes the room key if the Set becomes empty.

---

## 6. Endpoints Breakdown

### 1. Health Check
- `GET /health` (Lines 77-87):
  - Returns `200 OK` JSON: `{ status: 'ok', version: '0.1.0', transfer_engine: 'ready', discovery: 'ready', active_receivers: N }`.

### 2. Device Discovery
- `POST /api/discovery/register` (Lines 90-120):
  - Validates `pin` and `deviceId`. Strips non-numeric characters from PIN.
  - Inserts/updates `activeReceivers.set(deviceId, device)` with `lastSeen: Date.now()`.
  - Broadcasts `{ type: 'PEERS_UPDATED' }` to room `'discovery'`.
  - Returns `200 OK` with `{ success: true, device }`.
- `GET /api/discovery/peers` (Lines 122-134):
  - Prunes devices with `now - dev.lastSeen > 120000`.
  - Returns `200 OK` with `{ peers: [...] }`.
- `POST /api/discovery/unregister` (Lines 136-148):
  - Removes `deviceId` from `activeReceivers`.
  - Broadcasts `{ type: 'PEERS_UPDATED' }` to room `'discovery'`.
  - Returns `200 OK` with `{ success: true }`.

### 3. Pairing Negotiation
- `POST /api/pair/initiate` (Lines 151-201):
  - Looks up receiver in `activeReceivers` matching `pin` and active within 120 seconds.
  - If not found: Returns `404 Not Found` with `{ success: false, error: "PIN mismatch...", activeReceiversCount }`.
  - If found: Broadcasts `{ type: 'PAIR_REQUEST', senderName, pin }` to room `pin`.
  - Returns `200 OK` with `{ success: true, receiverName, pin }`.
- `POST /api/pair/respond` (Lines 203-219):
  - Extracts `pin` and boolean `accepted`.
  - Broadcasts `{ type: 'PAIR_RESPONSE', accepted, pin }` to room `pin`.
  - Returns `200 OK` with `{ success: true, accepted }`.

### 4. Server-Sent Events (SSE) Signaling
- `GET /api/events` (Lines 222-246):
  - Query param: `?pin=<PIN>`. Defaults to `'default'` if omitted.
  - Sets headers: `Content-Type: text/event-stream`, `Cache-Control: no-cache`, `Connection: keep-alive`.
  - Writes initial handshake event: `data: {"type": "CONNECTED", "pin": "<PIN>"}\n\n`.
  - Adds response socket to `roomSubscribers.get(pin)`.

### 5. File Upload & Ingestion
- `POST /api/upload` (Lines 249-303):
  - Query params: `?pin=<PIN>&name=<fileName>`.
  - Sanitizes filename via `path.basename(rawFileName).replace(/[^a-zA-Z0-9._-]/g, '_')`.
  - Generates 16-hex `fileId`.
  - Streams incoming request body into `uploads/<fileId>_<safeFileName>`.
  - Computes running `crypto.createHash('sha256')`.
  - Dispatches `{ type: 'UPLOAD_PROGRESS', fileId, fileName, transferred }` via SSE to room `pin`.
  - On stream finish: records file in `fileStore`, broadcasts `{ type: 'FILE_AVAILABLE', file, downloadUrl }`, returns `200 OK` with `{ success: true, file }`.

### 6. File Download & Retrieval
- `GET /api/download/:fileId` (Lines 305-328):
  - Extracts `fileId` from path. Looks up metadata in `fileStore`.
  - Validates physical file existence on disk via `fs.existsSync(filePath)`.
  - Sets headers: `Content-Type: mimeType`, `Content-Length: size`, `Content-Disposition: attachment; filename="<fileName>"`.
  - Pipes `fs.createReadStream(filePath)` to response.

### 7. Static Asset Serving
- Lines 330-340:
  - Maps URL paths to files in `d:\NEW_PROJECT\web-client`.
  - Defaults to `index.html` for root `/` or unknown routes.
  - Maps MIME types for `.html`, `.css`, `.js`, `.json`, `.png`, `.jpg`, `.svg`, `.mp4`, `.mp3`, `.pdf`, `.zip`.

---

## 7. How the Bridge Daemon Communicates with the Rust Core

- **Current Implementation Status:** **DECOUPLED / UNCONNECTED**.
- `server.js` currently operates as a self-contained JavaScript implementation of discovery, pairing, and file transfer.
- It does **not** call `core/fastdrop-core` through Node-API (N-API), Neon, FFI, Child Process CLI, or WebSockets.
- The Rust core engine currently exists as a parallel, standalone library suite tested via Cargo.
