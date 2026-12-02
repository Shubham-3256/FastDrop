# 09 — NATIVE UI ARCHITECTURE & INTEGRATION PLAN

**Target:** FastDrop Native Offline Wireless File-Transfer Application  
**Audit Date:** October 2026  
**Auditor:** Primary Engineering Agent (Antigravity)  
**Status:** Native UI Framework Evaluated & Selected  

---

## 1. Requirements for Native UI

In accordance with Section 6, 26, and 47 of the project prompt:
1. **Preserve Visual Identity:** The application must retain its distinctive high-contrast dark cyberpunk / SHAREit-inspired aesthetic (`web-client/styles.css` and `index.html`).
2. **Native Standalone Executable:** Must run as an installed desktop or mobile application without requiring the user to open a web browser.
3. **Decoupled from `server.js`:** The UI must communicate directly with the Rust core via native In-Process IPC, with zero HTTP server, REST polling, or SSE event overhead.
4. **Direct Filesystem Path Hand-Off:** Selecting 50 GB of files in the UI must pass only file paths to the Rust core, allowing the native Rust engine to stream chunks from disk without JavaScript memory limits.
5. **Cross-Platform Target:** Windows (primary priority), Android, macOS, Linux, and iOS.

---

## 2. Evaluation of Native Framework Options

| Criteria | Option A: Tauri v2 | Option B: Pure Rust UI (egui / Slint) | Option C: Multi-Repo Platform Native |
| :--- | :--- | :--- | :--- |
| **Existing Code Reuse** | **95%** (Reuses `styles.css` & `index.html`) | **0%** (Must rewrite entire UI from scratch) | **0%** (3 separate UI rewrites) |
| **Aesthetic Quality** | **Pristine** (CSS glows, radars, animations) | Limited (Canvas/Widget limitations) | High (Native components) |
| **IPC to Rust Core** | **Direct In-Memory IPC** (`invoke` / `emit`) | Direct in-memory | JNI / C-FFI / Swift Bridge |
| **Memory Footprint** | Lightweight (~40–60 MB RAM via WebView2) | Ultra-light (~20–30 MB RAM) | Native (~30 MB RAM) |
| **Cross-Platform Reach** | Windows, macOS, Linux, Android, iOS | Desktop strong; Mobile complex | Fragmented across 3 languages |
| **Implementation Risk** | **Low** | **Very High** (Weeks of UI recreation) | **Critical** (High maintenance) |

### Framework Selection Verdict:
**Tauri v2** is the unambiguous architectural choice. It allows FastDrop to retain its stunning cyberpunk interface while anchoring it directly into a high-performance, native Rust core transfer engine with zero Node.js dependencies.

In addition, a headless **FastDrop Native CLI (`fastdrop-cli`)** will be provided for automated headless integration testing and server-less headless transfers.

---

## 3. Native UI IPC Contract (`fastdrop-app`)

Instead of making HTTP requests to `http://localhost:8080/api/*`, the frontend interacts with the Rust engine via native Tauri commands and event listeners.

### 3.1 Rust Command Handlers (`#[tauri::command]`)
```rust
// Discovery
#[tauri::command]
fn start_discovery() -> Result<(), String>;

#[tauri::command]
fn stop_discovery() -> Result<(), String>;

#[tauri::command]
fn get_discovered_peers() -> Result<Vec<PeerInfo>, String>;

// Receiver Mode
#[tauri::command]
fn start_receiver_mode() -> Result<ReceiverInfo, String>;

#[tauri::command]
fn stop_receiver_mode() -> Result<(), String>;

// Pairing
#[tauri::command]
fn initiate_pair(peer_id: String) -> Result<String, String>; // Returns SAS code

#[tauri::command]
fn respond_pair(accept: bool) -> Result<(), String>;

// Transfer Control
#[tauri::command]
fn start_transfer(peer_id: String, file_paths: Vec<String>) -> Result<String, String>;

#[tauri::command]
fn pause_transfer() -> Result<(), String>;

#[tauri::command]
fn resume_transfer() -> Result<(), String>;

#[tauri::command]
fn cancel_transfer() -> Result<(), String>;

// Diagnostics & Storage
#[tauri::command]
fn get_diagnostics() -> Result<DiagnosticsSnapshot, String>;

#[tauri::command]
fn open_download_folder() -> Result<(), String>;
```

### 3.2 Asynchronous Rust-to-UI Events (`app_handle.emit()`)
```rust
"peer_discovered"      => DiscoveredPeerPayload
"peer_expired"         => { peer_id: String }
"pair_requested"       => { sender_name: String, sas_code: String }
"pair_confirmed"       => { peer_name: String, state: SessionState }
"transfer_progress"    => {
                            bytes_transferred: u64,
                            total_bytes: u64,
                            current_file: String,
                            file_index: u32,
                            total_files: u32,
                            speed_mbps: f64,
                            eta_seconds: u64
                          }
"transfer_completed"   => { files_count: u32, total_bytes: u64, verified: bool }
"transfer_failed"      => { code: String, message: String }
```

---

## 4. UI View Workflow & State Derivation

The native UI strictly mirrors the actual engine state:

```text
[ View: Home ]
  ├── [ SEND ]    ──► [ View: File Select (Native OS Picker) ]
  │                         └── Selected: ["C:\path\file1.mkv", "C:\folder"]
  │                                   └── [ View: Discovery (Animated Radar) ]
  │                                             └── Click Peer ──► [ Modal: Pairing SAS ]
  │                                                                       └── Verified ──► [ View: Transfer ]
  │
  └── [ RECEIVE ] ──► [ View: Receiver Waiting ]
                            └── Shows Device Name & Local Wi-Fi IP
                            └── Incoming Pair Request ──► [ Modal: Verify SAS ]
                                                                └── Accept ──► [ View: Transfer ]
```

### Eliminating Fake Functionality in the UI:
1. **Real Native File Selection:** Replaces browser blob queuing with `tauri-plugin-dialog` to pick real files and folders.
2. **Real Multi-File Iteration:** The UI displays total batch progress alongside individual file progress.
3. **Real Pause/Resume:** Clicking Pause signals the Rust transfer engine to suspend reading chunks; clicking Resume signals continuation.
4. **Real Cancel:** Cancellation sends an abort frame to the peer, terminates the TCP socket, and cleans up `.fastdrop.tmp` files.
5. **Real Diagnostics Screen:** Exposes live network adapter IPs, active sockets, throughput metrics, and transfer logs.
