# 11 — GAP ANALYSIS & MISSING COMPONENTS AUDIT

**Target:** FastDrop Native Offline Wireless File-Transfer Application  
**Audit Date:** October 2026  
**Auditor:** Primary Engineering Agent (Antigravity)  
**Status:** Complete Gap Analysis Completed  

---

## 1. Executive Summary of Missing Components

While the foundational Rust crates in `core/` contain well-tested mathematical, protocol, and cryptographic primitives, several critical **runtime execution components**, **memory safety fixes**, and **architectural glue layers** are missing before FastDrop can operate as a unified native offline application.

Below is the definitive inventory of every component that must be built or modified.

---

## 2. Component-by-Component Gap Inventory

### 2.1 Crate: `fastdrop-transfer` (Core Transfer Engine)
- **Gap 1: Streaming File Reader on Sender:**
  - *Current:* `SenderSession.payload_files: Vec<Vec<u8>>` stores all file content in heap RAM.
  - *Missing:* A disk-backed reader that opens files on demand using `std::fs::File`, seeks to chunk offsets, and reads only the active chunk (1 MB) into a reusable buffer.
- **Gap 2: Multi-File Routing in Receiver:**
  - *Current:* `ReceiverSession::receive_frame` has `let file_idx = 0;` hardcoded.
  - *Missing:* Receiver must use `file_index` from chunk headers to write to the correct target file in `manifest.files`.
- **Gap 3: Streaming Hash Verification on Receiver:**
  - *Current:* Verification reads the finalized file entirely into a `Vec<u8>` via `read_file()` to compute the hash.
  - *Missing:* Must use `fastdrop_storage::compute_reader_sha256` to stream-hash the finalized file in 8 KB buffers with zero heap expansion.

---

### 2.2 Crate: `fastdrop-protocol` (Protocol Framing)
- **Gap 1: `file_index` in `ChunkDescriptor`:**
  - *Current:* `ChunkDescriptor` lacks a file reference field.
  - *Missing:* Add `pub file_index: u32` to `ChunkDescriptor` and validate that $0 \le \text{file\_index} < \text{manifest.files.len()}$.
- **Gap 2: Pause and Cancel Message Kinds:**
  - *Current:* Control signals (Pause, Resume, Cancel) are not explicitly framed.
  - *Missing:* Add explicit control kinds (`Pause = 10`, `Resume = 11`, `Cancel = 12`) or use flag bits on wire frames.

---

### 2.3 Crate: `fastdrop-crypto` & Transport Integration
- **Gap 1: Transport AEAD Encryption Pipeline:**
  - *Current:* `SimpleAeadCipher` exists in isolation; `fastdrop-transport-tcp` sends raw unencrypted bytes.
  - *Missing:* Encrypt all `WireFrame` payloads using session keys ($K_{A \to B}$ and $K_{B \to A}$) prior to wire encoding, and decrypt/verify AEAD tags prior to frame processing.

---

### 2.4 Crate: `fastdrop-discovery` (Discovery Runtime)
- **Gap 1: Active Discovery Broadcaster Worker:**
  - *Missing:* A background thread/task that periodically broadcasts beacons (`FDBD` magic) to `255.255.255.255:42425` while the application is in discovery or receive mode.
- **Gap 2: Active Discovery Listener Worker:**
  - *Missing:* A background thread/task that continuously receives incoming beacons, registers them in `PeerRegistry`, tracks lease expirations, and sends notifications over crossbeam/mpsc channels.
- **Gap 3: Local Network Interface IP Enumeration:**
  - *Missing:* Code to inspect local network interfaces (Wi-Fi, Hotspot) to attach the actual local IP address to the beacon's `addresses` field.

---

### 2.5 New Layer: Application Controller (`fastdrop-app`)
- **Gap: Top-Level Runtime Orchestrator:**
  - *Current:* The workspace has no high-level application coordinator connecting discovery, pairing, TCP transport, and UI.
  - *Missing:* An application controller struct (`FastDropController`) that:
    - Maintains the top-level application state machine (`Idle`, `Discovering`, `Pairing`, `Transferring`, `Completed`).
    - Spawns and supervises discovery worker threads.
    - Manages TCP listener for incoming receiver requests.
    - Manages TCP stream client for outgoing sender connections.
    - Calculates live transfer metrics (MB/s, ETA, % progress).
    - Exposes a unified API for frontend bindings.

---

### 2.6 Native Desktop UI Wrapper (`clients/desktop`)
- **Gap: Native Application Shell:**
  - *Current:* `clients/desktop` is completely empty.
  - *Missing:* A Tauri v2 native desktop application:
    - Host configuration (`tauri.conf.json`).
    - Native entrypoint (`main.rs` registering Tauri commands).
    - Native file and folder dialog integration (`tauri-plugin-dialog`).
    - Frontend integration: connecting `web-client` buttons to native Rust commands instead of `fetch('/api/*')`.

---

### 2.7 Native Headless CLI (`fastdrop-cli`)
- **Gap: Headless Testing & Verification Binary:**
  - *Missing:* A standalone CLI executable allowing two devices (or terminal windows) to perform transfers without a GUI:
    ```bash
    fastdrop-cli receive --dir ./downloads
    fastdrop-cli send --peer 192.168.1.105:42426 --files ./video.mp4 ./folder
    ```
  - Crucial for automated end-to-end testing, performance benchmarking, and headless server environments.

---

## 3. Priority Implementation Matrix

| Component | Difficulty | Criticality | Dependencies |
| :--- | :---: | :---: | :--- |
| **1. Protocol `file_index` addition** | Low | Critical | `fastdrop-protocol` |
| **2. Transfer streaming & multi-file fix** | Medium | Critical | `fastdrop-transfer`, `storage` |
| **3. Streaming verification fix** | Low | Critical | `fastdrop-transfer`, `storage` |
| **4. AEAD transport integration** | Medium | High | `fastdrop-crypto`, `transport-tcp` |
| **5. Background discovery daemon** | Medium | High | `fastdrop-discovery` |
| **6. Application Controller (`fastdrop-app`)** | High | Critical | All core crates |
| **7. Headless CLI tool (`fastdrop-cli`)** | Low | High | `fastdrop-app` |
| **8. Native Desktop UI (`clients/desktop`)** | High | Critical | `fastdrop-app`, `web-client` |
