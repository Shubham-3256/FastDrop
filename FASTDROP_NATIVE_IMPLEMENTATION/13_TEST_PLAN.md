# 13 — COMPREHENSIVE TEST PLAN & VALIDATION SUITE

**Target:** FastDrop Native Offline Wireless File-Transfer Application  
**Audit Date:** October 2026  
**Auditor:** Primary Engineering Agent (Antigravity)  
**Status:** Test Plan Formulated  

---

## 1. Testing Philosophy

In accordance with Section 36, 37, 38, and 45 of the project instructions:

> **FastDrop is NOT complete because `cargo test passes` or because the UI looks good.**  
> It is complete only when real end-to-end device-to-device transfers stream large files, resume from drops, preserve folder hierarchies, and operate with zero Internet connectivity.

Testing is divided into 5 rigorous layers:
1. **Unit Test Matrix** (Individual invariants).
2. **Integration Test Suite** (Subsystem handshakes).
3. **Failure & Adversarial Tests** (Resilience under attack or network loss).
4. **Performance & Memory Benchmarks** (Bounded RAM streaming).
5. **Real Device & Environment Scenarios** (Tests A through H).

---

## 2. Test Layer Breakdown

### 2.1 Layer 1: Unit Test Matrix
- **`fastdrop-protocol`:**
  - `computes_expected_chunk_count`: Verifies chunk calculation for 0, 1, 16, 17 bytes, chunk size 0.
  - `validates_manifest_total_size`: Rejects mismatch between `total_bytes` and sum of file sizes.
  - `accepts_valid_manifest`: Validates well-formed manifests.
  - `rejects_invalid_chunk_offset`: Rejects `offset != chunk_index * chunk_size`.
  - `roundtrips_wire_frame_encoding`: Encodes and decodes `WireFrame` with byte-exact match.
  - `rejects_invalid_wire_magic`: Fails immediately if magic $\ne \text{"FDP1"}$.
  - *(New)* `validates_chunk_file_index`: Rejects chunks with `file_index >= manifest.files.len()`.
- **`fastdrop-crypto`:**
  - `derives_matching_sas_pin_on_both_sides`: Ensures both devices derive identical 6-digit PIN.
  - `encrypts_and_decrypts_aead_payload`: Roundtrips plaintext through `SimpleAeadCipher`.
  - `rejects_tampered_ciphertext`: Bit-flip in ciphertext causes `CryptoError::AuthenticationFailed`.
- **`fastdrop-storage`:**
  - `accepts_simple_relative_path`: Validates standard paths.
  - `rejects_path_traversal`: Blocks `../`, `folder/../`, `..\\`.
  - `rejects_absolute_paths`: Blocks `/`, `\`, `C:`.
  - `rejects_windows_device_names`: Blocks `CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9`.
  - `tracks_chunk_bitmap_completion`: Tests bit packing and `is_fully_completed()`.
  - `computes_correct_sha256_hash`: Matches standard SHA-256 test vectors.
  - `storage_writer_writes_and_finalizes`: Writes chunks to `.tmp` and atomic rename.
  - *(New)* `compute_reader_sha256_matches_memory_hash`: Verifies 8 KB streaming hash against full memory hash.
- **`fastdrop-scheduler`:**
  - `multi_receiver_scheduler_tracks_independent_progress`: Verifies 1-to-N independent tracking.

---

### 2.2 Layer 2: Integration Test Suite
- **Pairing Handshake Test:** Initiator and Responder exchange public keys, derive matching SAS code, and approve.
- **Single File Transfer Test:** Complete pipeline (Sender $\rightarrow$ TCP Stream $\rightarrow$ Receiver $\rightarrow$ Storage $\rightarrow$ Hash Check).
- **Multi-File Batch Transfer Test:** Transfer 5 files of varying sizes in a single manifest. Verify all 5 files arrive intact with correct names and hashes.
- **Folder Hierarchy Transfer Test:** Transfer directory `Photos/2026/Jan/img.jpg`. Verify directory structure is recreated at destination.

---

### 2.3 Layer 3: Failure & Adversarial Test Suite
- **Test 3.1: Abrupt Network Disconnection:**
  - Terminate TCP connection after 50% of chunks are transferred.
  - Verify temporary file `<name>.fastdrop.tmp` is retained.
  - Reconnect, exchange `ChunkBitmap`, transmit remaining 50% chunks.
  - Verify complete file is finalized successfully without retransmitting chunk 0..N/2.
- **Test 3.2: Tampered In-Flight Chunk:**
  - Corrupt one byte of chunk data in the wire stream.
  - Verify receiver detects AEAD authentication failure and rejects chunk.
- **Test 3.3: Pairing Rejection:**
  - Receiver taps "Reject" on incoming pairing request.
  - Verify sender receives `FailureCode::Rejected` and closes socket cleanly.
- **Test 3.4: Oversized / Malicious Manifest:**
  - Send manifest declaring 1,000,000 files or negative/overflow byte totals.
  - Verify receiver rejects manifest with `ManifestError` before creating any files.

---

### 2.4 Layer 4: Performance & Memory Boundedness Benchmarks
- **Test 4.1: 100 MB Streaming Transfer:**
  - Measure elapsed time, MB/s throughput, CPU usage.
- **Test 4.2: 1 GB Large File Streaming Transfer:**
  - Monitor resident process memory (RSS) of sender and receiver.
  - **Pass Criterion:** Process memory must remain flat ($< 50\text{ MB}$ RSS) throughout the entire transfer. Heap must NOT grow with file size.
- **Test 4.3: 4 GB+ Multi-Gigabyte Transfer:**
  - Verify 64-bit offsets and file sizes over $2^{32}$ bytes handle chunking without overflow.

---

### 2.5 Layer 5: Real-Device & Environment Scenarios (Section 37)

| Scenario | Test Description | Success Criteria |
| :--- | :--- | :--- |
| **Test A: Windows PC $\rightarrow$ Windows PC** | Two separate FastDrop native instances running on Windows 10/11. | Automatic discovery, SAS pairing match, transfer completes, verified ✓ |
| **Test B: Windows PC $\rightarrow$ Android** | Windows sender transferring to Android device on local Wi-Fi. | Discovered on subnet, SAS match, file written to Android Downloads folder |
| **Test C: Android $\rightarrow$ Windows PC** | Android device sending file to Windows receiver. | Discovered on subnet, Windows receiver accepts, file saved to `%USERPROFILE%\Downloads` |
| **Test D: Windows PC $\rightarrow$ iPhone** | Windows sender to iOS device on local Wi-Fi. | Document browser/platform adapter behavior and iOS Local Network permissions |
| **Test E: Multi-File Batch Transfer** | Transfer 20 files of mixed types (images, videos, documents). | All 20 files arrive with exact individual hashes; batch progress shows 100% |
| **Test F: Large File Transfer (> 1 GB)** | Transfer 1 GB video file. | High throughput (40–80 MB/s), streaming verified, memory flat |
| **Test G: Interruption & Resume** | Turn off receiver Wi-Fi at 50%, turn on after 5s, resume. | Resume continues from 50%; completes with zero corrupt chunks |
| **Test H: Mandatory Offline Test** | Disconnect router WAN cable / disable mobile data. Internet completely OFF. | Discovery, pairing, transfer, verification, and completion succeed 100% |
