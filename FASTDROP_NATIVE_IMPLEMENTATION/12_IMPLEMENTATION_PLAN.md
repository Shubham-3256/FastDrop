# 12 — STEP-BY-STEP IMPLEMENTATION PLAN

**Target:** FastDrop Native Offline Wireless File-Transfer Application  
**Audit Date:** October 2026  
**Auditor:** Primary Engineering Agent (Antigravity)  
**Status:** Implementation Roadmap Approved  

---

## 1. Guiding Engineering Rules

In accordance with Sections 42, 43, and 44 of the project prompt:
1. **Strict Phased Progression:**
   $$\text{IMPLEMENT} \longrightarrow \text{BUILD} \longrightarrow \text{TEST} \longrightarrow \text{FIX} \longrightarrow \text{RETEST} \longrightarrow \text{DOCUMENT}$$
2. **Never Stack Untested Changes:** Each phase must pass all workspace tests before moving to the next.
3. **Preserve Existing Architecture:** Do not rewrite working Rust crates; surgically fix identified defects.
4. **Never Break Working Code:** Maintain backwards-compatibility for existing tests.
5. **No Fake Functionality:** UI states must derive from real engine operations.

---

## 2. Phase-by-Phase Roadmap

### PHASE 0: Engineering Audit & Architectural Definition
- **Goal:** Comprehensive audit of current state, components, transports, security, storage, and gaps.
- **Deliverables:** Creation of `FASTDROP_NATIVE_IMPLEMENTATION/00_CURRENT_STATE.md` through `15_FINAL_VALIDATION.md`.
- **Status:** **COMPLETE.**

---

### PHASE 1: Rust Core Stabilization & Critical Defect Remediation
- **Goal:** Fix in-memory buffering, multi-file chunk routing, and verification memory bugs in core crates.
- **Tasks:**
  1. **Update `fastdrop-protocol`:**
     - Add `file_index: u32` to `ChunkDescriptor`.
     - Update `ChunkDescriptor::validate()` to ensure chunk bounds apply to the target file.
  2. **Refactor `fastdrop-transfer` for Streaming IO:**
     - Replace `payload_files: Vec<Vec<u8>>` in `SenderSession` with path-based on-demand file streaming.
     - Implement `add_file_path(relative_path, source_path)` that reads metadata and computes hash without loading entire file into memory.
     - Slices chunks by reading directly from `fs::File` with buffered seeking.
  3. **Fix Multi-File Routing in `ReceiverSession`:**
     - Remove `let file_idx = 0;` hardcode. Use `desc.file_index` to route chunks to the correct `manifest.files[desc.file_index]`.
  4. **Fix Streaming Readback Verification:**
     - In `ReceiverSession`, replace `self.writer.read_file(&safe_path)?` with `compute_reader_sha256(&mut fs::File::open(&final_path)?)`.
  5. **Verification:**
     - Run `cargo fmt`, `cargo clippy`, and `cargo test --workspace`.
     - Ensure all 33 existing tests pass + new multi-file streaming tests pass.

---

### PHASE 2: Discovery & Background Network Runtime
- **Goal:** Transform static discovery sockets into an active background daemon.
- **Tasks:**
  1. **Background Broadcaster:**
     - Implement `DiscoveryBroadcaster` thread that sends `DiscoveryBeacon` packets to `255.255.255.255:42425` every 2.5 seconds when discovery is active.
  2. **Background Listener:**
     - Implement `DiscoveryListener` thread that listens on UDP `0.0.0.0:42425`, decodes beacons, updates `PeerRegistry`, prunes stale peers (TTL 30s), and dispatches peer events over channels.
  3. **Local IP Address Enumeration:**
     - Collect available non-loopback local network IP addresses to include in beacons.
  4. **Verification:**
     - Integration test: two concurrent discovery instances discovering each other over UDP loopback.

---

### PHASE 3: Application Controller Layer (`fastdrop-app`)
- **Goal:** Create high-level orchestrator connecting UI, state machine, discovery, pairing, and TCP transfer.
- **Tasks:**
  1. Create `core/fastdrop-app` crate in the workspace.
  2. Implement `FastDropController`:
     - Holds `EngineConfig`, `PeerRegistry`, `MetricsCollector`.
     - Exposes synchronous and asynchronous lifecycle methods:
       - `start_discovery()` / `stop_discovery()`
       - `start_receiver(port)` / `stop_receiver()`
       - `connect_peer(peer_addr)`
       - `initiate_pairing()` / `confirm_pairing()` / `reject_pairing()`
       - `start_transfer(file_paths)`
       - `pause_transfer()` / `resume_transfer()` / `cancel_transfer()`
       - `get_transfer_snapshot()` / `get_diagnostics()`
  3. Implement event broadcaster for UI subscriptions (Progress, Speed MB/s, ETA, State changes).
  4. **Verification:**
     - Integration test driving a complete transfer programmatically through the controller.

---

### PHASE 4: Headless CLI Executable (`fastdrop-cli`)
- **Goal:** Standalone binary for command-line transfers, automated CI tests, and performance benchmarks.
- **Tasks:**
  1. Create CLI binary in workspace (`fastdrop-cli`).
  2. Commands:
     - `fastdrop-cli receive --port 42426 --dir ./downloads`
     - `fastdrop-cli send --peer <ip:port> --files <path1> <path2>`
     - `fastdrop-cli discover`
  3. **Verification:**
     - Automated test: Run sender CLI and receiver CLI in separate threads transferring a 100 MB test file.

---

### PHASE 5: Native Desktop Application (Tauri Integration)
- **Goal:** Native desktop application running FastDrop with zero `server.js` or external browser requirement.
- **Tasks:**
  1. Initialize Tauri in `clients/desktop`.
  2. Wire `web-client/index.html` and `styles.css` as the frontend assets.
  3. Update `web-client/app.js` to detect Tauri environment:
     - If `window.__TAURI__` is present, route actions to `window.__TAURI__.core.invoke()`.
     - Listen to native events (`transfer_progress`, `peer_discovered`, `pairing_requested`).
  4. Implement native file/folder selector dialog (`tauri-plugin-dialog`) so selected files pass real filesystem paths to the Rust engine.
  5. Connect pause, resume, and cancel buttons to real controller methods.
  6. **Verification:**
     - Build and run native desktop application. Verify discovery, pairing, and file transfer.

---

### PHASE 6: End-to-End Stress, Resume & Offline Validation
- **Goal:** Validate resilience, large file streaming, and network failure recovery.
- **Tasks:**
  1. **Multi-File & Folder Test:** Transfer directory containing 50+ files in nested folders. Verify relative folder hierarchy.
  2. **Large File Streaming Test:** Transfer 1 GB and 4 GB files. Verify memory usage stays $< 50\text{ MB}$.
  3. **Interruption & Resume Test:** Abruptly terminate connection halfway, reconnect, verify resumed transfer skips already completed chunks.
  4. **Mandatory Offline Test:** Disable Internet on host machine. Verify FastDrop operates seamlessly over local Wi-Fi / Hotspot.

---

### PHASE 7: Final Documentation & Production Handoff
- **Goal:** Document final state, performance metrics, security audit, and migration notes.
- **Deliverables:**
  - `FINAL_STATUS.md`
  - `ARCHITECTURE_FINAL.md`
  - `PLATFORM_SUPPORT_FINAL.md`
  - `TEST_RESULTS_FINAL.md`
  - `PERFORMANCE_RESULTS.md`
  - `SECURITY_AUDIT_FINAL.md`
  - `KNOWN_LIMITATIONS.md`
  - `MIGRATION_NOTES.md`
