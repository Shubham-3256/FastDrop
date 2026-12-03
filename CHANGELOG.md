# Changelog

## [3.0.0] - 2026-12-03

### Highlights
- **Unified Rust Transfer Engine**: HTTPS/TLS 1.3 streaming with `1 MiB` chunks, `http1_only()`, `tcp_nodelay(true)`, `300s` finalization read timeout, `x-offset` resumable uploads, and automatic exponential-backoff retry.
- **QUIC & Protocol Selection**: Added `fastdrop-transport-quic` (`quinn 0.11.12`) with TLS 1.3 fingerprint pinning and `TransferProtocolMode` (`Auto`, `ParallelTcp`, `Quic`) in Settings (defaulting to conservative single-stream TCP in `Auto`).
- **Android Background Reliability**: Added `WAKE_LOCK` (`PARTIAL_WAKE_LOCK` + `WIFI_MODE_FULL_HIGH_PERF`) to `FastDropTransferService` for screen-off and background transfers.
- **Responsive Mobile UI**: Fixed mobile header wordmark wrapping/overlap and `ReceiveView` long-URL overflow; bundled `Tiny5 Duo` locally; updated Acid Lime / Black / White icon assets.
- **Lightweight Release Packaging**: Optimized `[profile.release]` (`opt-level = 3`, `lto = "thin"`, `codegen-units = 1`, `strip = "symbols"`), reducing Windows EXE to ~14 MB and Android ARM64 APK to ~14 MB.

