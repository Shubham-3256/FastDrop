# FastDrop 2.0 — Complete Baseline Audit Report (Phase 0)

**Audit Date:** 2026-12-02  
**Repository:** `D:\NEW_PROJECT`  
**Audit Scope:** Full read-only source, configuration, build, security, and runtime inspection prior to Phase 1 migration.

---

## 1. Executive Summary

FastDrop currently suffers from **severe architectural fragmentation, critical security flaws, broken cross-device discovery, and non-functional Android native support**. Contrary to claims in `PROGRESS.md`, `docs/KNOWN_ISSUES.md`, and `FASTDROP_NATIVE_IMPLEMENTATION/FINAL_STATUS.md`, the application is **not production-ready** and cannot reliably perform authenticated, encrypted, cross-platform native transfers.

Key realities verified from source inspection:
1. **Three competing, disconnected backends exist**:
   - The Rust core (`core/`, `transports/`) implements a custom `FDP1` TCP framing protocol and `FDBD` UDP beacons, used only by `fastdrop-cli` and unused Tauri commands in `clients/desktop/src-tauri/src/lib.rs`.
   - The Tauri embedded server (`clients/desktop/src-tauri/src/embedded_server.rs`) re-implements a `tiny_http` HTTP/SSE server on port `8080`.
   - The standalone Node.js daemon (`server.js`) re-implements the same HTTP/SSE endpoints on port `8080`.
   - The frontend (`web-client/src/js/03-api.js`) talks **almost exclusively to `:8080` HTTP/SSE**, completely bypassing the Rust `FastDropController` discovery/pairing/transfer engine.
2. **Cryptography and E2EE are broken/unwired**:
   - `fastdrop-crypto` does **not** implement X25519 or ChaCha20-Poly1305; it derives shared secrets from **public keys alone** (ignoring secret seeds) and encrypts with a **repeating 32-byte XOR mask**.
   - Even this cipher is never called on the wire by `fastdrop-transfer` or `FastDropController`.
   - Frontend `11-crypto.js` defines AES-GCM functions that are never called; files travel in **cleartext** while the UI displays `"AEAD Encrypted"` and `"E2EE"` badges.
3. **Critical LAN arbitrary-file-read vulnerability**:
   - Both `server.js` and `embedded_server.rs` expose unauthenticated `POST /api/upload-local` with `Access-Control-Allow-Origin: *`, allowing any LAN peer or webpage to copy arbitrary readable host files into `UPLOADS_DIR` and download them.
4. **Native P2P discovery & Android runtime are broken**:
   - `FastDropController` broadcasts `127.0.0.1:42426` as its peer address in UDP beacons and ignores the sender's source IP.
   - On Android, `embedded_server` is disabled via `#[cfg(not(target_os = "android"))]`, yet the frontend hardcodes `API_BASE = 'http://127.0.0.1:8080'`, leaving Android permanently offline (`Local service unavailable`). `pick_files` and `pick_folder` return empty vectors on Android.
5. **Toolchain Blocker Discovered**:
   - `rustc` and `cargo` are **not installed/available** on `PATH` or `$USERPROFILE\.cargo\bin`.
   - `java` / JDK is **not installed** (`C:\Program Files\Android\Android Studio\jbr\bin\java.exe` does not exist).
   - `clients/desktop/node_modules` (`@tauri-apps/cli`) is **not installed**.
   - Git has `No commits yet` and no configured `user.name`/`user.email`.

---

## 2. Environment & Toolchain Baseline

