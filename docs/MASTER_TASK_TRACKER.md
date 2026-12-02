# FastDrop 2.0 — Master Task Tracker

**Status Legend:** `PENDING` | `IN_PROGRESS` | `IMPLEMENTED` | `VERIFIED` | `BLOCKED` | `FAILED`

---

## Phase 0 — Complete Project Audit & Baseline

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P0-01 | Inspect repository structure, crates, Tauri, Android, Node.js, frontend, tests | P0 | None | **VERIFIED** | Completed 2026-12-02 |
| P0-02 | Check toolchain environment (`rustc`, `cargo`, `node`, `java`, Android SDK/NDK, Tauri) | P0 | None | **VERIFIED** | `rustc`/`cargo`, `java`/JDK, and `clients/desktop/node_modules` are **missing** |
| P0-03 | Run baseline checks (`node -c`, `server.js` E2E, `check.ps1`, `git status`) | P0 | P0-02 | **VERIFIED** | JS syntax & `server.js` HTTP smoke pass; `check.ps1` blocked on missing `cargo` |
| P0-04 | Create `docs/FASTDrop_2_AUDIT.md`, `docs/MASTER_TASK_TRACKER.md`, `docs/AGENT_CONTEXT.md` | P0 | P0-01..P0-03 | **VERIFIED** | Written 2026-12-02 |
| P0-05 | Create safe Git baseline checkpoint | P0 | User confirmation / `.gitignore` update | **BLOCKED** | `git user.name`/`user.email` unset; `FastDrop.apk` (273 MB) & `uploads/` untracked |
| P0-06 | Install missing toolchains (`rustup`/`cargo`, JDK 17+, `@tauri-apps/cli`) | P0 | User permission / network access | **BLOCKED** | Required before Phase 1 compilation & verification |

---

## Phase 1 — Architecture Consolidation

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P1-01 | Add `tokio`, `axum`, `reqwest`, `rustls`, `socket2`, `tracing`, `rusqlite` workspace deps | P0 | P0-06 | **BLOCKED** | Needs `cargo` to resolve/compile |
| P1-02 | Unify core engine (`fastdrop-core`, `fastdrop-network`, `fastdrop-protocol`, `fastdrop-security`, `fastdrop-transfer`, `fastdrop-storage`, `fastdrop-platform`) | P0 | P1-01 | **PENDING** | Quarantine stub transports |
| P1-03 | Consolidate Tauri IPC commands & events with unified Rust engine (Windows + Android) | P0 | P1-02 | **PENDING** | Remove `embedded_server` `tiny_http` duplication |
| P1-04 | Retire `server.js` after Rust Axum HTTP/browser-gateway parity is verified | P1 | P1-03 | **PENDING** | Do not delete until verified |

---

## Phase 2 — Networking & Device Discovery

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P2-01 | Multi-interface UDP multicast + broadcast fallback via `socket2` | P0 | P1-02 | **PENDING** | Fix `127.0.0.1` beacon defect (C-04) |
| P2-02 | Real OS network interface enumeration & network-change restart | P0 | P2-01 | **PENDING** | Remove fake `172.20.10.2` fallback (H-01) |
| P2-03 | Device deduplication, TTL pruning, manual IP, QR connection | P0 | P2-01 | **PENDING** | |
| P2-04 | Align Windows firewall rules & port diagnostics | P1 | P2-01 | **PENDING** | Fix UDP 42424 vs 42425 mismatch (H-02) |

---

## Phase 3 & 4 — Protocol & File Transfer Engine

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P3-01 | Define versioned HTTPS-over-TCP `/v1/*` protocol (`docs/PROTOCOL.md`) | P0 | P1-02 | **PENDING** | `/v1/device/info`, `/v1/pair`, `/v1/transfer/*` |
| P4-01 | Centralized transfer state machine (`IDLE`..`COMPLETED`/`FAILED`/`CANCELLED`/`REJECTED`) | P0 | P3-01 | **PENDING** | |
| P4-02 | Bounded-memory streaming, `.part` partial files, disk space check, duplicate handling | P0 | P4-01 | **PENDING** | Fix unchecked writes & backpressure (H-03) |
| P4-03 | Real pause, resume (SQLite checkpoints), cancel, retry, SHA-256 verification | P0 | P4-01 | **PENDING** | |
| P4-04 | Single, multi-file, recursive folder, zero-byte, Unicode filename support | P0 | P4-02 | **PENDING** | |

---

## Phase 5 — Security & Privacy

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P5-01 | Remove `/api/upload-local` arbitrary file read vulnerability | P0 | P1-03 | **PENDING** | Defect C-03 |
| P5-02 | Implement TLS 1.3 (`rustls`) + persistent device identity + SAS / cert fingerprint auth | P0 | P3-01 | **PENDING** | Replace broken `fastdrop-crypto` (C-01/C-02) |
| P5-03 | Rate limits, connection/body limits, replay protection, strict path/symlink safety | P1 | P5-02 | **PENDING** | Fix H-04, H-05 |

---

## Phase 6 — UI/UX Redesign (React + TS + Vite + Tailwind)

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P6-01 | Scaffold React + TypeScript + Vite + Tailwind + Zustand + Lucide + Motion app | P0 | P0-06 | **PENDING** | Remove offline Google Fonts & fake HUD |
| P6-02 | Implement FastDrop 2.0 dark/light theme tokens, desktop sidebar & mobile bottom nav | P0 | P6-01 | **PENDING** | 320px to large desktop responsive |
| P6-03 | Implement Send, Receive, History, Settings, Diagnostics, and real-time Transfer views | P0 | P6-01, P1-03 | **PENDING** | Real engine events only |

---

## Phase 7–10 — Platform Adapters, SQLite & Diagnostics

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P7-01 | Windows adapter (native file/folder pickers, drag-drop, firewall guidance) | P0 | P1-03 | **PENDING** | |
| P7-02 | Android Kotlin adapter (SAF/Content URI, Foreground Service, MulticastLock, notifications) | P0 | P0-06, P1-03 | **PENDING** | Needs JDK + Android device |
| P7-03 | Linux/macOS/iOS structural adapters (marked unverified until tested on hardware) | P2 | P1-03 | **PENDING** | |
| P8-01 | SQLite schema & migrations (`devices`, `trusted_devices`, `transfers`, `transfer_files`, `resume_checkpoints`, `settings`) | P1 | P1-02 | **PENDING** | |
| P9-01 | Real Network Diagnostics module & sanitized diagnostic export | P1 | P2-02 | **PENDING** | |

---

## Phase 11–14 — Testing, Optimization, Release & Docs

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P11-01 | Rust unit, integration, security fuzz tests; Vitest + Playwright UI tests | P0 | P1–P9 | **PENDING** | |
| P11-02 | Real-device Windows ↔ Windows and Windows ↔ Android verification | P0 | P7-01, P7-02 | **PENDING** | Requires physical Android device |
| P12-01 | Separate loopback, disk, wired, and real Wi-Fi benchmarks & optimization | P1 | P11-01 | **PENDING** | |
| P13-01 | Reproducible Windows `.exe`/installer & Android `.apk` release builds + checksums | P0 | P11-02 | **PENDING** | |
| P14-01 | Complete and reconcile all `docs/*.md`, `README.md`, `PROGRESS.md` | P1 | P13-01 | **PENDING** | |

