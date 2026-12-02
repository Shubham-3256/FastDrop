# FastDrop 2.0 — Persistent Agent Context

**Last Updated:** 2026-12-02  
**Current Phase:** Phases 1–5, 8, 9 **VERIFIED**; entering **Phase 6 (React + TypeScript + Vite + Tailwind UI Redesign)**

---

## 1. Current Architecture (Verified Rust Core)
- **Rust Workspace (`Cargo.toml`)**: 16 members unified under `FastDropController` (`core/fastdrop-core`), `Tokio`, `Axum 0.8`, `Reqwest 0.12`, `Rustls 0.23`, `Socket2`, `rusqlite 0.32`, `Tracing`.
- **Tauri v2 Desktop/Mobile Host (`clients/desktop/src-tauri/src/lib.rs`)**: Exposes unified IPC commands (`get_device_info`, `pick_files`, `pick_folder`, `send_to_peer`, `accept_offer`, `reject_offer`, `pause_transfer`, `resume_transfer`, `cancel_transfer`, `get_diagnostics`, `get_gateway_status`, etc.) and emits `fastdrop://transfer-event` & `fastdrop://peers-updated`.
- **Retired Legacy Servers**: `clients/desktop/src-tauri/src/embedded_server.rs` and `server.js` removed after verifying pure-Rust HTTPS `/v1/*` and optional `BrowserGatewayServer` parity.
- **Frontend (`web-client/` -> migrating to `clients/desktop/src/`)**: Phase 6 builds React + TypeScript + Vite + Tailwind CSS + Zustand + Lucide + Motion in `clients/desktop`.

## 2. Verified Checks (Latest Run)
- `cargo fmt --all -- --check`: **PASSED** (exit 0)
- `cargo clippy --workspace --all-targets -- -D warnings`: **PASSED** (exit 0)
- `cargo test --workspace`: **PASSED** (exit 0 across all unit, integration, security, pause/resume, duplicate policy, and browser gateway tests)
- Updated `scripts/check.ps1` (WinLibs GNU toolchain fallback) & `scripts/setup_firewall.bat` (TCP `53317`, UDP `53318`, TCP `53319`).

## 3. Exact Next Actions
1. Scaffold and build the React + TypeScript + Vite + Tailwind CSS + Zustand + Lucide + Motion frontend in `clients/desktop`.
2. Update `clients/desktop/src-tauri/tauri.conf.json` (`frontendDist: "../dist"`, `beforeDevCommand`, `beforeBuildCommand`) and `capabilities/default.json`.
3. Verify frontend with `npm run build`, Vitest unit/UI tests, and Playwright responsive checks (`320px`, `360px`, `390px`, `430px`, tablet, desktop).
4. Execute Phase 7 Windows & Android builds/integrations, Phase 12 benchmarks, and Phase 13–14 release packaging & documentation.
