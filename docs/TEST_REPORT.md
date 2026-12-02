# FastDrop 2.0 — Test Report

**Verification Date:** 2026-12-02  
**Host OS:** Windows (`x86_64`)  

---

## 1. Automated Rust Verification (`scripts/check.ps1`)

Executed `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets -- -D warnings`, and `cargo test --workspace` — **ALL PASSED (exit code 0)**:

| Crate / Integration Suite | Passed | Key Coverage Verified |
| :--- | :---: | :--- |
| `fastdrop-core` (unit tests) | 2 | SQLite schema migrations & CRUD persistence; `FastDropController` startup, HTTPS transfer, diagnostics |
| `fastdrop-core` (`end_to_end_transfer_test`) | 1 | Dual-controller HTTPS-over-TLS transfer (`movies/holiday.mp4`) with SHA-256 verification |
| `fastdrop-core` (`failure_recovery_test`) | 4 | Chunk bitmap gap detection, offer validation rejection, hash corruption detection, offer rejection flow |
| `fastdrop-core` (`path_traversal_fuzz_test`) | 2 | Path traversal & drive prefix matrix; TLS fingerprint pinning rejection on mismatched certificate |
| `fastdrop-core` (`throughput_benchmark_test`) | 1 | High-throughput storage chunk streaming benchmark |
| `fastdrop-crypto` | 3 | ECDSA P-256 identity generation, HMAC SAS parity, pinned verifier accept/reject, session token expiry & rate limiter |
| `fastdrop-discovery` | 3 | Real OS IPv4 enumeration (`if-addrs`), deduplication by source IP, UDP multicast/broadcast announcement exchange |
| `fastdrop-observability` | 2 | Throughput Mbps math, bounded metrics/log ring buffer |
| `fastdrop-protocol` | 2 | Transfer state machine transitions, offer file totals & SHA-256 validation |
| `fastdrop-scheduler` | 1 | Multi-receiver scheduling state & independent progress tracking |
| `fastdrop-session` | 1 | Session SAS pairing flow |
| `fastdrop-storage` | 3 | Relative path sanitization, `.part` atomic writer, duplicate filename policy (`keep_both`/`replace`/`skip`) & free space inspection |
| `fastdrop-transfer` | 5 | Pinned HTTPS transfer (`hello.txt` + Unicode `nested/日本語.bin`), zero-byte + duplicate policies, mid-stream Pause & `X-Offset` Resume over HTTPS, security checks (`401` unauth before JSON parse, `400` traversal, `413` oversized body, `422` hash mismatch + `.part` cleanup, `429` pair rate limit), and `BrowserGatewayServer` token enforcement & upload/download safety |
| `fastdrop-transport-*` (`tcp`, `quic`, `http-fallback`, `wifi-aware`, `wifi-direct`) | 6 | Experimental transport capabilities & TCP loopback frame exchange |

---

## 2. Frontend & UI Verification (`clients/desktop`)

- **Vitest + React Testing Library (`npm test`)**: **2 / 2 passed**
  - Byte formatting & QR payload URI parsing (`fastdrop://pair?...` and bare `IP:port`).
  - Honest empty device state, manual IP probing, `sendToPeer` IPC dispatch, `IncomingOfferModal` accept flow, and view switching (`Send`, `Receive`, `History`, `Settings`).
- **TypeScript & Vite Production Build (`npm run build`)**: **Passed** (`tsc -b && vite build`).
- **Playwright Responsive Layout & Theme Audit (`check_responsive.mjs`)**: **Passed** across 16 viewport × theme combinations (`320x640`, `360x740`, `390x844`, `430x932`, `667x375` landscape, `768x1024` tablet, `840x620` small desktop, `1440x900` large desktop) in both Dark (`#0A0A0A`) and Light (`#FFFFFF`) themes across all 4 tabs (`Send`, `Receive`, `History`, `Settings`), verifying local `Tiny5 Duo` font loading (`document.fonts.check`), zero horizontal overflow, and zero console errors.

---

## 3. Release & Mobile Build Verification

- **`fastdrop-cli.exe`** (`cargo build --release -p fastdrop-cli`): **Built & Verified** (`fastdrop-cli.exe diagnostics` and `fastdrop-cli.exe benchmark` executed).
- **`fastdrop-desktop.exe`** (`cargo build --release -p fastdrop-desktop`): **Built** (with embedded `clients/desktop/dist`).
- **Android APK** (`npx tauri android build --apk --target aarch64 --debug`): **Built** (`app-universal-debug.apk`).

---

## 4. Scope Not Yet Tested on Physical Second Hardware

- Live two-device Wi-Fi / Mobile Hotspot transfers (**Windows ↔ Windows** and **Windows ↔ Android**), physical Android camera QR scanning, Android SAF picker UX, and Linux/macOS/iOS builds require separate physical target devices (`adb devices` returned 0 attached devices during this session).

