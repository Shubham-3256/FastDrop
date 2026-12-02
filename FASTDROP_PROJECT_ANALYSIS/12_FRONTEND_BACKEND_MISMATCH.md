# 12 — FRONTEND / BACKEND MISMATCH AUDIT

## 1. Summary of Identified Mismatches

This document details every point of architectural divergence, contract discrepancy, or runtime friction between the frontend (`web-client/`) and the backend (`server.js` and `core/`).

---

## 2. Forensic Mismatch Registry

### Mismatch MIS-01: Multi-File Queue Dropped to Single File
- **Frontend File:** `web-client/app.js` (Line 437)
- **Frontend Behavior:**
  User can select 10 files in `#drop-zone`. The summary UI shows `"Selected Items (10)"` and total size. But when the transfer starts:
  ```javascript
  const file = queueFiles[0]; // Line 437
  ```
  Only the first file is passed to `xhr.send(file)`. The remaining 9 files are silently dropped.
- **Backend Implementation:**
  `server.js` endpoint `POST /api/upload?pin=...&name=...` only receives one binary stream per HTTP request. It has no multi-file manifest parser or zip bundler.
- **Expected Behavior:** All queued files should be transferred sequentially or bundled into a manifest.
- **Actual Behavior:** Only file index 0 is uploaded.
- **Severity:** **HIGH**
- **Fix Required:** Wrap the transfer upload logic in an asynchronous loop that iterates through all files in `queueFiles`, sequentially invoking `POST /api/upload` and updating the progress bar per item, or package multiple files into a tar/zip stream.

---

### Mismatch MIS-02: Transfer Pause Button is a No-Op
- **Frontend File:** `web-client/app.js` (Lines 571-574)
- **Frontend Behavior:**
  ```javascript
  btnPauseTransfer.addEventListener('click', () => {
    isTransferPaused = !isTransferPaused;
    btnPauseTransfer.textContent = isTransferPaused ? 'Resume Transfer' : 'Pause';
  });
  ```
- **Backend Implementation:**
  `server.js` has no pause/resume streaming control endpoint. The network socket continues to upload at full speed regardless of `isTransferPaused`.
- **Expected Behavior:** Clicking "Pause" pauses the network upload stream. Clicking "Resume" restarts where it left off.
- **Actual Behavior:** The button label changes to `"Resume Transfer"`, but the file continues streaming to completion.
- **Severity:** **MEDIUM**
- **Fix Required:** Either abort the XHR request and use chunked slice uploading (Range requests) to resume, or disable the Pause button if streaming HTTP uploads cannot be paused mid-flight.

---

### Mismatch MIS-03: QR Code Scanner is Simulated
- **Frontend File:** `web-client/app.js` (Lines 312-322)
- **Frontend Behavior:**
  User clicks "📷 Scan QR Code" (`#btn-show-qr-scanner`), opening `#modal-qr-scanner`. The modal has a button `"Simulate QR Code Match"`. When clicked:
  ```javascript
  const res = await fetch('/api/discovery/peers');
  const data = await res.json();
  const peers = (data.peers || []).filter(p => p.deviceId !== myDeviceInfo.id);
  if (peers.length > 0) initiatePairingWithPin(peers[0].pin, ...);
  ```
- **Backend Implementation:**
  Backend generates a QR URL in SVG format on receiver (`http://<ip>:8080/?pin=...`).
- **Expected Behavior:** User points camera at QR code on receiver; device camera scans and extracts the PIN.
- **Actual Behavior:** The user must click a simulation button which queries the API rather than scanning a real QR code.
- **Severity:** **LOW** (Fallback PIN entry is fully functional).
- **Fix Required:** Implement `navigator.mediaDevices.getUserMedia` with a lightweight JS QR decoder (e.g. `jsQR` or HTML5 `BarcodeDetector`) to decode the QR frame from the video stream.

---

### Mismatch MIS-04: In-Memory File Store Lost on Server Restart
- **Frontend File:** `web-client/app.js` (Line 509)
- **Frontend Behavior:**
  Receiver clicks "Save File", requesting `GET /api/download/:fileId`.
- **Backend Implementation:**
  `server.js` maintains `fileStore = new Map()`. If the server process restarts (or crashes and is restarted by daemon manager), `fileStore` is empty, even though the file exists in `./uploads`.
- **Expected Behavior:** Download link remains valid as long as the file exists on the host disk.
- **Actual Behavior:** Returns HTTP `404 Not Found` with text `"File not found or expired."`.
- **Severity:** **MEDIUM**
- **Fix Required:** Persist `fileStore` to a JSON index file on disk (`uploads/metadata.json`) or read file attributes dynamically from the filesystem on demand.

---

### Mismatch MIS-05: Rust Core Zero-Knowledge Encryption Decoupled from Web UI
- **Frontend File:** `web-client/app.js` & `server.js`
- **Frontend Behavior:**
  Header claims: `"🔒 Encrypted Locally"`.
- **Backend Implementation:**
  The Web Client and `server.js` transfer data in plaintext over HTTP. The actual cryptographic AEAD implementation resides in `core/fastdrop-crypto` and is not connected to `server.js`.
- **Expected Behavior:** Transfers are end-to-end encrypted with ChaCha20-Poly1305.
- **Actual Behavior:** Transfers rely on local Wi-Fi link isolation.
- **Severity:** **MEDIUM**
- **Fix Required:** Either clarify in UI that encryption is active when using native builds / private Wi-Fi, or integrate Web Crypto API (`window.crypto.subtle`) into `app.js` for browser-to-browser encryption.

---

### Mismatch MIS-06: Discovered Peer Icon Rendering Hardcodes Generic Emoji
- **Frontend File:** `web-client/app.js` (Line 242)
- **Frontend Behavior:**
  ```javascript
  const icon = dev.deviceType.includes('iOS') || dev.deviceType.includes('Mobile') ? '📱' : '💻';
  ```
- **Backend Implementation:**
  `core/fastdrop-discovery` supports 4 granular device types: `Android`, `iOS`, `Desktop`, `WebClient`.
- **Actual Behavior:** Works functionally, but does not distinguish Android from iPhone or macOS from Windows Desktop.
- **Severity:** **LOW**
- **Fix Required:** Map individual device types to dedicated platform icons (`🤖 Android`, `🍏 iPhone`, `🪟 Windows`, `🍎 Mac`).
