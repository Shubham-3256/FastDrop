# 15 — KNOWN ISSUES & ANOMALY LOG

## 1. Confirmed Bugs

### BUG-01: Multi-File Selection Drops All Files After Index 0
- **Classification:** **CONFIRMED BUG**
- **Location:** `web-client/app.js` (Line 437)
- **Description:** When a user selects multiple files, the file summary lists all files and computes the total bytes. However, `startTransferStream()` directly reads `const file = queueFiles[0]` and submits a single `POST /api/upload` request. The remaining files in `queueFiles` are never uploaded.
- **Impact:** Only the first file in any selection batch reaches the receiver.

### BUG-02: Transfer Pause Button Does Not Pause Network Socket
- **Classification:** **CONFIRMED BUG**
- **Location:** `web-client/app.js` (Lines 571-574)
- **Description:** Clicking `#btn-pause-transfer` flips `isTransferPaused` and changes the label to `"Resume Transfer"`, but does not invoke `xhr.abort()` or throttle streaming chunks.
- **Impact:** User believes transfer is paused, but upload continues in the background until completion.

### BUG-03: In-Memory File Metadata Cleared on Server Restart
- **Classification:** **CONFIRMED BUG**
- **Location:** `server.js` (Lines 17, 305-328)
- **Description:** `fileStore` is stored solely in a JavaScript `Map`. If the server process restarts, any previously uploaded files stored in `uploads/` cannot be downloaded because `fileStore.get(fileId)` returns `undefined`, triggering HTTP 404.
- **Impact:** Stored files cannot be downloaded after daemon restart.

---

## 2. Possible Issues & Environmental Edge Cases

### ISSUE-04: Mobile Safari Background Timer & Auto-Lock Throttling
- **Classification:** **POSSIBLE ISSUE**
- **Location:** `web-client/app.js` (Lines 382, 443)
- **Description:** On iOS Safari, if the phone auto-locks or the user switches tabs during a large multi-gigabyte transfer, Safari pauses active JavaScript execution and background network streams.
- **Mitigation Needed:** Implement Screen Wake Lock API (`navigator.wakeLock.request('screen')`) during active file transfers.

### ISSUE-05: Missing Event Replay Buffer on SSE Disconnect
- **Classification:** **POSSIBLE ISSUE**
- **Location:** `server.js` (Lines 222-246, 342-354)
- **Description:** `broadcastToRoom()` writes directly to currently connected sockets. If a receiver's Wi-Fi briefly blips right as the sender emits `PAIR_REQUEST`, the receiver's socket misses the event because there is no server-side replay buffer or `Last-Event-ID` tracking.
- **Mitigation Needed:** Buffer the last unacknowledged pairing request in `server.js` for 10 seconds.

### ISSUE-06: Local Firewall Blocking Inbound Port 8080 on Untrusted Networks
- **Classification:** **POSSIBLE ISSUE**
- **Location:** Host OS Firewall (Windows Defender)
- **Description:** If the host PC connects to a Wi-Fi network categorized by Windows as a "Public Network", Windows Firewall may drop inbound TCP connections on port 8080 from other devices.
- **Mitigation Needed:** User must ensure Wi-Fi network profile is set to "Private" or add an explicit firewall rule allowing port 8080.

---

## 3. Documentation Inconsistencies

### DOC-07: Dual Backend Disconnect (Rust vs. Node Bridge)
- **Classification:** **CONFIRMED INCONSISTENCY**
- **Description:** Root documentation (`README.md`, `ARCHITECTURE.md`) implies FastDrop runs directly on the compiled Rust core. In practice, the functional, browser-accessible application runs on `server.js`. The Rust core is an autonomous, standalone library suite currently decoupled from `server.js`.

### DOC-08: Cryptographic AEAD Security Claims in Web UI
- **Classification:** **CONFIRMED INCONSISTENCY**
- **Description:** The web header states `"🔒 Encrypted Locally"`. In reality, the web client communicates with `server.js` using unencrypted HTTP over the local Wi-Fi subnet. Full ChaCha20-Poly1305 encryption is implemented in the Rust core, but not in the web client.
