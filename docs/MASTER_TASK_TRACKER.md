# FastDrop 2.0 — Master Task Tracker

**Status Legend:** `PENDING` | `IN_PROGRESS` | `IMPLEMENTED` | `VERIFIED` | `BLOCKED` | `FAILED`

---

## Phase 0 — Complete Project Audit & Baseline

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P0-01 | Inspect repository structure, crates, Tauri, Android, Node.js, frontend, tests | P0 | None | **VERIFIED** | Completed 2026-12-02 |
| P0-02 | Check toolchain environment (`rustc`, `cargo`, `node`, `java`, Android SDK/NDK, Tauri) | P0 | None | **VERIFIED** | Installed Rust 1.100.1 (`stable-x86_64-pc-windows-gnu` + WinLibs), Temurin JDK 17.0.21, `@tauri-apps/cli` |
| P0-03 | Run baseline checks (`node -c`, `server.js` E2E, `check.ps1`, `git status`) | P0 | P0-02 | **VERIFIED** | Baseline recorded before Phase 1 migration |
| P0-04 | Create `docs/FASTDrop_2_AUDIT.md`, `docs/MASTER_TASK_TRACKER.md`, `docs/AGENT_CONTEXT.md` | P0 | P0-01..P0-03 | **VERIFIED** | Written and tracked continuously |
| P0-05 | Create safe Git baseline checkpoint | P0 | `.gitignore` | **VERIFIED** | Committed baseline checkpoint on `master` |
| P0-06 | Install missing toolchains (`rustup`/`cargo`, JDK 17+, `@tauri-apps/cli`) | P0 | User permission | **VERIFIED** | Installed & verified working |

---

## Phase 1 — Architecture Consolidation

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P1-01 | Add `tokio`, `axum`, `reqwest`, `rustls`, `socket2`, `tracing`, `rusqlite` workspace deps | P0 | P0-06 | **VERIFIED** | Root `Cargo.toml` v0.2.0 (`cargo fetch` + clippy pass) |
| P1-02 | Unify core engine (`fastdrop-core`, `fastdrop-protocol`, `fastdrop-crypto`, `fastdrop-storage`, `fastdrop-discovery`, `fastdrop-transfer`, `fastdrop-observability`, `fastdrop-session`) | P0 | P1-01 | **VERIFIED** | `cargo clippy --workspace --all-targets -- -D warnings` & `cargo test --workspace` exit 0 |
| P1-03 | Consolidate Tauri IPC commands & events with unified Rust engine (`clients/desktop/src-tauri`) | P0 | P1-02 | **VERIFIED** | Replaced `tiny_http` `embedded_server.rs` with `FastDropController` + Tauri push events |
| P1-04 | Retire `server.js` after Rust Axum HTTP/browser-gateway parity is verified | P1 | P1-03 | **VERIFIED** | `BrowserGatewayServer` in `fastdrop-transfer` tested via HTTP integration test; `server.js` & `embedded_server.rs` removed |

---

## Phase 2 — Networking & Device Discovery

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P2-01 | Multi-interface UDP multicast (`224.0.0.167:53318`) + broadcast fallback via `socket2` | P0 | P1-02 | **VERIFIED** | Loopback/unit tested (`3/3` discovery tests pass); fixes `127.0.0.1` beacon defect |
| P2-02 | Real OS network interface enumeration via `if-addrs` (`detect_active_interfaces`) | P0 | P2-01 | **VERIFIED** | Removed fake `172.20.10.2` fallback |
| P2-03 | Device deduplication, TTL pruning, manual IP probe (`probe_peer_device`), QR pairing | P0 | P2-01 | **VERIFIED** | Protocol & core controller verified |
| P2-04 | Align Windows firewall rules (`scripts/setup_firewall.bat`) & port diagnostics | P1 | P2-01 | **VERIFIED** | Updated to TCP `53317`, UDP `53318`, TCP `53319` |

---

