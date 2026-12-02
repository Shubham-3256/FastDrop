# 04 — API CONTRACT (ACTUAL IMPLEMENTATION)

> **Authority:** Extracted directly from `server.js` source code.

---

## 1. System Health

### `GET /health`
- **Purpose:** Verifies daemon availability and returns active metrics.
- **Request Headers:** None required.
- **Query / Path Parameters:** None.
- **Request Body:** None.
- **Response Headers:** `Content-Type: application/json`, `Access-Control-Allow-Origin: *`
- **Response Status:** `200 OK`
- **Response Body:**
  ```json
  {
    "status": "ok",
    "version": "0.1.0",
    "transfer_engine": "ready",
    "discovery": "ready",
    "active_receivers": 1
  }
  ```
- **Error Responses:** None (unfailable barring process crash).

---

## 2. Discovery Subsystem

### `POST /api/discovery/register`
- **Purpose:** Registers or refreshes a receiver device in the discovery peer registry.
- **Request Headers:** `Content-Type: application/json`
- **Request Body:**
  ```json
  {
    "deviceId": "dev_q8z1ka",
    "deviceName": "iPhone (Safari)",
    "deviceType": "iOS Mobile",
    "pin": "842917"
  }
  ```
- **Body Validation:**
  - `pin`: Stripped to digits only (`pin.replace(/[^0-9]/g, '')`). Must not be empty.
  - `deviceId`: String, must not be empty.
  - If either is missing, responds `400 Bad Request` with `{"error": "Missing PIN or deviceId"}`.
- **Side Effects:**
  - Saves device in `activeReceivers` Map with `lastSeen: Date.now()`.
  - Dispatches SSE event `{ "type": "PEERS_UPDATED" }` to room `'discovery'`.
- **Response Status:** `200 OK`
- **Response Body:**
  ```json
  {
    "success": true,
    "device": {
      "deviceId": "dev_q8z1ka",
      "deviceName": "iPhone (Safari)",
      "deviceType": "iOS Mobile",
      "pin": "842917",
      "lastSeen": 1728300000000
    }
  }
  ```

---

### `GET /api/discovery/peers`
- **Purpose:** Retrieves all currently active receivers on the subnet.
- **Request Headers:** None required.
- **Query / Path Parameters:** None.
- **Request Body:** None.
- **Side Effects:** Prunes any receiver with `Date.now() - dev.lastSeen > 120000`.
- **Response Status:** `200 OK`
- **Response Body:**
  ```json
  {
    "peers": [
      {
        "deviceId": "dev_q8z1ka",
        "deviceName": "iPhone (Safari)",
        "deviceType": "iOS Mobile",
        "pin": "842917",
        "lastSeen": 1728300000000
      }
    ]
  }
  ```

---

### `POST /api/discovery/unregister`
- **Purpose:** Explicitly unregisters a device when exiting receiver mode.
- **Request Headers:** `Content-Type: application/json`
- **Request Body:**
  ```json
  {
    "deviceId": "dev_q8z1ka"
  }
  ```
- **Side Effects:**
  - Deletes device from `activeReceivers`.
  - Dispatches SSE event `{ "type": "PEERS_UPDATED" }` to room `'discovery'`.
- **Response Status:** `200 OK`
- **Response Body:**
  ```json
  {
    "success": true
  }
  ```

---

## 3. Pairing Subsystem

### `POST /api/pair/initiate`
- **Purpose:** Sender initiates pairing with a receiver identified by 6-digit PIN.
- **Request Headers:** `Content-Type: application/json`
- **Request Body:**
  ```json
  {
    "pin": "842917",
    "senderName": "Windows PC"
  }
  ```
- **Validation & Matching:**
  - PIN stripped to digits.
  - Iterates `activeReceivers.values()`, matching `dev.pin === pin && (now - dev.lastSeen < 120000)`.
- **Failure Response (PIN Mismatch / Inactive):**
  - **Status:** `404 Not Found`
  - **Body:**
    ```json
    {
      "success": false,
      "error": "PIN mismatch: PIN [842917] does not match any waiting receiver. Active receivers: ...",
      "activeReceiversCount": 0
    }
    ```
