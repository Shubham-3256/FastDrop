# 02 — BACKEND ARCHITECTURE

## 1. Process & Runtime Architecture

The FastDrop repository contains two distinct process/runtime environments:

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                           RUNTIME PROCESS CONTEXT                           │
└─────────────────────────────────────────────────────────────────────────────┘

 [Browser Client]                     [Server Bridge Daemon]
 (Mobile / Desktop)                  (Node.js Runtime on Host)
        │                                        │
        │ HTTP REST                              │ In-Memory State
        ├───────────────────────────────────────>│ - activeReceivers (Map)
        │ GET /api/events (SSE)                  │ - roomSubscribers (Map)
        ├───────────────────────────────────────>│ - fileStore (Map)
        │ Binary Stream (POST /api/upload)       │
        ├───────────────────────────────────────>│ Physical Disk Storage
        │ Download Stream (GET /api/download)    │ - d:\NEW_PROJECT\uploads\
        │<───────────────────────────────────────┤
                                                 │
                                                 ▼
                                     [Rust Core Crates (Compiled)]
                                     - fastdrop_protocol (FDP1 binary framing)
                                     - fastdrop_crypto (X25519, AEAD, SAS PIN)
                                     - fastdrop_discovery (UDP 239.255.60.60)
                                     - fastdrop_storage (.part atomic commit)
                                     - fastdrop_session / fastdrop_transfer
                                     (Independent native engine; tested via
                                      scripts/check.ps1, currently unlinked to Node)
```

1. **Active Runtime Process (Bridge Daemon):**
   - Single Node.js process executing `node server.js` bound to `0.0.0.0:8080`.
   - Event-driven, non-blocking single-threaded event loop.
   - Manages HTTP REST requests, persistent SSE client responses, and file stream piping.
2. **Native Rust Core Engine (Workspace Library):**
   - 14 modular Rust crates compiled into native unit/integration test binaries via Cargo.
   - Designed as the high-throughput engine for native desktop/mobile wrappers (e.g. Tauri or Android JNI), currently operating as an independent, fully tested library suite.

---

## 2. Component & Module Architecture

### A. The Server Bridge (`server.js`)

```text
server.js
  ├── Core Server Setup & Middleware (Lines 1-80)
  │     ├── Directory initialization (UPLOADS_DIR)
  │     ├── CORS Headers (Access-Control-Allow-Origin: *)
  │     ├── Request body collector (readJsonBody - max 1 MB)
  │     └── Sliding-window Receiver Lease Pruner (120s TTL, runs every 5s)
  │
  ├── Health Endpoint (Lines 76-87)
  │     └── GET /health
  │
  ├── Device Discovery Subsystem (Lines 89-148)
  │     ├── POST /api/discovery/register
  │     ├── GET /api/discovery/peers
  │     └── POST /api/discovery/unregister
  │
  ├── Pairing Subsystem (Lines 150-220)
  │     ├── POST /api/pair/initiate
  │     └── POST /api/pair/respond
  │
  ├── SSE Signaling Subsystem (Lines 221-247)
  │     ├── GET /api/events?pin=...
  │     └── broadcastToRoom(pin, data)
  │
  ├── File Transfer Subsystem (Lines 248-329)
  │     ├── POST /api/upload?pin=...&name=...
  │     └── GET /api/download/:fileId
  │
  └── Static File Server (Lines 330-340)
        └── Serves web-client/ with MIME mapping
```

### B. The Rust Core (`core/`)

```text
fastdrop-core (Facade)
  ├── fastdrop-protocol: Wire magic "FDP1", 18-byte headers, TransferManifest, FileMetadata
  ├── fastdrop-crypto: DeviceIdentity, Ephemeral X25519, HKDF-SHA256, 6-digit SAS PIN
  ├── fastdrop-discovery: PeerRegistry, UDP Multicast 239.255.60.60:53530
  ├── fastdrop-session: SessionController, 5-stage handshake state machine
  ├── fastdrop-transfer: SenderSession, ReceiverSession, 1MB chunk slicing
  ├── fastdrop-storage: SanitizedRelativePath, StorageWriter, .part commit, ChunkBitmap
  ├── fastdrop-scheduler: MultiReceiverScheduler, fair round-robin distribution
  └── fastdrop-observability: Real-time throughput (MB/s & Mbps) & ETA calculator
