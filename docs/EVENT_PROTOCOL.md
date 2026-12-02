# FastDrop Event Protocol Specification

## Authoritative Transfer State Model

```typescript
type TransferState =
  | "idle"
  | "discovering"
  | "device_found"
  | "pairing"
  | "authenticating"
  | "connected"
  | "preparing"
  | "transferring"
  | "paused"
  | "verifying"
  | "completed"
  | "failed"
  | "cancelled";
```

## SSE Event Payloads

### 1. Connection Initialized
```json
{
  "type": "CONNECTED",
  "pin": "842917"
}
```

### 2. Upload Progress Update
```json
{
  "type": "UPLOAD_PROGRESS",
  "fileId": "a1b2c3d4",
  "fileName": "holiday.mp4",
  "transferred": 5242880
}
```

### 3. File Available Notification
```json
{
  "type": "FILE_AVAILABLE",
  "file": {
    "fileId": "a1b2c3d4",
    "fileName": "holiday.mp4",
    "size": 10485760,
    "sha256": "e3b0c442..."
  },
  "downloadUrl": "http://172.20.10.3:8080/api/download/a1b2c3d4"
}
```
