# 14 — RISK REGISTER & MITIGATION STRATEGY

**Target:** FastDrop Native Offline Wireless File-Transfer Application  
**Audit Date:** October 2026  
**Auditor:** Primary Engineering Agent (Antigravity)  
**Status:** Risk Analysis Completed  

---

## 1. Risk Evaluation Matrix

| Risk ID | Risk Description | Category | Likelihood | Impact | Severity | Mitigation Strategy |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| **R-01** | Windows Defender Firewall blocks inbound UDP discovery or TCP listener. | Network / OS | Medium | High | **HIGH** | Display clear UI warning on socket bind failure. Provide QR / manual IP fallback. Document firewall rules. |
| **R-02** | Wi-Fi Router has AP Client Isolation enabled, blocking all P2P packets. | Network / Env | Medium | High | **HIGH** | Detect inability to ping/connect local peers. Advise user to switch to Mobile Hotspot mode. |
| **R-03** | OOM Crash when transferring files larger than device RAM (e.g. 10–50 GB). | Memory Safety | **High** | Critical | **CRITICAL** | Eliminate `payload_files: Vec<Vec<u8>>`. Stream chunks directly from disk via buffered seek. Stream hash verification. |
| **R-04** | Android kernel kills transfer when app is backgrounded or screen sleeps. | Mobile / Power | High | High | **HIGH** | Implement Android Foreground Service with ongoing progress notification and acquire `WIFI_LOCK` + `WAKE_LOCK`. |
| **R-05** | iOS aggressively suspends background TCP sockets after ~30s. | Mobile / iOS | High | Medium | **MEDIUM** | Display persistent UI prompt instructing user to keep app in foreground during active transfer. |
| **R-06** | Accidental overwrite of existing user files upon completed transfer. | Storage / Data | Medium | High | **HIGH** | Check destination collision before final rename; automatically generate indexed suffix (`report (1).pdf`). |
| **R-07** | Network glitch mid-transfer leaves orphaned partial `.tmp` files on disk. | Filesystem | Low | Low | **LOW** | Implement startup cleanup routine for unreferenced `.fastdrop.tmp` files older than 24 hours. |
| **R-08** | Breaking the existing web client while migrating to native architecture. | Migration | Low | Medium | **LOW** | Keep `server.js` completely isolated. Develop native core and controller independently. |
| **R-09** | Cryptographic key reuse or replay of wire frames across sessions. | Security | Low | High | **MEDIUM** | Generate fresh ephemeral seeds per session. Monotonically increment sequence numbers in `WireFrame`. |
| **R-10** | Path traversal exploit injecting files into operating system directories. | Security | Low | Critical | **HIGH** | Enforce `sanitize_relative_path()` on every file in manifest. Reject `..`, absolute paths, Windows reserved names. |

---

## 2. Detailed Mitigation Actions

### 2.1 Remediation of R-03 (Memory Exhaustion) — IMMEDIATE ACTION
- The current implementation of `SenderSession::add_file` stores raw file bytes in heap RAM.
- **Action Plan:**
  - In Phase 1, refactor `SenderSession` to accept a filesystem path (`PathBuf`).
  - Calculate file size via `std::fs::metadata`.
  - Calculate SHA-256 via streaming `compute_reader_sha256`.
  - During chunk transmission, seek to offset and read 1 MB into a shared, reusable buffer.
  - Verification on receiver will similarly use `compute_reader_sha256`.

### 2.2 Handling R-01 & R-02 (Local Network Isolation)
- Even on networks where broadcast is disabled, FastDrop must never become unusable.
- **Action Plan:**
  - Every receiver screen prominently displays:
    1. Local Device Name.
    2. Local IP Address (e.g., `192.168.1.105:42426`).
    3. QR Code containing bootstrap connection string.
  - Sender screen includes "Connect via IP / QR" button to bypass UDP discovery entirely when routers block broadcast.

### 2.3 Handling R-06 (Collision Protection)
- In `fastdrop-storage`, before `finalize_file()` executes `rename`:
  ```rust
  let mut candidate = final_path.clone();
  let mut counter = 1;
  while candidate.exists() {
      let stem = final_path.file_stem().unwrap_or_default().to_string_lossy();
      let ext = final_path.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
      candidate.set_file_name(format!("{stem} ({counter}){ext}"));
      counter += 1;
  }
  ```
- Guarantees user files are never silently overwritten.