```

---

## 3. Data & Request Flows

### 1. Device Discovery Flow
```text
Receiver Device                                Server Daemon                                  Sender Device
      │                                              │                                              │
      │ 1. Open RECEIVE view                         │                                              │
      │    Generates 6-digit PIN                     │                                              │
      │ 2. POST /api/discovery/register             │                                              │
      │    { deviceId, deviceName, type, pin }       │                                              │
      │ ───────────────────────────────────────────> │                                              │
      │                                              │ Stores in activeReceivers (Map)              │
      │                                              │ Broadcasts PEERS_UPDATED via SSE             │
      │                                              │                                              │
      │                                              │                                3. Open SEND view
      │                                              │                                   Select files -> Radar
      │                                              │ <───────────────────────────── 4. GET /api/discovery/peers
      │                                              │                                   (Polls every 2500ms)
      │                                              │ ─────────────────────────────> 5. Returns active peers
      │                                              │                                   Renders device card
```

### 2. Pairing Negotiation Flow
```text
Sender Device                                  Server Daemon                                  Receiver Device
      │                                              │                                              │
      │ 1. Clicks "Connect" or Manual PIN           │                                              │
      │    Subscribes SSE: GET /api/events?pin=PIN   │                                              │
      │ 2. POST /api/pair/initiate                   │                                              │
      │    { pin, senderName }                       │                                              │
      │ ───────────────────────────────────────────> │                                              │
      │                                              │ Validates pin in activeReceivers             │
      │                                              │ Broadcasts PAIR_REQUEST to room(pin)         │
      │                                              │ ───────────────────────────────────────────> │
      │                                              │                                3. Modal displays:
      │                                              │                                   "Allow <sender>?"
      │                                              │                                4. Clicks "Accept"
      │                                              │ <───────────────────────────── 5. POST /api/pair/respond
      │                                              │                                   { pin, accepted: true }
      │                                              │ Broadcasts PAIR_RESPONSE to room(pin)        │
      │ <─────────────────────────────────────────── │                                              │
      │ 6. Receives PAIR_RESPONSE (accepted: true)   │                                              │
      │    Transitions to Transfer View              │                                              │
```

### 3. Transfer & Streaming I/O Flow
```text
Sender Device                                  Server Daemon                                  Receiver Device
      │                                              │                                              │
      │ 1. XHR POST /api/upload                      │                                              │
      │    ?pin=PIN&name=photo.jpg                   │                                              │
      │    Binary Payload Stream                     │                                              │
      │ ───────────────────────────────────────────> │                                              │
      │                                              │ 2. Generates random 16-hex fileId            │
      │                                              │    Creates WriteStream: uploads/<fileId>_... │
      │                                              │    Pipes incoming chunks                     │
      │                                              │    Updates crypto.createHash('sha256')       │
      │                                              │ 3. On chunk: broadcasts UPLOAD_PROGRESS      │
      │                                              │ ───────────────────────────────────────────> │
      │                                              │                                4. Progress bar moves
      │                                              │ 5. Stream ends:                              │
      │                                              │    Finalizes SHA-256 digest                  │
      │                                              │    Records file in fileStore (Map)           │
      │                                              │    Broadcasts FILE_AVAILABLE via SSE         │
      │                                              │ ───────────────────────────────────────────> │
      │ 6. 200 OK { success: true, file }            │                                7. Complete View:
      │    Sender displays Success View              │                                   Shows "Download" link
      │                                              │ <───────────────────────────── 8. GET /api/download/:fileId
      │                                              │ ─────────────────────────────>    Streams file to disk
```

---

## 4. Error Handling & Edge Case Architecture

1. **Receiver Inactivity / Timeout:**
   - Handled by a 5-second recurring timer on `server.js` lines 46-59.
   - Any receiver with `now - dev.lastSeen > 120000` (120 seconds) is deleted.
   - Broadcasts `PEERS_UPDATED` to all connected discovery subscribers.
2. **PIN Mismatch / Unregistered PIN:**
   - When sender initiates pairing with a PIN not found in `activeReceivers`, server returns HTTP `404 Not Found` with JSON:
     `{ success: false, error: "PIN mismatch: PIN [X] does not match any waiting receiver. Active receivers: ...", activeReceiversCount: N }`.
   - Sender UI displays the exact failure explanation in the manual PIN modal or alert dialog.
3. **SSE Connection Termination:**
   - When an SSE socket closes, `req.on('close')` (lines 238-245) removes the response object from `roomSubscribers.get(pin)`. If no subscribers remain for that PIN, the room entry is deleted to prevent memory leaks.
4. **File Not Found on Download:**
   - If `fileId` is not in `fileStore` or the underlying file on disk was removed, `GET /api/download/:fileId` returns HTTP `404` with `"File not found or expired."`.
