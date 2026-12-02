# 08 — FILE TRANSFER FLOW ANALYSIS

## 1. End-to-End Transfer Sequence (Actual Web Implementation)

```text
SENDER UI (app.js)                           BRIDGE DAEMON (server.js)                    RECEIVER UI (app.js)
       │                                                 │                                          │
       │ 1. startTransferStream()                        │                                          │
       │    File: queueFiles[0]                          │                                          │
       │    XHR POST /api/upload?pin=...&name=...        │                                          │
       │ ──────────────────────────────────────────────> │                                          │
       │                                                 │ 2. Generates fileId (crypto.randomBytes) │
       │                                                 │    Opens writeStream (uploads/<fileId>_) │
       │                                                 │    Initializes SHA-256 hasher            │
       │ 3. Binary chunks stream                         │                                          │
       │    xhr.upload.onprogress updates:               │                                          │
       │    - Transfer % & Bar Fill                      │                                          │
       │    - MB/s & Mbps speed                          │ 4. Chunks arrive:                        │
       │    - Chunks count                               │    writeStream.write(chunk)              │
       │    - ETA countdown                              │    hasher.update(chunk)                  │
       │                                                 │    broadcastToRoom(pin, {                │
       │                                                 │      type: 'UPLOAD_PROGRESS',            │
       │                                                 │      transferred: totalBytes             │
       │                                                 │    })                                    │
       │                                                 │ ───────────────────────────────────────> │ 5. Updates status
       │                                                 │                                          │    Shows "Incoming..."
       │ 6. Upload finishes:                             │                                          │
       │    req.on('end')                                │                                          │
       │                                                 │ 7. writeStream.end()                     │
       │                                                 │    Finalizes SHA-256 hash                │
       │                                                 │    Records file in fileStore             │
       │                                                 │    broadcastToRoom(pin, {                │
       │                                                 │      type: 'FILE_AVAILABLE',             │
       │                                                 │      file: fileInfo,                     │
       │                                                 │      downloadUrl: "http://.../download"  │
       │                                                 │    })                                    │
       │ <────────────────────────────────────────────── ┼ ───────────────────────────────────────> │ 8. Receives
       │ 9. XHR onload receives 200 OK                   │                                          │    FILE_AVAILABLE
       │    Transitions to #view-complete                │                                          │    Transitions to
       │    Shows filename & size                        │                                          │    #view-complete
       │                                                 │ <─────────────────────────────────────── │ 10. Taps "Save File"
       │                                                 │                                          │     GET /api/download/:id
       │                                                 │ ───────────────────────────────────────> │ 11. Browser saves
       │                                                 │    Pipes readStream (attachment header)  │     file to device
```

---

## 2. Step-by-Step Implementation Breakdown

### Step 1: File Selection & Queueing
- User drops files into `#drop-zone` or selects them via `#file-input`.
- In `app.js` line 161, `queueFiles` stores an array of DOM `File` objects.
- `#selected-summary` calculates and formats total byte size.

### Step 2: Binary Streaming via `XMLHttpRequest`
- In `app.js` line 443, transfer is driven by raw `XMLHttpRequest`:
  ```javascript
  const uploadUrl = `/api/upload?pin=${activePin}&name=${encodeURIComponent(file.name)}`;
  const xhr = new XMLHttpRequest();
  xhr.open('POST', uploadUrl, true);
  xhr.send(file);
  ```
- **Why XHR instead of `fetch()`?**
  Native browser `fetch()` does not expose an upload progress stream (`ReadableStream` request upload progress is unsupported in Safari and Firefox). `xhr.upload.onprogress` provides real-time chunk progress on all browsers.

### Step 3: High-Resolution Speed & Metrics Calculation
In `app.js` lines 445-500:
- **Elapsed Time:** `const elapsedSecs = Math.max(0.001, (performance.now() - startTime) / 1000);`
- **Megabytes per Second (MB/s):** `const mbpsRate = (bytesTransferred / (1024 * 1024)) / elapsedSecs;`
- **Bits per Second (Mbps):** `const bitsRate = mbpsRate * 8;`
- **Virtual Chunks (64 KB window):**
  - Total chunks: `Math.ceil(totalBytes / (64 * 1024))`
  - Current chunk: `Math.ceil(bytesTransferred / (64 * 1024))`
- **ETA (Seconds Remaining):** `Math.ceil((totalBytes - bytesTransferred) / (mbpsRate * 1024 * 1024 || 1))`

### Step 4: Server Ingestion & Streaming Hash Digest
In `server.js` lines 249-303:
- Creates a physical destination path: `uploads/<fileId>_<safeFileName>`.
- Creates write stream: `const writeStream = fs.createWriteStream(storagePath);`
- Streams chunks directly to disk without loading the whole file into Node.js heap memory.
- Simultaneously updates a streaming hash digest: `hash.update(chunk)`.
- When stream concludes, computes terminal SHA-256: `const sha256 = hash.digest('hex');`

### Step 5: Dual Completion Notification
1. **HTTP Response:** The XHR request returns HTTP `200 OK` with JSON payload `{ success: true, file: fileInfo }`. The sender UI parses this to show `#view-complete`.
2. **SSE Broadcast:** Server broadcasts `{ type: 'FILE_AVAILABLE', file: fileInfo, downloadUrl }` to room `pin`. The receiver UI receives this via SSE and displays `#view-complete` with a direct download button.

### Step 6: Receiver Download & Local Saving
- The receiver taps **Save File / Download** (`#btn-download-file`).
- This opens `/api/download/:fileId`.
- Server streams the file back with headers:
  ```http
  Content-Type: <mimeType>
  Content-Length: <fileSize>
  Content-Disposition: attachment; filename="<originalName>"
  ```
- The receiver's operating system (iOS Files App, Android Downloads, Windows Explorer) prompts the user to save the file.

---

## 3. Current Limitations in Transfer Flow

1. **Single File Queue Constraint:**
   - In `app.js` line 437: `const file = queueFiles[0];`
   - Even if the user selected multiple files, FastDrop currently transfers only the first item in the queue.
2. **No Partial Resume over HTTP:**
   - The HTTP transfer engine does not currently implement HTTP Range headers (`Range: bytes=X-Y`) for resuming partially interrupted web uploads (though the Rust core crate `fastdrop-storage` does implement `ChunkBitmap` resume).
3. **No Dynamic Pause:**
   - The pause button toggles UI text but does not pause the underlying XHR network stream.
