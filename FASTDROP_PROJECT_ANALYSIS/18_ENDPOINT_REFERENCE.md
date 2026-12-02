# 18 — ENDPOINT & SSE QUICK REFERENCE

> **Quick Reference for Frontend Engineers:** Exact HTTP calls and payloads implemented in `server.js`.

---

## 1. System Health

```http
GET /health
```
**Response (200 OK):**
```json
{
  "status": "ok",
  "version": "0.1.0",
  "transfer_engine": "ready",
  "discovery": "ready",
  "active_receivers": 1
}
```

---

## 2. Peer Discovery

### Register Receiver
```http
POST /api/discovery/register
Content-Type: application/json

{
  "deviceId": "dev_q8z1ka",
  "deviceName": "iPhone (Safari)",
  "deviceType": "iOS Mobile",
  "pin": "842917"
}
```
**Response (200 OK):**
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

### Query Active Peers
```http
GET /api/discovery/peers
```
**Response (200 OK):**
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

### Unregister Receiver
```http
POST /api/discovery/unregister
Content-Type: application/json

{
  "deviceId": "dev_q8z1ka"
}
```
**Response (200 OK):**
```json
{
  "success": true
}
```

---

## 3. Pairing Negotiation

### Initiate Pairing (Sender $\rightarrow$ Server)
```http
POST /api/pair/initiate
Content-Type: application/json

{
  "pin": "842917",
  "senderName": "Windows PC"
}
```
**Success Response (200 OK):**
```json
{
  "success": true,
  "receiverName": "iPhone (Safari)",
  "pin": "842917"
}
```
**Error Response (404 Not Found):**
```json
{
  "success": false,
  "error": "PIN mismatch: PIN [842917] does not match any waiting receiver. Active receivers: ...",
  "activeReceiversCount": 0
}
```

### Respond to Pairing (Receiver $\rightarrow$ Server)
```http
POST /api/pair/respond
Content-Type: application/json

{
  "pin": "842917",
  "accepted": true
}
```
**Response (200 OK):**
```json
{
  "success": true,
  "accepted": true
}
```

---

## 4. Real-Time Signaling (SSE)

```http
GET /api/events?pin=842917
```
**Incoming Stream Events:**
```text
data: {"type": "CONNECTED", "pin": "842917"}

data: {"type": "PEERS_UPDATED"}

data: {"type": "PAIR_REQUEST", "senderName": "Windows PC", "pin": "842917"}

data: {"type": "PAIR_RESPONSE", "accepted": true, "pin": "842917"}

data: {"type": "UPLOAD_PROGRESS", "fileId": "94d219320e56", "fileName": "photo.jpg", "transferred": 1048576}

data: {"type": "FILE_AVAILABLE", "file": {...}, "downloadUrl": "http://172.20.10.3:8080/api/download/94d219320e56"}
```

---

## 5. File Streaming & Retrieval

### Upload File (Sender $\rightarrow$ Server)
```http
POST /api/upload?pin=842917&name=sample_image.png
Content-Type: application/octet-stream

<raw binary bytes>
```
**Response (200 OK):**
```json
{
  "success": true,
  "file": {
    "fileId": "94d219320e569c22",
    "fileName": "sample_image.png",
    "size": 1048576,
    "filePath": "d:\\NEW_PROJECT\\uploads\\94d219320e569c22_sample_image.png",
    "sha256": "093606dc659bae87d4fef0021dbd4394555f8d107d9dbc98f2fe8a491b8f06f4",
    "mimeType": "image/png"
  }
}
```

### Download File (Receiver $\rightarrow$ Server)
```http
GET /api/download/94d219320e569c22
```
**Response (200 OK):**
- Headers:
  - `Content-Type: image/png`
  - `Content-Length: 1048576`
  - `Content-Disposition: attachment; filename="sample_image.png"`
- Body: `<raw binary bytes>`