| Component | Expected | Observed Reality | Status |
| :--- | :--- | :--- | :--- |
| **OS** | Windows | Windows (`D:\NEW_PROJECT`) | Available |
| **Node.js / npm** | Node >= 18 | `node v24.18.0`, `npm 11.16.0` | **Available** |
| **Rust (`rustc` / `cargo`)** | Rust `1.80+` (`rust-toolchain.toml`: stable, rustfmt, clippy) | Not on `PATH`; `C:\Users\sankh\.cargo\bin\cargo.exe` missing; `C:\Users\sankh\.rustup` missing | **BLOCKED (Missing)** |
| **Java / JDK** | JBR (`C:\Program Files\Android\Android Studio\jbr`) | `java` not on `PATH`; `Android Studio\jbr` and `C:\Program Files\Java` do not exist | **BLOCKED (Missing)** |
| **Android SDK / NDK** | SDK + NDK 26.3 | `C:\Users\sankh\AppData\Local\Android\Sdk` and `ndk\26.3.11579264` exist; `gradlew.bat` exists | Partial (needs JDK + Rust) |
| **Tauri CLI (`clients/desktop`)** | `@tauri-apps/cli ^2.12.1` | `clients/desktop/node_modules` does not exist | **BLOCKED (Not installed)** |
| **Visual Studio / MSBuild** | MSVC Build Tools | `Microsoft Visual Studio` and `MSBuild` present in `Program Files` | Available |
| **Git** | Clean baseline commit | `master` branch, `No commits yet`, all files untracked, `user.name`/`user.email` unset | Needs safe checkpoint |

### Baseline Commands Executed

| Command | Result | Output Summary |
| :--- | :--- | :--- |
| `rustc --version; cargo --version` | **FAIL** | Command not found |
| `powershell -ExecutionPolicy Bypass -File .\scripts\check.ps1` | **FAIL (Exit 1)** | `cargo is not installed or not available on PATH` |
| `node -c server.js; node -c web-client\app.js; node -c build-frontend.js` | **PASS (Exit 0)** | JS syntax valid |
| `node server.js` + `GET /health` + `node tests/integration/e2e_integration_suite.js` | **PASS (Exit 0)** | Node.js HTTP server passed all 6 HTTP API checks locally (does not test SSE, discovery across devices, encryption, or Rust core) |
| `git status` | **OK** | `On branch master`, `No commits yet`, 25 top-level untracked entries |

---

## 3. End-to-End Execution Flow Trace (Actual Behavior)

### Path A: Current Tauri Desktop App (`FastDrop.exe` / `clients/desktop/src-tauri`)
1. **Startup (`src-tauri/src/lib.rs:456-546`)**:
   - Acquires single-instance TCP lock on `127.0.0.1:42429`.
   - Spawns `embedded_server::start_embedded_server(download_dir, 8080)` (port `8080` HTTP/SSE via `tiny_http`).
   - Instantiates `FastDropController` (port `42426` TCP / `42425` UDP), **but never calls `start_discovery()` or `start_receiver()` at startup**.
2. **Frontend Startup (`web-client/src/js/02-state.js:88`, `12-startup-network.js`)**:
   - Detects `isTauri === true`, sets `API_BASE = 'http://127.0.0.1:8080'`.
   - Calls `GET http://127.0.0.1:8080/health`, `invokeTauri('get_network_info')`, `sseManager.connect(devicePin)`, and `POST /api/discovery/register` every 4s.
3. **File Selection (`13-file-selection.js:4-28`)**:
   - Calls `invokeTauri('pick_files')` -> populates `queueFiles` with `{ file: null, absolutePath, name, size }`.
   - Clicking `Add Folder` ignores Tauri's `pick_folder` and opens browser `<input webkitdirectory>`.
