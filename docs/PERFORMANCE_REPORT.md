# FastDrop 2.0 — Performance Report

**Date:** 2026-12-02  
**Test Environment:** Single Windows `x86_64` host (`fastdrop-cli.exe` release build)  

---

## 1. Loopback HTTPS/TLS Transfer + Full SHA-256 Verification Benchmark

Measured with `D:\NEW_PROJECT\target\release\fastdrop-cli.exe benchmark`:

- **Payload Size:** `50 MB` (`52,428,800` bytes)
- **Elapsed Time:** `0.192 s`
- **Measured Throughput:** **`259.79 MB/s` (`2,078.33 Mbps`)**
- **Transport Stack Verified:** `Tokio` + `Axum 0.8` + `tokio-rustls 0.26` (`rustls 0.23` + `ring`) + `Reqwest 0.12` + `ReaderStream` (`256 KiB` chunks) + streaming disk write + post-transfer full-file `SHA-256` verification + atomic rename.

> **Important Scope Disclaimer:** Loopback throughput reflects localhost TCP + TLS encryption + local disk I/O + SHA-256 hashing overhead on a single host. It does **not** represent real-world Wi-Fi, mobile hotspot, or cross-device wireless transfer performance.

---

## 2. Wired Ethernet & Real Wi-Fi Benchmarks

| Category | Status | Notes |
| :--- | :---: | :--- |
| **Loopback HTTPS/TLS (`127.0.0.1`)** | **Measured** (`259.79 MB/s`) | Release CLI benchmark (`50 MB`) |
| **Storage Streaming Benchmark (`throughput_benchmark_test`)** | **Passed** | Covered in workspace test suite |
| **Wired LAN Ethernet (2 physical devices)** | **Not Measured** | Pending second physical host |
| **Real Wi-Fi / Hotspot (Windows ↔ Android)** | **Not Measured** | Pending attached Android phone (`adb devices` = 0) |

