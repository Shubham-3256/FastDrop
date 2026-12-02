# FastDrop 2.0 — Release Notes

## Highlights

- **Unified Rust Engine (`fastdrop-core`)**: Consolidated duplicate `tiny_http` desktop server and legacy Node.js `server.js` daemon into a single asynchronous Rust architecture built on `Tokio`, `Axum 0.8`, `Reqwest 0.12`, `Rustls 0.23`, `Socket2`, `rusqlite 0.32`, and `Tracing`.
- **Verified HTTPS-over-TCP `/v1/*` Protocol & Real Security**:
  - Replaced insecure custom XOR / public-key-only crypto with persistent **ECDSA P-256 (`rcgen`)** TLS 1.3 certificates, **pinned SHA-256 certificate verification**, **HMAC-SHA256 SAS codes**, and **bearer session token authentication**.
  - Eliminated `/api/upload-local` arbitrary file read vulnerability, added rate limiting (`429`), JSON size caps (`413`), symlink/path-traversal guards, atomic `.part` writes with disk space checks, and post-transfer SHA-256 verification (`422` cleanup on mismatch).
- **Reliable Local Discovery & Pause/Resume**:
  - Real OS IPv4 interface enumeration via `if-addrs` (removing hardcoded fake fallback IPs and `127.0.0.1` beacon bugs).
  - Multi-interface UDP multicast (`224.0.0.167:53318`) with subnet broadcast fallback, Manual IP probing, and offline QR pairing/scanning (`fastdrop://pair`).
  - Real HTTP stream pause/resume (`X-Offset` + `/v1/transfer/{id}/resume`), cancellation, and configurable duplicate policies (`Keep Both`, `Replace`, `Skip`).
- **Modern React + TypeScript + Tailwind CSS UI (`clients/desktop`)**:
  - Clean responsive design (320px mobile bottom nav to 1280px+ desktop sidebar), Dark (`#0D0F14`) and Light (`#F6F7FB`) theme tokens, `Send`, `Receive`, `History`, and `Settings & Diagnostics` views, with optional token-protected **Browser Sharing Portal**.
- **Android Native Upgrades**:
  - Added Android 13+ notification/media permissions, `WifiManager.MulticastLock`, Android SAF (`ACTION_OPEN_DOCUMENT` & `ACTION_OPEN_DOCUMENT_TREE`) streaming file staging bridge, and `FastDropTransferService` (`dataSync` foreground service).

---

## Verified Build Artifacts & SHA-256 Checksums

| Artifact | Size | SHA-256 |
| :--- | :--- | :--- |
| `target\release\fastdrop-cli.exe` | `20,335,316 bytes` | `90C2945B9D8A64E2161FBE2C9970B3C26CFE93007A80E61E3759A27A888AECD1` |
| `target\release\fastdrop-desktop.exe` | `37,264,813 bytes` | `BA7B88200C4FB35FA896A77D0C9FA3D519D7001D3B855E925F5753AFA8E51E12` |
| `clients\desktop\src-tauri\gen\android\app\build\outputs\apk\universal\debug\app-universal-debug.apk` | `249,304,163 bytes` | `C63B932BFC917F13AB7B79BA08B18C2D8FD7D9D29BA2484BD3546BEE5EDB21D0` |

