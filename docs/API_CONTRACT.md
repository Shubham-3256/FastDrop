# FastDrop API Contract Specification

## REST API Endpoints

### 1. Health Check
- **Endpoint**: `GET /health`
- **Response**: `200 OK`
```json
{
  "status": "ok",
  "version": "0.1.0",
  "transfer_engine": "ready",
  "discovery": "ready"
}
```

### 2. Room Event Signaling (SSE)
- **Endpoint**: `GET /api/events?pin={ROOM_PIN}`
- **Response**: `200 OK` (Stream: `text/event-stream`)

### 3. File Chunk Upload
- **Endpoint**: `POST /api/upload?pin={ROOM_PIN}&name={FILE_NAME}`
- **Headers**: `Content-Type: application/octet-stream`
- **Response**: `200 OK`
```json
{
  "success": true,
  "file": {
    "fileId": "a1b2c3d4",
    "fileName": "holiday.mp4",
    "size": 10485760,
    "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "mimeType": "video/mp4"
  }
}
```

### 4. File Download
- **Endpoint**: `GET /api/download/{FILE_ID}`
- **Headers**: `Content-Disposition: attachment; filename="{FILE_NAME}"`
- **Response**: Binary stream of the verified payload.