## Phase 3 & 4 — Protocol & File Transfer Engine

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P3-01 | Define versioned HTTPS-over-TCP `/v1/*` protocol (`docs/PROTOCOL.md`) | P0 | P1-02 | **VERIFIED** | `/v1/device/info`, `/v1/pair`, `/v1/transfer/*` |
| P4-01 | Centralized transfer state machine (`Idle`..`Completed`/`Failed`/`Cancelled`/`Rejected`) | P0 | P3-01 | **VERIFIED** | Verified in `fastdrop-protocol` & `fastdrop-core` |
| P4-02 | Bounded-memory `ReaderStream` streaming, `.part` partial files, disk space check, duplicate handling (`KeepBoth`/`Replace`/`Skip`) | P0 | P4-01 | **VERIFIED** | Verified in `fastdrop-transfer` integration tests |
| P4-03 | Real pause, resume (`X-Offset` + `/resume`), cancel, SHA-256 verification | P0 | P4-01 | **VERIFIED** | Verified by `pause_and_resume_over_https_completes_with_verified_sha256` |
| P4-04 | Single, multi-file, recursive folder, zero-byte, Unicode filename support | P0 | P4-02 | **VERIFIED** | Verified across `fastdrop-transfer` & `fastdrop-core` E2E tests |

---

## Phase 5 — Security & Privacy

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P5-01 | Remove `/api/upload-local` arbitrary file read vulnerability | P0 | P1-03 | **VERIFIED** | Eliminated completely; `BrowserGatewayServer` serves only explicitly staged queue items |
| P5-02 | Implement TLS 1.3 (`rustls` + `rcgen` ECDSA P-256) + pinned cert fingerprint + HMAC SAS pairing | P0 | P3-01 | **VERIFIED** | Verified by `fastdrop-crypto` & TLS pinning tests |
| P5-03 | Bearer auth middleware (`401`), rate limiting (`429`), body limits (`413`), SHA-256 mismatch cleanup (`422`), strict path/symlink traversal safety (`400`) | P1 | P5-02 | **VERIFIED** | Verified by `security_rejects_unauthorized_oversized_traversal_hash_mismatch_and_rate_limit` & `path_traversal_fuzz_test` |

---

## Phase 6 — UI/UX Redesign (React + TS + Vite + Tailwind)

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P6-01 | Scaffold React + TypeScript + Vite + Tailwind + Zustand + Lucide + Motion app | P0 | P0-06 | **IN_PROGRESS** | Starting now |
| P6-02 | Implement FastDrop 2.0 dark/light theme tokens, desktop sidebar & mobile bottom nav | P0 | P6-01 | **PENDING** | 320px to large desktop responsive |
| P6-03 | Implement Send, Receive, History, Settings, Diagnostics, and real-time Transfer views | P0 | P6-01, P1-03 | **PENDING** | Real engine events only |

---

## Phase 7–10 — Platform Adapters, SQLite & Diagnostics

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P7-01 | Windows adapter (native file/folder pickers, drag-drop, firewall script) | P0 | P1-03 | **IMPLEMENTED** | Rust/Tauri commands verified; desktop release build next |
| P7-02 | Android Kotlin adapter (SAF/Content URI, Foreground Service, MulticastLock, notifications) | P0 | P0-06, P1-03 | **PENDING** | Needs `aarch64-linux-android` target + APK build |
| P7-03 | Linux/macOS/iOS structural adapters (marked unverified until tested on hardware) | P2 | P1-03 | **IMPLEMENTED** | Target stubs present; unverified on non-Windows hardware |
| P8-01 | SQLite schema & migrations (`devices`, `trusted_devices`, `transfers`, `transfer_files`, `resume_checkpoints`, `settings`) | P1 | P1-02 | **VERIFIED** | `fastdrop-core::db` CRUD tests passing |
| P9-01 | Real Network Diagnostics module & sanitized diagnostic export | P1 | P2-02 | **VERIFIED** | `diagnostics_report()` tested in `fastdrop-core` |

---

## Phase 11–14 — Testing, Optimization, Release & Docs

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P11-01 | Rust unit, integration, security fuzz tests; Vitest + Playwright UI tests | P0 | P1–P9 | **IN_PROGRESS** | Rust workspace suite passing; Vitest & Playwright follow Phase 6 |
| P11-02 | Real-device Windows ↔ Windows and Windows ↔ Android verification | P0 | P7-01, P7-02 | **PENDING** | Check `adb devices` availability during Phase 7 |
| P12-01 | Separate loopback, disk, wired, and real Wi-Fi benchmarks & optimization | P1 | P11-01 | **PENDING** | |
| P13-01 | Reproducible Windows `.exe` & Android `.apk` release builds + checksums | P0 | P11-02 | **PENDING** | |
| P14-01 | Complete and reconcile all `docs/*.md`, `README.md`, `PROGRESS.md` | P1 | P13-01 | **PENDING** | |