- **Success Response:**
  - **Status:** `200 OK`
  - **Side Effects:** Dispatches SSE event `{ "type": "PAIR_REQUEST", "senderName": "...", "pin": "842917" }` to room `'842917'`.
  - **Body:**
    ```json
    {
      "success": true,
      "receiverName": "iPhone (Safari)",
      "pin": "842917"
    }
    ```

---

### `POST /api/pair/respond`
- **Purpose:** Receiver accepts or declines the incoming pairing request.
- **Request Headers:** `Content-Type: application/json`
- **Request Body:**
  ```json
  {
    "pin": "842917",
    "accepted": true
  }
  ```
- **Side Effects:**
  - Dispatches SSE event `{ "type": "PAIR_RESPONSE", "accepted": true, "pin": "842917" }` to room `'842917'`.
- **Response Status:** `200 OK`
- **Response Body:**
  ```json
  {
    "success": true,
    "accepted": true
  }
  ```

---

## 4. Real-Time Signaling (SSE)

### `GET /api/events`
- **Purpose:** Opens persistent Server-Sent Events stream for signaling.
- **Query Parameters:**
  - `pin` (optional, string): Alphanumeric room PIN. Defaults to `'default'`.
- **Response Headers:**
  - `Content-Type: text/event-stream`
  - `Cache-Control: no-cache`
  - `Connection: keep-alive`
  - `Access-Control-Allow-Origin: *`
- **Handshake Payload (Immediately sent):**
  ```text
  data: {"type": "CONNECTED", "pin": "842917"}

  ```
- **Lifecycle:** Stays open until client disconnects or aborts.

---

## 5. Transfer Subsystem

### `POST /api/upload`
- **Purpose:** Streams a binary file payload to disk and broadcasts completion.
- **Query Parameters:**
  - `pin` (optional): Room PIN for SSE progress and completion events. Defaults to `'default'`.
  - `name` (optional): Original filename. Defaults to `'received_file.bin'`.
- **Request Headers:**
  - `Content-Type: application/octet-stream` (or multipart/binary)
- **Request Body:** Raw binary stream.
- **Side Effects:**
  - Sanitizes filename: `path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_')`.
  - Generates 16-character random hex `fileId`.
  - Writes to disk: `d:\NEW_PROJECT\uploads\<fileId>_<safeFileName>`.
  - Computes streaming SHA-256 digest on-the-fly.
  - Broadcasts `{ "type": "UPLOAD_PROGRESS", "fileId": "...", "fileName": "...", "transferred": N }` to room `pin`.
  - Records in `fileStore` Map.
  - Broadcasts `{ "type": "FILE_AVAILABLE", "file": {...}, "downloadUrl": "..." }` to room `pin`.
- **Response Status:** `200 OK`
- **Response Body:**
  ```json
  {
    "success": true,
    "file": {
      "fileId": "94d219320e569c22",
      "fileName": "document.pdf",
      "size": 1048576,
      "filePath": "d:\\NEW_PROJECT\\uploads\\94d219320e569c22_document.pdf",
      "sha256": "093606dc659bae87d4fef0021dbd4394555f8d107d9dbc98f2fe8a491b8f06f4",
      "mimeType": "application/pdf"
    }
  }
  ```

---

### `GET /api/download/:fileId`
- **Purpose:** Downloads a previously uploaded file.
- **Path Parameters:**
  - `fileId` (required, string): The 16-hex file identifier returned by `/api/upload`.
- **Validation:**
  - Checks `fileStore.get(fileId)`.
  - Verifies `fs.existsSync(fileInfo.filePath)`.
  - If missing: Returns `404 Not Found` with text `"File not found or expired."`.
- **Success Response:**
  - **Status:** `200 OK`
  - **Headers:**
    - `Content-Type: <mimeType>`
    - `Content-Length: <size>`
    - `Content-Disposition: attachment; filename="<originalFileName>"`
  - **Body:** Raw binary file byte stream piped via `fs.createReadStream`.
