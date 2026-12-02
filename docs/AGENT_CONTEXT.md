# FastDrop 2.0 — Persistent Agent Context

**Last Updated:** 2026-12-02  
**Current Phase:** Phase 0 (Complete Audit) — **Completed; Phase 1 blocked on missing Rust/JDK/npm toolchains**

---

## 1. Current Architecture (Observed Reality)
- **Rust Workspace (`Cargo.toml`)**: 16 members (`core/fastdrop-*`, `transports/fastdrop-transport-*`, `clients/fastdrop-cli`, `clients/desktop/src-tauri`). Note: 4 of 5 transport crates are capability stubs.
- **Tauri App (`clients/desktop/src-tauri/src/lib.rs`)**: Registers `FastDropController` commands AND starts a duplicate `tiny_http` server (`embedded_server.rs`) on `:8080` (desktop only; disabled on Android).
- **Node.js Server (`server.js`)**: Zero-dependency HTTP/SSE daemon on `:8080` duplicating `embedded_server.rs`.
- **Frontend (`web-client/`)**: Vanilla HTML/CSS/JS bundled by `build-frontend.js`. Currently bypasses Rust `FastDropController` and talks to `http://127.0.0.1:8080` via `fetch`/`EventSource`/`XMLHttpRequest`.

## 2. Completed Work
- **Phase 0 Audit**:
  - Inspected full repository, Rust crates, Tauri bridge, Android manifest/Gradle/Kotlin, `embedded_server.rs`, `server.js`, `web-client/src/js/*`, tests, CI, and docs.
  - Verified `node -c` on `server.js`, `web-client/app.js`, and `build-frontend.js` (exit 0).
  - Executed `server.js` + `tests/integration/e2e_integration_suite.js` (HTTP smoke pass; does not cover native P2P, encryption, or Android).
  - Created `docs/FASTDrop_2_AUDIT.md`, `docs/MASTER_TASK_TRACKER.md`, and `docs/AGENT_CONTEXT.md`.

## 3. Important Engineering Decisions
1. **Target Core**: Consolidate on one Rust async engine (`Tokio`, `Axum`, `Reqwest`, `Rustls`, `Socket2`, `Tracing`, `rusqlite`) used by Tauri (Windows/Android/desktop) and CLI, with HTTPS over TCP + TLS 1.3 as primary transfer transport.
2. **Security First**: Immediately eliminate `POST /api/upload-local` arbitrary file read, replace broken custom crypto in `fastdrop-crypto`, and remove misleading `"AEAD Encrypted"` / `"E2EE"` UI labels until real TLS + SAS authentication is active.
3. **Frontend Migration**: Migrate `web-client/` to React + TypeScript + Vite + Tailwind + Zustand + Lucide + Motion using the exact FastDrop 2.0 color tokens (`#0D0F14` dark / `#F6F7FB` light).
4. **No Fake Status**: Never mark any task `VERIFIED` without executing real compiler/test/device checks.

## 4. Known Blockers & Critical Issues
- **TOOLCHAIN BLOCKER (External)**:
  - `rustc` / `cargo` not installed or not on `PATH` / `$USERPROFILE\.cargo\bin`.
  - `java` / JDK not installed (`C:\Program Files\Android\Android Studio\jbr\bin\java.exe` missing).
  - `clients/desktop/node_modules` (`@tauri-apps/cli`) not installed.
- **Git Checkpoint**: `master` has `No commits yet`; `user.name`/`user.email` unset; `.gitignore` needs `uploads/`, `*.apk`, `*.exe` reviewed before creating the baseline commit.
- **Confirmed Critical Code Defects**: See `docs/FASTDrop_2_AUDIT.md` (C-01 through C-07, H-01 through H-07).

## 5. Last Executed Checks
- `scripts/check.ps1` -> **FAILED** (`cargo` not installed).
- `node -c server.js`, `node -c web-client\app.js`, `node -c build-frontend.js` -> **PASSED**.
- `node server.js` + `node tests/integration/e2e_integration_suite.js` -> **PASSED** (Node HTTP smoke only).

## 6. Exact Next Action
1. Request user installation/permission to install **Rust (`rustup` stable + `clippy` + `rustfmt`)**, **JDK 17+**, and run **`npm install` in `clients/desktop`** (plus confirm Git `user.name`/`user.email` and `.gitignore` exclusions for a clean baseline rollback commit).
2. Once `cargo` is available, run baseline `cargo metadata`, `cargo check --workspace`, `cargo clippy --workspace --all-targets -- -D warnings`, and `cargo test --workspace` to record exact Rust baseline, then begin **Phase 1 (Unified Rust Architecture)**.

