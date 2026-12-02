# FastDrop 2.0 — Security & Privacy Specification

---

## 1. Threat Model

FastDrop operates on untrusted or semi-trusted local networks (home Wi-Fi, shared routers, mobile hotspots). Threats include:
1. **Passive LAN Eavesdropping**: Sniffing transferred file contents or metadata on shared Wi-Fi.
2. **Active MITM / Rogue Peer**: An attacker spoofing discovery beacons or intercepting connections.
3. **Unauthorized Uploads / DoS**: Arbitrary peers spamming offers, exhausting disk space, or holding open connections.
4. **Path Traversal & Filesystem Escape**: Malicious `relativePath` values (`../`, `C:\`, `CON`, NUL bytes, symlinks).
5. **Local HTTP Gateway Abuse**: Malicious browser tabs (CSRF/DNS rebinding) or LAN peers calling local-only APIs (such as the retired `/api/upload-local`).

---

## 2. Cryptographic & Transport Controls

- **TLS 1.3 via `rustls`**: All native peer-to-peer HTTP traffic uses HTTPS over TCP (`rustls`, no custom XOR ciphers).
- **Persistent Device Identity**: Each installation generates a persistent self-signed X.509 certificate + private key stored in the OS-protected app data directory (outside transfer history DB). Its SHA-256 public key/cert SPKI fingerprint (`sha256:...`) uniquely identifies the device.
- **Peer Authentication**:
  - **Untrusted Peers**: Require explicit receiver approval displaying the peer alias, platform, file count/size, and a verified 6-digit Short Authentication String (SAS) / certificate fingerprint check.
  - **Trusted Peers**: Optional user-approved trust store records `(device_id, cert_fingerprint)` in SQLite; subsequent connections verify the TLS peer certificate matches the pinned fingerprint.
  - Certificate verification is **never** silently disabled: self-signed certificates are verified against the pinned peer fingerprint or explicit pairing session token.

---

## 3. Authorization, Rate Limiting & Resource Bounds

- **Expiring Bearer Session Tokens**: `POST /v1/pair` / `POST /v1/transfer/offer` issues a cryptographically random 256-bit bearer token bound to `(transfer_id, peer_fingerprint)` with expiration and replay protection.
- **Connection & Request Limits**:
  - JSON control payloads capped at `1 MB`.
  - Concurrent active transfers/connections bounded via Tokio semaphores.
  - Failed pairing attempts rate-limited per source IP with exponential backoff.
- **CORS & Local Gateway Isolation**:
  - Remove `POST /api/upload-local` permanently.
  - Browser gateway access (when enabled in Phase 7) uses explicit per-session tokens and never exposes arbitrary local filesystem paths.

---

## 4. Storage & Integrity Guarantees

- **Strict Path Sanitization**: Reject empty paths, NUL bytes, leading `/` or `\`, drive prefixes (`C:`), `.`, `..`, `:`, trailing spaces/dots, Windows reserved names (`CON`, `PRN`, `AUX`, `NUL`, `COM1..9`, `LPT1..9`), >255-byte segments, and >256 depth.
- **Symlink Protection**: Never follow symlinks when writing into `download_dir` or walking directories unless safely canonicalized inside root.
- **Atomic Partial Files**: Write incoming bytes to `<target>.fastdrop.part` inside `download_dir`, verify streaming SHA-256 matches the offer manifest, and only then atomically rename to the final path.
- **Privacy**: Zero telemetry, zero analytics, zero cloud calls; diagnostic exports redact private keys, session tokens, and sensitive file paths.

