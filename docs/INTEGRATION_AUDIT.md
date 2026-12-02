# FastDrop Integration Audit

## 1. Stack & Component Mapping

| Layer | Component | Implementation Technology | Location |
| :--- | :--- | :--- | :--- |
| **UI Frontend** | SHAREit-inspired Responsive Interface | HTML5 / CSS3 / ES6 JS | `web-client/` |
| **Core Protocol** | Binary Framing `"FDP1"` & Serde | Rust | `core/fastdrop-protocol` |
| **Cryptography** | X25519 DH, HKDF, 6-digit SAS, AEAD | Rust | `core/fastdrop-crypto` |
| **Storage Engine** | Sanitized Path Writer, `ChunkBitmap` | Rust | `core/fastdrop-storage` |
| **Discovery** | UDP Socket `"FDBD"`, TTL Peer Registry | Rust | `core/fastdrop-discovery` |
| **Session Control** | Pairing State Guard Machine | Rust | `core/fastdrop-session` |
| **Scheduler** | Multi-Receiver 1-to-N Host Engine | Rust | `core/fastdrop-scheduler` |
| **Server / IPC** | Zero-Dependency HTTP/SSE Gateway | Node.js | `server.js` |

## 2. Communication Mechanisms
- **Frontend ↔ Server**: HTTP REST (`POST /api/upload`, `GET /api/download/:id`, `GET /health`) + Server-Sent Events (`GET /api/events?pin=...`).
- **Device ↔ Device (Wireless)**: Native TCP socket stream (`fastdrop-transport-tcp`) + UDP Discovery socket (`fastdrop-discovery`).
