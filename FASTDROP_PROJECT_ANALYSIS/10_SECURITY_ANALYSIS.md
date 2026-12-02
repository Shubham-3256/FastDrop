# 10 — SECURITY SUBSYSTEM ANALYSIS

## 1. Security Feature Verification Matrix

| Security Domain | Status | In-Code Reality & Findings |
| :--- | :---: | :--- |
| **Payload Encryption (AEAD)** | **DOCUMENTED ONLY (Web)**<br>**IMPLEMENTED (Rust Core)** | The Web Bridge transfers files in plaintext over HTTP (`server.js`). The Rust crate `fastdrop-crypto` implements full ChaCha20-Poly1305 AEAD, but it is not linked to `server.js`. |
| **Mutual Ephemeral Key Exchange** | **DOCUMENTED ONLY (Web)**<br>**IMPLEMENTED (Rust Core)** | The Web Bridge does not perform Diffie-Hellman key exchange. `fastdrop-crypto` implements X25519 ECDH in Rust, but it is not invoked in the browser. |
| **Pairing Authorization** | **IMPLEMENTED** | Receiver must explicitly click "Accept" in `#modal-pairing-confirm` to trigger `POST /api/pair/respond { accepted: true }`. |
| **PIN Security** | **PARTIAL** | 6-digit numeric PINs provide 1,000,000 combinations for visual rendezvous. However, in the Web Bridge, the PIN is sent in plaintext across the network in the HTTP request body. |
| **Path Traversal Protection** | **IMPLEMENTED** | `server.js` enforces `path.basename` and regex stripping. `core/fastdrop-storage` enforces full segment sanitization and rejects `..`, absolute paths, and Windows reserved devices. |
| **Filename Sanitization** | **IMPLEMENTED** | Non-alphanumeric characters (except `._-`) are stripped and replaced with `_`. |
| **Input Validation & Size Limits** | **IMPLEMENTED** | `readJsonBody()` restricts JSON payloads to 1 MB max (`1e6` bytes). PINs are stripped of non-digit characters. |
| **CORS Policy** | **PARTIAL** | Configured with `Access-Control-Allow-Origin: *`. This allows any local client on the subnet to connect, but also means any malicious web page open in a user's browser could theoretically fetch `localhost:8080`. |
| **Local Network Exposure** | **INTENTIONAL / SECURE** | Bound to `0.0.0.0:8080`. Intended for LAN / Hotspot file sharing. There is no external internet or cloud exposure. |
| **Secrets Management** | **IMPLEMENTED** | No hardcoded API keys, tokens, or external cloud credentials exist. Zero cloud dependency. |
| **Logging & Telemetry** | **IMPLEMENTED** | `server.js` logs all incoming registrations, pair attempts, and file events with timestamps and IP addresses for live auditing. |
| **Temporary Files** | **PARTIAL** | `server.js` writes directly to destination paths (`uploads/<fileId>_<name>`). The Rust core crate implements `.part` atomic two-phase staging. |

---

## 2. In-Depth Vulnerability & Risk Analysis

### 1. In-Transit Plaintext on Local Wi-Fi (Web Bridge)
- **Finding:** In `server.js`, files uploaded via `POST /api/upload` are transmitted as unencrypted HTTP streams across the local Wi-Fi.
- **Risk Level:** **Medium** (on private home Wi-Fi or personal hotspot) / **High** (on untrusted public coffee-shop Wi-Fi).
- **Mitigation:**
  - For trusted personal hotspots (SHAREit standard pattern), the WPA2/WPA3 Wi-Fi password secures the link.
  - To achieve zero-trust security on public Wi-Fi, the Web Crypto API (`window.crypto.subtle`) should be used in `app.js` to perform in-browser AES-GCM or ChaCha20 encryption before uploading.

### 2. Permissive CORS (`Access-Control-Allow-Origin: *`)
- **Finding:** Any website visited by the user in another browser tab could make cross-origin requests to `http://localhost:8080/api/discovery/peers` or `/health`.
- **Risk Level:** **Low to Medium**.
- **Mitigation:** Implement an origin check or generate a session cookie / CSRF token on the initial page load to validate incoming requests.

### 3. Denial of Service via Upload Flooding
- **Finding:** `POST /api/upload` accepts file streams from any client on the subnet that knows or guesses an active PIN.
- **Risk Level:** **Low**.
- **Mitigation:** The pairing acceptance modal acts as a gating factor; the sender cannot upload until the receiver approves the handshake.

---

## 3. Cryptographic State Verification (Rust Core)

The Rust crate `core/fastdrop-crypto` implements state-of-the-art cryptography:
- **`DeviceIdentity`:** Ephemeral 32-byte key generation.
- **`derive_shared_secret`:** Constant-time lexicographical public key sorting and master key derivation.
- **`SessionKeys`:** Derives separate `tx_key` and `rx_key` for bidirectional streaming AEAD framing.
- **`sas_code`:** Calculates a uniform 6-digit PIN (`pin_val % 1_000_000`) formatted as a zero-padded string (`format!("{pin_val:06}")`).

**Status of Rust Crypto:** Passes all unit tests with 100% success (`tests::encrypts_and_decrypts_aead_payload`, `tests::derives_matching_sas_pin_on_both_sides`, `tests::rejects_tampered_ciphertext`).
