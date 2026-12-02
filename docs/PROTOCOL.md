# FastDrop 2.0 — Communication Protocol Specification (`v1`)

**Protocol Version:** `1.0` (`/v1`)  
**Primary Transport:** HTTPS over TCP (TLS 1.3 via `rustls`)  
**Default Ports:** Discovery UDP `53318` | Transfer HTTPS/TCP `53317` (configurable)

---

## 1. Design Decision: HTTPS over TCP

FastDrop 2.0 standardizes on **HTTPS over TCP (TLS 1.3)** rather than the legacy custom `FDP1` raw-TCP framing:
- **Security**: Eliminates custom cryptography (`SimpleAeadCipher`) and provides standard TLS 1.3 confidentiality, integrity, and forward secrecy.
- **Interoperability**: Works seamlessly across Windows, Android, Linux, macOS, iOS, and optional browser gateways using standard HTTP/1.1 & HTTP/2 semantics.
- **Streaming & Resume**: Native HTTP chunked/streaming bodies with `Range` / offset-based resume and standard backpressure.

---

## 2. Discovery Protocol (UDP Multicast + Broadcast Fallback)

- **Multicast Group**: `224.0.0.167:53318` (TTL = 1..4, `SO_REUSEADDR` enabled).
- **Broadcast Fallback**: Subnet-directed broadcast (e.g., `192.168.1.255:53318`) and `255.255.255.255:53318` on all active non-loopback IPv4 interfaces.
- **Announcement Packet (JSON, max 4096 bytes)**:

```json
{
  "protocolVersion": "1.0",
  "deviceId": "fd_9f8a7b6c...",
  "alias": "Windows Desktop",
  "platform": "windows",
  "port": 53317,
  "fingerprint": "sha256:abcd1234...",
  "announce": true,
  "capabilities": {
    "tls": true,
    "resume": true,
    "folders": true
  }
}
```

- **Peer Resolution Rules**:
  1. Receivers listen on `0.0.0.0:53318` and record the **UDP packet source IP** (`src_addr.ip()`) + advertised `port` (never trusting `127.0.0.1` from remote beacons).
  2. Self-beacons matching local `deviceId` are ignored.
  3. On receiving `announce: true`, peers may immediately probe `GET https://<ip>:<port>/v1/device/info` to confirm reachability and TLS certificate fingerprint.
  4. Peers not seen within `PEER_TTL_SECS` (15s) are marked offline and pruned.

---

## 3. Centralized Transfer State Machine

```text
IDLE
  ├──> DISCOVERING
  ├──> CONNECTING ──> AUTHENTICATING ──> AWAITING_ACCEPTANCE
  │                                            │
  │                                  +---------+---------+
  │                                  v                   v
  │                              REJECTED          TRANSFERRING <──> PAUSED
  │                                                      │
  │                                                      v
  │                                                  VERIFYING ──> COMPLETED
  │
  └── (any active state) ──> CANCELLED | FAILED(ErrorCode)
```

---

## 4. HTTPS `/v1` Endpoints

All endpoints return JSON errors on `4xx`/`5xx`:
```json
{
  "code": "REJECTED",
  "message": "Receiver declined the transfer offer."
}
```

### `GET /v1/device/info`
Returns device identity and protocol capabilities.
- **Auth**: TLS transport; public discovery metadata.
- **Response (`200 OK`)**:
```json
{
  "deviceId": "fd_...",
  "alias": "Shubham PC",
  "platform": "windows",
  "protocolVersion": "1.0",
  "fingerprint": "sha256:...",
  "requiresApproval": true
}
```

### `POST /v1/pair`
Initiates or confirms pairing / SAS verification and issues an expiring `sessionToken`.
- **Request**:
```json
{
  "senderDeviceId": "fd_...",
  "senderAlias": "Pixel 8",
  "senderPlatform": "android",
  "senderFingerprint": "sha256:...",
  "pin": "842917"
}
```
- **Response (`200 OK`)**: `{ "paired": true, "sessionToken": "...", "expiresAtEpochMs": 1796234000000, "sasCode": "842917" }`

### `POST /v1/transfer/offer`
Sender proposes a batch of files/folders.
- **Headers**: `Authorization: Bearer <sessionToken>` (or trusted-device signed session).
- **Request**:
```json
{
  "transferId": "tx_...",
  "senderDeviceId": "fd_...",
  "senderAlias": "Shubham PC",
  "totalBytes": 104857600,
  "files": [
    {
      "fileId": "f1",
      "relativePath": "photos/trip.jpg",
      "sizeBytes": 104857600,
      "sha256": "e3b0c442...",
      "mimeType": "image/jpeg"
    }
  ]
}
```
- **Validation Limits**: Max 100,000 files/offer; max relative path 4,096 bytes; strict path sanitization; receiver free-space preflight check (`507 Insufficient Storage` if insufficient).
- **Response (`202 Accepted` / `200 OK`)**: `{ "transferId": "tx_...", "status": "AWAITING_ACCEPTANCE" }` (or immediate `TRANSFERRING` if trusted & auto-accept enabled).

### `POST /v1/transfer/{id}/accept` & `POST /v1/transfer/{id}/reject`
Receiver local action (or authenticated session response) updating offer state; sender polls or receives SSE/stream status.

### `PUT /v1/transfer/{id}/file/{fileId}`
Streams raw binary file content (or chunk from `X-Offset` / `Content-Range` for resume) into `<file>.fastdrop.part`.
- **Headers**:
  - `Authorization: Bearer <sessionToken>`
  - `X-Offset: <u64>` (optional, defaults to `0`; must match verified partial offset)
  - `Content-Length: <u64>`
- **Behavior**:
  - Bounded streaming buffer (e.g. 64 KB–256 KB async chunks).
  - Computes running SHA-256; verifies final full-file SHA-256 against manifest before atomic rename from `.fastdrop.part` to final destination (applying duplicate filename policy: `keep_both`, `replace`, `skip`).
  - Returns `200 OK` `{ "fileId": "f1", "verified": true, "sha256": "..." }` or `422 Unprocessable Entity` on hash mismatch.

### `GET /v1/transfer/{id}/status`
Returns real-time receiver progress, accepted/rejected state, and verified offsets per `fileId` for resume.

### `POST /v1/transfer/{id}/cancel`
Cancels an active transfer, stops streaming, and cleans up unverified `.part` files unless explicitly paused for resume.

### `POST /v1/transfer/{id}/resume`
Negotiates resumption of a paused/interrupted transfer, returning verified `bytesReceived` per `fileId` after verifying matching `transferId`, `fileSize`, and `sha256`.

---

## 5. Error Codes & Timeouts

- **Error Codes**: `INVALID_REQUEST`, `UNSUPPORTED_VERSION`, `UNAUTHORIZED`, `REJECTED`, `CANCELLED`, `TIMEOUT`, `INSUFFICIENT_STORAGE`, `PATH_SAFETY_VIOLATION`, `HASH_MISMATCH`, `RATE_LIMITED`, `INTERNAL_ERROR`.
- **Timeouts**:
  - Connect timeout: `5s`
  - Offer approval wait timeout: `120s`
  - Idle stream read/write timeout: `30s`
  - Session token TTL: `15m` (sliding during active transfer)
