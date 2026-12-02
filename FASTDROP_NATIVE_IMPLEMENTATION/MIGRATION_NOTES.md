# FASTDROP — MIGRATION NOTES & RUNTIME GUIDE

## 1. Architectural Migration Summary

The FastDrop repository previously operated with a detached Node.js server (`server.js`) that buffered file uploads via `XMLHttpRequest` and SSE, completely bypassing the Rust core crates.

### Changes Executed:
1. **Stabilized Rust Core**:
   - Added `file_index: u32` to `ChunkDescriptor` in `fastdrop-protocol` for multi-file chunk routing.
   - Refactored `fastdrop-transfer` from storing file content in RAM heap vectors to using `FileSource::Path` with on-demand disk seeking and 1 MB streaming buffers.
   - Fixed `ReceiverSession` chunk routing and added streaming disk-level SHA-256 verification in `fastdrop-storage`.
2. **Added Application Controller**:
   - Implemented `FastDropController` in `fastdrop-core/src/controller.rs` providing unified orchestrator APIs for UDP discovery, TCP listener/sender, pairing handshake, and metrics sampling.
3. **Built Standalone CLI**:
   - Implemented `fastdrop-cli` in `clients/fastdrop-cli` supporting headless `send`, `receive`, `discover`, and `benchmark` commands.
4. **Built Native Desktop Application**:
   - Implemented `clients/desktop/src-tauri` using Tauri v2.
   - Wired native commands for file selection, folder selection, UDP discovery, pairing confirmation, streaming transfers, and opening the download folder.
5. **Unified Frontend**:
   - Updated `web-client/app.js` with automatic native detection (`window.__TAURI__.core.invoke`).
   - Retained `server.js` strictly as an isolated browser development fallback tool.

---

## 2. Runtime Execution Instructions

### 2.1 Running the Native Desktop Application
From project root:
```bash
cargo run -p fastdrop-desktop
```
Or execute the standalone binary directly:
```powershell
.\target\debug\fastdrop-desktop.exe
```

### 2.2 Running Headless CLI Transfers
**Receiver Mode:**
```powershell
.\target\debug\fastdrop-cli.exe receive --port 42426 --dir ./downloads
```

**Sender Mode:**
```powershell
.\target\debug\fastdrop-cli.exe send --peer 192.168.1.100:42426 --files ./video.mp4 ./documents_folder
```

**High-Throughput Benchmark:**
```powershell
.\target\release\fastdrop-cli.exe benchmark --size-mb 1000
```

**UDP Discovery Scanner:**
```powershell
.\target\debug\fastdrop-cli.exe discover --timeout 5
```

### 2.3 Running the Development Browser Fallback
If testing in standard browsers without Tauri:
```bash
node server.js
```
Then navigate to `http://localhost:8080`.
