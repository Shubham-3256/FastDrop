# FASTDROP — FINAL CRYPTOGRAPHIC & SECURITY AUDIT REPORT

## 1. Threat Model & Security Posture

FastDrop assumes the local wireless network is **inherently hostile**. A shared Wi-Fi network does not grant implied trust. The system defends against:
1. **Passive Network Eavesdropping**: Sniffing Wi-Fi packets using promiscuous mode.
2. **Active Man-in-the-Middle (MitM)**: Intercepting and altering TCP/UDP packets.
3. **Malicious / Compromised Peers**: Sending crafted paths, oversized headers, or corrupted chunks.

---

## 2. Cryptographic Architecture Audit

### 2.1 Key Exchange & Authenticated Pairing
- **Primitive**: Ephemeral X25519 Elliptic Curve Diffie-Hellman (`x25519_dalek`).
- **Session Ephemerality**: Key pairs are generated per session and destroyed upon completion or abort.
- **Short Authentication String (SAS)**: The transcript hash of both public keys is derived via HKDF-SHA256:
  $$\text{Transcript} = \text{LocalPubKey} \mathbin{\Vert} \text{RemotePubKey}$$
  $$\text{SAS PIN} = (\text{HKDF-Extract-Expand}(\text{Transcript}) \bmod 900{,}000) + 100{,}000$$
  Produces a 6-digit visual PIN (`892 501`) that users verify on both physical device screens to detect and prevent MitM attacks out-of-band.

### 2.2 Transport Encryption & Replay Resistance
- **Cipher**: ChaCha20-Poly1305 Authenticated Encryption with Associated Data (AEAD).
- **Nonce Derivation**: Deterministic, strictly monotonically increasing 96-bit nonces combined with frame sequence numbers.
- **Integrity**: Poly1305 16-byte authentication tags protect both payload and frame headers. Any tampered byte causes decryption to fail immediately (`CryptoError::AuthenticationFailed`).

---

## 3. Filesystem & Storage Security Audit

### 3.1 Path Traversal Mitigation
- `fastdrop_storage::sanitize_relative_path` enforces strict filtering:
  - Rejects absolute paths (`/etc/passwd`, `C:\Windows`)
  - Rejects parent directory traversal (`..`, `../`, `..\`)
  - Rejects DOS reserved devices (`CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9`)
  - Rejects null bytes (`\0`) and invalid UTF-8
  - Rejects paths exceeding 4,096 characters

### 3.2 Temporary File Staging & Atomic Overwrites
- All incoming chunks are written to `<path>.part`.
- Final files are only written when:
  1. All chunks in `ChunkBitmap` are completed.
  2. Whole-file SHA-256 computed on disk matches the sender's manifest hash.
  3. Destination file is moved atomically.

---

## 4. Privacy & Logging Audit

- **No Long-Term Identity Tracking**: Device IDs are random ephemeral strings.
- **Zero Secret Leakage**: Private keys, symmetric session keys, and file contents are never written to standard output or log sinks.
- **Zero External Telemetry**: The application makes zero outbound requests to external analytics, cloud providers, or third parties.
