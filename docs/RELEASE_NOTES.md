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
| `target\release\fastdrop-cli.exe` | `18,446,725 bytes` | `DAF90D8A7EAD50E2046A40049692CB7780489BF32F1E05A240C89FD9652FA258` |
| `target\release\fastdrop-desktop.exe` | `37,343,683 bytes` | `D7E1D64B39AED6298237AC0C44273E0EEBA92F1BFCC74BC0752B122735D41709` |
| `clients\desktop\src-tauri\gen\android\app\build\outputs\apk\universal\debug\app-universal-debug.apk` | `491,676,455 bytes` | `3341E23B437A7055190F31F391E838EB91598A153E5342BBE8481F6CBFB3425D` |