4. **Discovery & Pairing (`14-discovery.js`, `15-pairing.js`)**:
   - Polls `GET http://127.0.0.1:8080/api/discovery/peers` (which ONLY lists HTTP clients registered against **this exact machine's port 8080** — two desktop instances on two PCs NEVER discover each other!).
   - Initiates pairing via `POST /api/pair/initiate` on `:8080`.
5. **Upload (`18-upload-engine.js:169-182`)**:
   - Because `isTauri && fileItem.absolutePath && !fileItem.file`, calls `POST http://127.0.0.1:8080/api/upload-local`.
   - `embedded_server.rs:678` reads `src_path` from local disk, copies it into `~/Downloads/FastDrop/<id>_<name>` **on the sender's own machine**, and emits `FILE_AVAILABLE` over SSE to whichever browser client is connected to `:8080`.
   - **Result**: Desktop-to-Desktop and Desktop-to-Native-Android transfers do not work at all; only a mobile browser manually pointed at `http://<PC-IP>:8080` can pull files from the PC.

### Path B: Current Android APK (`clients/desktop/src-tauri/gen/android`)
1. `lib.rs:467` skips `start_embedded_server` (`#[cfg(not(target_os = "android"))]`).
2. `02-state.js:88` sets `API_BASE = 'http://127.0.0.1:8080'` because `isTauri` is true.
3. `initApplication()` fails `GET http://127.0.0.1:8080/health` 3 times -> displays **"Local service unavailable"**.
4. `pick_files` and `pick_folder` return `Ok(Vec::new())` (`lib.rs:222-258`).
5. **Result**: Android native app cannot act as a server, cannot discover peers, and cannot pick files via Tauri commands.

---

## 4. Confirmed Defects Catalog

### Critical Severity

#### C-01: Broken Key Exchange & Repeating-XOR Cipher in `fastdrop-crypto`
- **File**: `core/fastdrop-crypto/src/lib.rs` (lines 19–48, 104–183)
- **Evidence**:
  - `DeviceIdentity::generate_from_seed` computes `SHA256("FASTDROP_PUBLIC_KEY_GEN" || seed)` instead of X25519 scalar multiplication.
  - `DeviceIdentity::derive_shared_secret` computes `SHA256("FASTDROP_PAIRING_MASTER_KEY_V1" || sorted_pk1 || sorted_pk2)` — **`self.secret_seed` is never read**.
  - `SimpleAeadCipher::encrypt` XORs `plaintext` with `mask[idx % 32]` where `mask = SHA256(key || nonce)` (32-byte repeating keystream), and uses `SHA256(key || nonce || ciphertext)[0..16]` (non-HMAC, non-constant-time `tag != expected_tag`).
- **Root Cause**: Custom placeholder hash functions were written instead of real cryptographic primitives (`x25519-dalek`, `hkdf`, `chacha20poly1305` / `rustls`).
- **Reproduction**: Inspect `core/fastdrop-crypto/src/lib.rs:33-48,110-183`; any attacker knowing the two wire public keys computes the exact `SessionKeys` and `sas_code`.
- **Proposed Fix**: Retire `SimpleAeadCipher` and custom DH; use TLS 1.3 via `rustls` (with mutual cert fingerprint / SAS confirmation) for transport encryption, and standard `x25519-dalek` / `hkdf` / `sha2` / `subtle` only where needed.
- **Verification**: Cryptographic unit tests verifying distinct keys per ephemeral session, MITM/tamper rejection, and third-party observer inability to derive secrets from public wire values.

#### C-02: Native Transfer Protocol Sends Unencrypted Plaintext
- **File**: `core/fastdrop-transfer/src/lib.rs` (lines 126–245), `core/fastdrop-core/src/controller.rs` (lines 486–572)
- **Evidence**: `FastDropController` creates a `SessionController` and calls `confirm_sas_match()`, then discards the `SessionController` and streams `Manifest` and `Transfer` frames over unencrypted `TcpTransportStream` without calling any cipher or TLS.
- **Root Cause**: `fastdrop-transfer` and `fastdrop-transport-tcp` have no encryption layer integration.
- **Proposed Fix**: Move primary native transport to HTTPS over TCP using `axum` + `rustls` (TLS 1.3) and `reqwest` with pinned peer certificate / SAS verification.
- **Verification**: Packet capture / integration test confirming wire traffic is TLS-encrypted and rejected without valid session auth.

#### C-03: Arbitrary Local File Read via Unauthenticated `POST /api/upload-local`
- **File**: `server.js` (lines 450–560), `clients/desktop/src-tauri/src/embedded_server.rs` (lines 676–828)
- **Evidence**: `POST /api/upload-local` reads `body.path` (`srcPath`) from JSON without auth, CORS restriction (`Access-Control-Allow-Origin: *`), or path allowlist, copies that file into `UPLOADS_DIR`, and broadcasts `/api/download/<fileId>` (also returning `fileInfo` in the HTTP response).
- **Root Cause**: Desktop disk-streaming shortcut was exposed on the public LAN HTTP listener `0.0.0.0:8080`.
- **Reproduction**: `curl -X POST http://<host>:8080/api/upload-local -d '{"path":"C:\\Windows\\win.ini","pin":"123456"}'` followed by `GET /api/download/<fileId>`.
- **Proposed Fix**: Remove `/api/upload-local` completely; desktop file selection must stay inside native Tauri IPC (`pick_files` -> Rust outbound client) and never be triggerable over HTTP.
- **Verification**: Security integration test verifying HTTP gateway rejects/lacks any local-path read endpoint and only exposes explicitly offered transfers.

#### C-04: UDP Discovery Broadcasts `127.0.0.1` and Ignores Source IP
- **File**: `core/fastdrop-core/src/controller.rs` (lines 179–223)
- **Evidence**: Line 209 sets `peer.addresses = vec![format!("127.0.0.1:{tcp_port}")];`. Line 182 ignores `_src` from `socket.recv_beacon()`. Line 179 binds `0.0.0.0:{udp_port}` without `SO_REUSEADDR` and never joins a UDP multicast group.
- **Root Cause**: Loopback test stub was left in production discovery thread.
- **Proposed Fix**: Replace with `fastdrop-network` using `socket2` (multicast + broadcast fallback across all active non-loopback IPv4/IPv6 interfaces, `SO_REUSEADDR`, recording actual interface IPs + `src` IP, network change detection, and peer deduplication/TTL).
- **Verification**: Two-process and multi-device LAN discovery integration tests confirming peers advertise reachable LAN IPs.

#### C-05: Android App Completely Broken at Startup and File Selection
- **File**: `clients/desktop/src-tauri/src/lib.rs` (lines 222–258, 467–468), `web-client/src/js/02-state.js` (lines 81–88)
- **Evidence**: `embedded_server` is gated with `#[cfg(not(target_os = "android"))]`, while frontend `02-state.js:88` sets `API_BASE = 'http://127.0.0.1:8080'` whenever `isTauri` is true. `pick_files` and `pick_folder` return `Ok(Vec::new())` on Android.
- **Root Cause**: Tauri Android target was generated (`gen/android`) without implementing an Android backend runtime, SAF content-URI adapter, or foreground service.
- **Proposed Fix**: Route all native UI actions through Tauri IPC commands backed by the unified Tokio/Axum/Reqwest/Rustls Rust engine (running in-process on both Windows and Android), plus a Kotlin SAF/Content-URI & Foreground Service adapter.
- **Verification**: Build APK and verify Windows ↔ Android discovery, file picking, and bidirectional transfer on physical device.

#### C-06: Competing Disconnected Backends (Frontend Bypasses Rust Core)
- **File**: `web-client/src/js/03-api.js`, `04-sse.js`, `18-upload-engine.js`, `clients/desktop/src-tauri/src/lib.rs`, `server.js`
- **Evidence**: `lib.rs` exposes 21 Tauri commands (`start_discovery`, `get_discovered_peers`, `start_receiver`, `send_to_peer`, etc.), of which the frontend only calls 3 (`get_network_info`, `pick_files`, `open_wifi_settings`). All real transfers go through `:8080` HTTP/SSE (`embedded_server.rs` or `server.js`).
- **Root Cause**: Frontend was built for `server.js` first, then `embedded_server.rs` duplicated `server.js` inside Tauri instead of wiring the UI to `FastDropController`.
- **Proposed Fix**: Consolidate into one Rust core engine (`Tokio` + `Axum` + `Reqwest` + `Rustls` + `SQLite`), expose Tauri IPC commands + events to React/TS UI, and retire `server.js` and duplicate `tiny_http` logic.
- **Verification**: Trace all UI actions to unified Rust core commands/events; delete `server.js` only after parity & browser-gateway mode are verified.

#### C-07: Frontend Claims "AEAD Encrypted" / "E2EE" While Transmitting Cleartext
- **File**: `web-client/src/js/11-crypto.js`, `18-upload-engine.js` (line 140, 144), `web-client/index.html` (line 345), `web-client/src/js/09-history.js` (line 119)
- **Evidence**: `encryptFilePayload` and `decryptFilePayload` in `11-crypto.js` are dead code (zero callers). `uploadFileStream` sends `xhr.send(fileItem.file)` unencrypted over `http://`. Even if called, `deriveSessionCryptoKey` uses PBKDF2 on a 6-digit PIN (20 bits of entropy) and `window.crypto.subtle` is `undefined` on non-HTTPS LAN origins.
- **Root Cause**: Unfinished E2EE prototype left in `11-crypto.js` while UI labels were hardcoded.
- **Proposed Fix**: Remove fake E2EE UI claims; enforce real TLS 1.3 (`rustls`) with authenticated pairing (SAS / cert fingerprint) on all native transfers, and document browser-mode security clearly.
- **Verification**: UI only shows encryption/verification badges backed by real TLS/session state from the Rust core.

---

### High Severity

#### H-01: Hardcoded Fake Network IPs (`172.20.10.2`) & Broken IP Detection
- **File**: `clients/desktop/src-tauri/src/embedded_server.rs` (lines 995–1027), `server.js` (lines 111–113), `web-client/src/js/02-state.js` (line 122), `11-crypto.js` (lines 102, 130)
- **Evidence**: `detect_primary_ip_str()` pushes static IPs `172.20.10.2`, `172.20.10.3`, `192.168.43.2`, `192.168.1.100` into `candidates` unconditionally with high priority (90/80/30). If `8.8.8.8:80` probe fails (offline network), it returns fake `172.20.10.2` even if the host IP is `192.168.1.50`.
- **Proposed Fix**: Enumerate real active OS network interfaces (filter loopback, link-local `169.254.x.x`, virtual adapters) and display actual bound IPs with clear error states if none exist.

#### H-02: Windows Firewall Script Opens Wrong UDP Port
- **File**: `scripts/setup_firewall.bat` (lines 27–29) vs `core/fastdrop-discovery/src/lib.rs` (line 10)
- **Evidence**: `setup_firewall.bat` opens `UDP localport=42424`, whereas `fastdrop-discovery` binds `UDP 42425`.
- **Proposed Fix**: Align all default ports across code, docs, diagnostics, and firewall scripts (e.g., LocalSend-style `53317` or standardized FastDrop port documented in `PROTOCOL.md`).

#### H-03: Unchecked Disk Writes, No Backpressure, and Partial File Leaks
- **File**: `clients/desktop/src-tauri/src/embedded_server.rs` (lines 584, 753), `server.js` (lines 379, 494)
- **Evidence**: `embedded_server.rs` executes `let _ = dest_file.write_all(&buf[..n]);`, silently discarding disk-full / permission errors and returning `200 OK` with corrupted/empty files. Neither server cleans up partial files on aborted uploads (`req.on('aborted')` / read error). `server.js` ignores `writeStream.write()` backpressure (`false` return).
- **Proposed Fix**: Use Tokio async streaming with proper error propagation, disk-space preflight checks, `.part` temporary files, atomic rename only after SHA-256 verification, and cleanup on failure/cancel.

#### H-04: Unbounded Request Memory & Thread-per-Request DoS in `embedded_server.rs`
- **File**: `clients/desktop/src-tauri/src/embedded_server.rs` (lines 178, 274, 319, 379, 446, 680)
- **Evidence**: Spawns an unbounded `std::thread` per request and calls `req.as_reader().read_to_end(&mut body_bytes)` with no size cap.
- **Proposed Fix**: Migrate to `axum` on `tokio` with `DefaultBodyLimit`, connection limits, and request timeouts.

#### H-05: Missing Path Traversal Guard on Static Serving & Unauthenticated Downloads
- **File**: `server.js` (line 604), `embedded_server.rs` (lines 521, 831–933)
- **Evidence**:
  - `server.js:604`: `path.join(WEB_CLIENT_DIR, pathname)` does not verify the normalized path remains within `WEB_CLIENT_DIR`.
  - `embedded_server.rs:843–852`: `GET /api/download/<fileId>` scans `download_dir` by filename prefix if missing from `fileStore`, exposing any matching file in `~/Downloads/FastDrop` with no session/token check.
  - `embedded_server.rs:878`: `Content-Disposition` uses unescaped `display_name`.
  - `embedded_server.rs:916`: Hardcodes `d:/NEW_PROJECT/web-client`.
  - `embedded_server.rs:409`: `POST /api/pair/initiate` never verifies if the target PIN exists, returning `200 OK` for bogus PINs.
- **Proposed Fix**: Enforce canonical path containment, per-session authorization tokens, strict `Content-Disposition` escaping, and explicit error codes (`404`/`403`) on invalid PINs/sessions.

#### H-06: Pause, Resume, Progress, and Cancellation Broken in `FastDropController` & UI
- **File**: `core/fastdrop-core/src/controller.rs` (lines 280–429, 471–617), `core/fastdrop-transfer/src/lib.rs` (lines 145–245), `web-client/src/js/18-upload-engine.js`
- **Evidence**:
  - `SenderSession::send_all_chunks` never checks `is_paused` or `is_cancelled`.
  - Pausing on receiver (`controller.rs:372`) sleeps inside the TCP read loop while the 30s `TcpStream` read timeout (`fastdrop-transport-tcp/src/lib.rs:118`) kills the socket.
  - `controller.rs:378` adds `manifest.chunk_size` per frame instead of actual `chunk_bytes.len()`, overcounting bytes on final chunks; `current_file`, `file_index`, and `eta_seconds` are never populated on receiver snapshots.
  - No protocol negotiation (`Negotiate`/bitmap exchange) or persistent resume metadata exists, despite `ChunkBitmap` existing in `fastdrop-storage`.
  - `lib.rs:342` `send_to_peer` spawns a detached thread discarding errors (`let _ = controller.send_files(...)`).
  - `SenderSession::add_file` (`fastdrop-transfer/src/lib.rs:76-77`) duplicates `content` in both `payload_files` and `file_sources`.

#### H-07: Malformed HTML Nesting in `web-client/index.html` & Fake HUD Telemetry
- **File**: `web-client/index.html` (lines 573–582, 345, 365–376), `web-client/src/js/17-hud-telemetry.js` (lines 96–115), `21-qr-scanner.js` (line 27)
- **Evidence**:
  - `index.html:573` opens `<div class="settings-section-block">` (Diagnostics) and never closes it before `</section>` at line 582.
  - `17-hud-telemetry.js:96-115` synthesizes a fake 16/24-block chunk pipeline (`floor(progressFrac * totalChunks)`) unrelated to actual network chunks.
  - `index.html:8-10` loads Google Fonts (`fonts.googleapis.com`), breaking offline purity.
  - `21-qr-scanner.js:27` only works in browsers implementing `window.BarcodeDetector` (not supported in WebView2 on Windows, Safari, or Firefox).
  - `13-file-selection.js:47` uses browser `<input webkitdirectory>` instead of native Tauri `pick_folder`, resulting in `file.absolutePath === undefined` and forcing WebView memory uploads instead of disk streaming.

---

### Medium Severity

#### M-01: Placeholder / Stub Transport Crates in Workspace
- **File**: `transports/fastdrop-transport-{quic,http-fallback,wifi-direct,wifi-aware}/src/lib.rs`
- **Evidence**: Each crate is 35–37 lines containing only a static `Capabilities` struct and one trivial test. Zero socket/protocol logic exists.
- **Proposed Fix**: Deprecate/quarantine unused transport stubs from the active build/execution path until post-MVP experimentation.

#### M-02: Duplicate Logic & In-Memory Metadata Loss
- **File**: `server.js`, `embedded_server.rs`, `web-client/src/js/09-history.js`, `08-trusted-devices.js`
- **Evidence**: History and trusted devices live only in browser `localStorage` (not shared between CLI/Tauri/Android adapters); `fileStore` and `activeReceivers` are in-memory maps lost on restart.
- **Proposed Fix**: Persist settings, trusted devices, transfer history, and resume checkpoints in local SQLite via Rust core.

#### M-03: Documentation vs Reality Drift
- **File**: `PROGRESS.md`, `docs/KNOWN_ISSUES.md`, `FASTDROP_NATIVE_IMPLEMENTATION/FINAL_STATUS.md` vs `README.md`
- **Evidence**: Multiple reports claim "ready for production release" and "all requirements met", while `README.md` says "Implementation has not started yet" and the real app fails cross-device and Android flows.

---

### Suspected Defects (Pending Toolchain & Real-Device Verification)

| ID | Area | Suspected Issue | Verification Required |
| :--- | :--- | :--- | :--- |
| S-01 | Rust Workspace | Exact `cargo check` / `cargo clippy -- -D warnings` / `cargo test` status on current files | Install Rust 1.80+ and run `cargo test --workspace` |
| S-02 | Android APK | Whether `FastDrop.apk` (`273 MB`, Oct 9 2026) crashes or stalls on "Local service unavailable" on physical Android | Install JDK + build/inspect APK on Android device via `adb` |
| S-03 | Windows Firewall | Whether Windows Public Network profile blocks UDP multicast/broadcast & TCP `53317` without per-exe rule | Test two Windows PCs on Wi-Fi and mobile hotspot |
| S-04 | Hotspot / Router | Client isolation on public/campus Wi-Fi or Android/iOS hotspot subnet routing | Test PC ↔ Android on router and mobile hotspot |
| S-05 | Large Files (>2 GB) | Potential WebView `Blob`/XHR memory spikes when browser fallback uploads large files | Benchmark 1 GB+ streaming over LAN |

---

## 5. Architecture Migration Plan (Phases 1 → 14)

1. **Phase 0 (Complete / Blocked on Toolchain Install)**: Establish baseline audit, task tracker, agent context, and safe Git checkpoint (excluding `target/`, `uploads/`, `*.apk`, `*.exe` build outputs unless desired).
   - **External Action Required**: Install Rust (`rustup` + stable toolchain with `rustfmt` & `clippy`), JDK 17+ (or Android Studio JBR), and `npm install` in `clients/desktop` (requires network access / user approval).
2. **Phase 1 — Architecture Consolidation**:
   - Establish one unified async Rust engine (`Tokio`, `Serde`, `Tracing`, `Socket2`, `Axum`, `Reqwest`, `Rustls`, `rusqlite` SQLite).
   - Consolidate `fastdrop-core`, `fastdrop-network`, `fastdrop-protocol`, `fastdrop-security`, `fastdrop-transfer`, `fastdrop-storage`, and `fastdrop-platform`.
   - Retire duplicate `tiny_http` `embedded_server.rs` endpoints and prepare retirement of `server.js` once browser-gateway parity is verified.
3. **Phase 2 — Discovery & Network Connectivity**:
   - Multi-interface UDP multicast (`224.0.0.167` / configurable) + subnet-directed UDP broadcast fallback via `socket2`.
   - Network change watcher, device ID deduplication, TTL pruning, manual IP, and QR connection.
4. **Phase 3 & 4 — Versioned HTTPS/TLS Protocol & Transfer Engine**:
   - Standardize `/v1/...` HTTPS-over-TCP protocol (`Axum` + `Rustls` + `Reqwest`), inspired by LocalSend's proven simplicity.
   - Centralized transfer state machine (`IDLE` → `DISCOVERING` → `CONNECTING` → `AUTHENTICATING` → `AWAITING_ACCEPTANCE` → `TRANSFERRING` → `PAUSED` → `VERIFYING` → `COMPLETED` / `FAILED` / `CANCELLED` / `REJECTED`).
   - Bounded-memory streaming, `.part` partial files, persistent SQLite resume checkpoints, SHA-256 verification, duplicate handling, and storage capacity checks.
5. **Phase 5 — Security Hardening**:
   - Real TLS 1.3 transport encryption with device fingerprint pinning + SAS pairing approval, rate/connection/request limits, replay protection, strict path/symlink safety, and removal of `/api/upload-local`.
6. **Phase 6 — Frontend Redesign (React + TypeScript + Vite + Tailwind + Zustand + Lucide + Motion)**:
   - Minimal dark/light theme matching exact FastDrop 2.0 tokens (`#0D0F14` / `#F6F7FB`), desktop sidebar + mobile bottom nav, Send / Receive / History / Settings + Diagnostics views, zero fake progress/radar, accessible & responsive (320px → desktop).
7. **Phase 7–10 — Platform Adapters, SQLite & Diagnostics**:
   - Windows (native file/folder pickers, drag-drop, firewall guidance, notifications).
   - Android (Kotlin SAF/Content URI bridge, Foreground Service, MulticastLock, scoped storage, notifications).
   - Linux/macOS/iOS scaffolding (explicitly marked unverified until tested on target OS).
8. **Phase 11–14 — Testing, Performance Optimization, Release Builds & Docs**:
   - Rust unit/integration/security tests, Vitest + Playwright UI tests, separate loopback vs disk vs real Wi-Fi benchmarks, Windows/Android release artifacts, and synchronized docs.

---

## 6. Prioritized Bug & Repair Backlog

| Priority | ID | Summary | Target Phase |
| :---: | :---: | :--- | :---: |
| **P0** | ENV-01 | Install Rust (`rustc`/`cargo`), JDK 17+, and `clients/desktop` npm dependencies | Pre-Phase 1 |
| **P0** | C-03 | Remove unauthenticated arbitrary file read `POST /api/upload-local` | Phase 1 / 5 |
| **P0** | C-01 / C-02 | Replace broken custom crypto & cleartext TCP with real `rustls` TLS 1.3 + authenticated SAS/fingerprint pairing | Phase 1 / 3 / 5 |
| **P0** | C-06 | Unify Tauri, CLI, and Browser Gateway onto one Rust engine; retire `server.js` & `tiny_http` duplicate | Phase 1 |
| **P0** | C-04 | Fix discovery broadcasting `127.0.0.1`; implement multi-interface UDP multicast + broadcast fallback | Phase 2 |
| **P0** | C-05 | Fix Android startup (`127.0.0.1:8080` bug), add SAF/Content-URI & Foreground Service adapters | Phase 1 / 7 |
| **P1** | H-01 | Remove hardcoded `172.20.10.2` fallback; enumerate real OS network interfaces | Phase 2 / 9 |
| **P1** | H-03 / H-06 | Implement bounded streaming, `.part` cleanup, real pause/resume/cancel, accurate progress/ETA | Phase 4 |
| **P1** | H-05 | Fix path traversal on static serving, `Content-Disposition` escaping, PIN check, download auth | Phase 3 / 5 |
| **P1** | H-04 | Replace unbounded `tiny_http` threads + `read_to_end` with `axum` body/connection limits | Phase 1 / 3 |
| **P1** | H-02 | Align Windows Firewall script ports with actual discovery & transfer ports | Phase 2 / 7 |
| **P1** | H-07 | Rebuild frontend in React + TS + Vite + Tailwind (fixing broken HTML, fake HUD, offline fonts, QR) | Phase 6 |
| **P2** | M-01 / M-02 | Quarantine unused transport stubs; add SQLite persistence for history, trusted devices, resume state | Phase 1 / 8 |
| **P2** | M-03 | Reconcile all outdated `docs/` and `PROGRESS.md` claims with verified reality | Phase 14 |

