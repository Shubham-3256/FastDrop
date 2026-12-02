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
| `target\release\fastdrop-cli.exe` | `18,447,734 bytes` | `4BFFD6F5EB7D18B8AA84A1FDE81EBA87157D6F3E134C7E0C7B71A6F2339FF23D` |
| `target\release\fastdrop-desktop.exe` | `37,252,278 bytes` | `89FC229272AEA035A6443FD3883D162626E64536F55AC5B904AD7AF88A1358C4` |
| `clients\desktop\src-tauri\gen\android\app\build\outputs\apk\universal\debug\app-universal-debug.apk` | `491,402,591 bytes` | `1BB7E1C9A5CBAE3DD5C51AB7D3C5BC939301B42985130835A67C30C54F98E111` |

