# 06 — DISCOVERY SUBSYSTEM ANALYSIS

## 1. Architectural Distinction

FastDrop implements two entirely separate discovery architectures:
1. **Web Frontend Discovery:** An HTTP REST polling and sliding-lease registry implemented in `server.js` and `web-client/app.js`.
2. **Native Rust Discovery:** A peer-to-peer UDP Multicast / Broadcast socket beacon implementation in `core/fastdrop-discovery`.

---

## 2. Web Frontend Discovery (Active Implementation)

### A. Receiver Registration Lifecycle
When a user on any device (phone, laptop) taps **RECEIVE**:
1. **View Transition:** `app.js` runs `initReceiverScreen()` (Line 368) and switches to `#view-receiver`.
2. **PIN Generation:** Client generates a pseudo-random 6-digit numeric PIN:
   ```javascript
   activePin = Math.floor(100000 + Math.random() * 900000).toString();
   ```
3. **Display Formatting:** Formats PIN for visual readability (`XX XX XX`) into `#receiver-pin-code`.
4. **Initial Registration:** Emits `POST /api/discovery/register`:
   ```json
   {
     "deviceId": "dev_q8z1ka",
     "deviceName": "iPhone (Safari)",
     "deviceType": "iOS Mobile",
     "pin": "842917"
   }
   ```
5. **Periodic Heartbeat:** Sets `receiverHeartbeatInterval = setInterval(sendReceiverHeartbeat, 4000)` (Lines 382-411).
   - Every 4 seconds, re-posts to `/api/discovery/register` to refresh `lastSeen`.
6. **Room Subscription:** Subscribes to SSE stream on `/api/events?pin=<activePin>`.

### B. Sender Discovery Lifecycle
When a user selects files and taps **Continue to Discovery**:
1. **View Transition:** `app.js` runs `showView('discovery')` (Line 198) and renders the animated radar screen.
2. **Periodic Polling:** Sets `discoveryPollInterval = setInterval(refreshDiscoveredPeers, 2500)` (Line 202).
   - Polls `GET /api/discovery/peers` every 2.5 seconds.
3. **Self-Filtering:** Client filters out its own `deviceId` (Line 210):
   ```javascript
   const peers = (data.peers || []).filter(p => p.deviceId !== myDeviceInfo.id);
   ```
4. **Rendering:** Injects device cards into `#device-list`. Each card shows:
   - Device icon (`📱` for iOS/Android, `💻` for Desktop)
   - Device name (e.g., `"iPhone (Safari)"`)
   - Device type and formatted PIN (`"iOS Mobile • PIN: 842-917"`)
   - Blue "Connect" button wired to `initiatePairingWithPin(cleanPin, dev.deviceName)`.

### C. Peer Data Model (Server Bridge)
```typescript
interface ActiveReceiver {
  deviceId: string;    // e.g. "dev_3a7b9c" (persisted in localStorage)
  deviceName: string;  // e.g. "iPhone (Safari)", "Windows PC"
  deviceType: string;  // e.g. "iOS Mobile", "Windows Desktop"
  pin: string;         // 6-digit numeric string e.g. "842917"
  lastSeen: number;    // Unix timestamp (ms) of most recent heartbeat
}
```

### D. Lease, Expiration & Unregister
- **Server Lease Window:** 120 seconds (`now - dev.lastSeen > 120000`).
  - Mobile browsers frequently throttle background timers or suspend JavaScript execution when the screen dims; 120s allows sufficient tolerance.
- **Background Pruner:** Runs every 5 seconds on the server. Deletes expired entries and dispatches `PEERS_UPDATED` to SSE subscribers.
- **Clean Exit:** When the user taps "Cancel" or navigates away from `#view-receiver`, `unregisterReceiver()` posts `{ deviceId }` to `POST /api/discovery/unregister` (Lines 413-421) and clears the heartbeat interval.

---

## 3. Native Rust Discovery (`core/fastdrop-discovery`)

### A. Transport & Protocol
- **Multicast Group:** `239.255.60.60` on port `53530`.
- **Broadcast Fallback:** `255.255.255.255:53530`.
- **Socket Mode:** Dual-socket architecture — one socket for periodic outbound broadcasting, one socket for continuous non-blocking inbound reception.

### B. Beacon Frame Format
Defined in `core/fastdrop-discovery/src/lib.rs` (Lines 44-78):
```rust
pub struct DiscoveryBeacon {
    pub magic: [u8; 4],         // *b"FDP1"
    pub version: u8,            // 1
    pub device_id: String,      // Max 64 bytes
    pub display_name: String,   // Max 64 bytes
    pub device_type: DeviceType,// 1=Android, 2=iOS, 3=Desktop, 4=WebClient
    pub listening_port: u16,    // TCP/QUIC listening port
    pub capabilities: u32,      // Bitflags (WiFi Direct, QUIC, etc.)
}
```

### C. Native Registry (`PeerRegistry`)
- Thread-safe peer cache tracking `PeerInfo` records.
- Implements `active_peers(ttl: Duration) -> Vec<PeerInfo>` which filters by `last_seen.elapsed() < ttl`.

---

## 4. Gap & Architecture Disconnect

```text
┌──────────────────────────────────────────────────────────────┐
│                    DISCOVERY DISCONNECT                      │
└──────────────────────────────────────────────────────────────┘

 [Web Client] ─── HTTP / REST ───> [server.js Registry] (In-Memory Map)
                                           ▲
                                           │ NO CONNECTION
                                           ▼
                                   [Rust PeerRegistry]
                                           ▲
                                           │ UDP Beacons
                                           ▼
                                   [239.255.60.60:53530]
```

- **Actual State:** The Web Client and `server.js` do **not** receive UDP beacons from `fastdrop-discovery`.
- **Reason:** Standard web browsers running inside Safari or Chrome sandbox cannot open raw UDP multicast sockets.
- **Implication:** The Web Client relies strictly on the HTTP REST discovery registry provided by `server.js`.
