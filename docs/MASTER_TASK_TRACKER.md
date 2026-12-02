# FastDrop 2.0 — Master Task Tracker

**Status Legend:** `PENDING` | `IN_PROGRESS` | `IMPLEMENTED` | `VERIFIED` | `BLOCKED` | `FAILED`

---

## Phase 0 — Complete Project Audit & Baseline

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P0-01..P0-06 | Repo audit, toolchain setup, `.gitignore`, baseline Git commit | P0 | None | **VERIFIED** | Completed 2026-12-02 |

## Phase 1–5 — Architecture, Discovery, Protocol, Transfer Engine & Security

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P1-01..P1-04 | Unified Rust engine (`fastdrop-core`), Tauri IPC consolidation, retire `embedded_server.rs` & `server.js` | P0 | P0-06 | **VERIFIED** | Axum `BrowserGatewayServer` tested via HTTP test |
| P2-01..P2-04 | Multi-interface UDP multicast/broadcast (`224.0.0.167:53318`), `if-addrs` interface detection, TTL pruning, `setup_firewall.bat` | P0 | P1-02 | **VERIFIED** | Loopback/unit tested (`3/3` discovery tests) |
| P3-01..P4-04 | `/v1/*` HTTPS protocol, transfer state machine, `.part` streaming, Pause/`X-Offset` Resume, duplicate policies, zero-byte & Unicode | P0 | P1-02 | **VERIFIED** | `fastdrop-transfer` (`5/5`) & `fastdrop-core` integration suites pass |
| P5-01..P5-03 | Remove `/api/upload-local`, TLS 1.3 ECDSA P-256 pinning, SAS pairing, bearer auth middleware, rate limits, path/hash guards | P0 | P3-01 | **VERIFIED** | `security_*` & `path_traversal_fuzz_test` pass |

## Phase 6 — UI/UX Redesign (React + TS + Vite + Tailwind)

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P6-01 | Scaffold React + TypeScript + Vite + Tailwind + Zustand + Lucide + Motion app | P0 | P0-06 | **VERIFIED** | Retired legacy `web-client/` |
| P6-02 | FastDrop 2.0 dark/light theme tokens, desktop sidebar & mobile bottom nav | P0 | P6-01 | **VERIFIED** | Playwright passed across 320px..1280px viewports |
| P6-03 | Send, Receive, History, Settings, Diagnostics, QR scanner, Incoming Offer modal, Active Transfer banner | P0 | P6-01, P1-03 | **VERIFIED** | Vitest (`2/2`) + `tsc -b && vite build` pass |

## Phase 7–10 — Platform Adapters, SQLite & Diagnostics

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P7-01 | Windows desktop + CLI release builds & firewall script | P0 | P1-03 | **VERIFIED** | Built `fastdrop-desktop.exe` & `fastdrop-cli.exe` |
| P7-02 | Android Kotlin adapter (`MulticastLock`, SAF URI staging bridge, `FastDropTransferService`, permissions) & APK build | P0 | P0-06, P1-03 | **IMPLEMENTED** | Built `app-universal-debug.apk`; physical phone runtime unverified (`adb devices` empty) |
| P7-03 | Linux/macOS/iOS structural adapters | P2 | P1-03 | **IMPLEMENTED** | Unverified on non-Windows hardware |
| P8-01..P9-01 | SQLite schema/CRUD + Network & Storage Diagnostics | P1 | P1-02 | **VERIFIED** | Unit tested & verified via `fastdrop-cli diagnostics` |

## Phase 11–14 — Testing, Optimization, Release & Docs

| ID | Task | Priority | Dependencies | Status | Blocker / Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| P11-01 | Rust `fmt`/`clippy`/`test`, Vitest, Playwright responsive checks | P0 | P1–P9 | **VERIFIED** | `scripts/check.ps1` + Vite + Playwright exit 0 |
| P11-02 | Real-device Windows ↔ Windows / Windows ↔ Android Wi-Fi verification | P0 | P7-01, P7-02 | **BLOCKED** | Awaiting physical second device / Android phone |
| P12-01 | Loopback HTTPS/TLS CLI benchmark | P1 | P11-01 | **VERIFIED** | `50 MB in 0.192s = 259.79 MB/s`; real Wi-Fi benchmark pending hardware |
| P13-01..P14-01 | Release artifact hashes + complete `docs/*.md`, `README.md`, `PROGRESS.md` | P0 | P11-01 | **VERIFIED** | All docs updated accurately with verified outputs |
