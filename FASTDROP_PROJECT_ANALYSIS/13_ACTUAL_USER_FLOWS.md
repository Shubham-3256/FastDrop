# 13 — ACTUAL USER FLOWS

## 1. Primary Flow A: RECEIVE Files (Target Device)

```text
Step 1: Open FastDrop in Browser
        URL: http://<HostIP>:8080/
        [WORKING] Screen loads with dark mode UI, glowing backdrop, and "SEND" / "RECEIVE" cards.

Step 2: Tap "RECEIVE" Card
        [WORKING] app.js transitions from #view-home to #view-receiver.
        [WORKING] Client generates 6-digit PIN e.g. "49 21 85".
        [WORKING] Client renders SVG QR code for http://<HostIP>:8080/?pin=492185.

Step 3: Registration & SSE Subscription
        [WORKING] POST /api/discovery/register { deviceId, deviceName, deviceType, pin }.
        [WORKING] Server adds device to activeReceivers (Map) with 120-second lease.
        [WORKING] GET /api/events?pin=492185 opens persistent SSE stream.
        [WORKING] Status badge displays: "Ready & Listening for Sender".

Step 4: Heartbeat Loop
        [WORKING] Every 4 seconds, app.js emits POST /api/discovery/register to maintain lease.

Step 5: Incoming Pair Notification
        [WORKING] Sender selects device or enters PIN.
        [WORKING] Server emits SSE event: PAIR_REQUEST { senderName, pin }.
        [WORKING] Receiver displays modal: #modal-pairing-confirm with sender's name and verification PIN.

Step 6: User Approval
        [WORKING] Receiver taps "Accept".
        [WORKING] Client emits: POST /api/pair/respond { pin, accepted: true }.
        [WORKING] Receiver transitions to #view-transfer ("Incoming Wireless Transfer...").

Step 7: Streaming Ingestion & Progress
        [WORKING] Server receives binary payload from sender.
        [WORKING] Server streams SSE event: UPLOAD_PROGRESS { fileId, fileName, transferred }.
        [WORKING] Receiver UI indicates incoming transfer is in progress.

Step 8: Transfer Completion & Save
        [WORKING] Server finishes writing file and emits SSE event: FILE_AVAILABLE { file, downloadUrl }.
        [WORKING] Receiver transitions to #view-complete.
        [WORKING] Receiver clicks "Save File" -> GET /api/download/:fileId triggers native OS download.
```

---

## 2. Primary Flow B: SEND Files (Source Device)

```text
Step 1: Open FastDrop in Browser
        URL: http://<HostIP>:8080/
        [WORKING] Loads home screen.

Step 2: Tap "SEND" Card
        [WORKING] Transitions to #view-file-select.

Step 3: File Selection & Queueing
        [WORKING] User drags file into drop zone or clicks "browse files".
        [WORKING] Staged file appears in #file-list with icon, name, and formatted size.
        [WORKING] #total-size-display and #file-count update.
        [PARTIAL] Selecting multiple files adds them to queue, but only the 1st file will be sent.

Step 4: Continue to Discovery
        [WORKING] User taps "Continue to Discovery →".
        [WORKING] Transitions to #view-discovery (animated radar).
        [WORKING] Polling interval starts (every 2500ms): GET /api/discovery/peers.

Step 5: Device Selection (Radar / Manual PIN)
        Option A (Radar Tap):
        [WORKING] Receiver appears in list e.g. "iPhone (Safari) • PIN: 492-185".
        [WORKING] User taps "Connect".
        Option B (Manual PIN):
        [WORKING] User taps "🔢 Enter Pairing PIN".
        [WORKING] User enters 6 digits shown on receiver and taps "Connect with PIN".

Step 6: Pairing Initiation & Waiting
        [WORKING] Sender subscribes to SSE: GET /api/events?pin=492185.
        [WORKING] Sender emits: POST /api/pair/initiate { pin: "492185", senderName: "..." }.
        [WORKING] Sender transitions to #view-transfer ("Waiting for <receiver> to accept...").

Step 7: Handshake Approval Received
        [WORKING] Receiver approves on their screen.
        [WORKING] Server dispatches SSE event: PAIR_RESPONSE { accepted: true }.
        [WORKING] Sender triggers startTransferStream().

Step 8: Upload Streaming & Live Telemetry
        [WORKING] XHR POST /api/upload?pin=492185&name=photo.jpg streams binary payload.
        [WORKING] xhr.upload.onprogress updates:
                  - Large percentage display (0% -> 100%)
                  - Progress bar fill animation
                  - Speed badges: "⚡ 18.5 MB/s" and "148.0 Mbps"
                  - Transferred metrics: "45.2 MB / 45.2 MB"
                  - Virtual chunks count
                  - ETA countdown

Step 9: Upload Completion
        [WORKING] XHR onload receives 200 OK with file metadata.
        [WORKING] Sender transitions to #view-complete with green checkmark.
        [WORKING] User can click "Send More Files" to reset queue and return home.
```

---

## 3. Flow Status Summary

| Flow | Status | Blocking Limitations |
| :--- | :---: | :--- |
| **Full Single-File Transfer** | **100% WORKING** | None. Single files transfer end-to-end between all browsers. |
| **Batch Multi-File Transfer** | **PARTIAL** | Only the first file in `queueFiles` is transferred. |
| **Decline / Reject Pairing** | **100% WORKING** | Correctly notifies sender and resets view. |
| **PIN Typo / Mismatch** | **100% WORKING** | Shows red error message explaining active waiting PINs. |
| **Receiver Cancellation** | **100% WORKING** | Emits unregister and clears interval cleanly. |
