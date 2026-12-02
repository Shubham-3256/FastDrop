# Development

## Prerequisites

Required:

- Git.
- Rust stable toolchain.
- `cargo`.
- `rustfmt`.
- `clippy`.

Current local status as of 2026-10-07:

- Git is available.
- Rust is not available on PATH.

## Local Checks

After Rust is installed, run:

```powershell
.\scripts\check.ps1
```

The script runs:

```text
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
```

## Workspace Layout

```text
core/
  fastdrop-core/
  fastdrop-protocol/
  fastdrop-crypto/
  fastdrop-transfer/
  fastdrop-storage/
  fastdrop-discovery/
  fastdrop-session/
  fastdrop-scheduler/
  fastdrop-observability/

transports/
  fastdrop-transport-tcp/
  fastdrop-transport-quic/
  fastdrop-transport-http-fallback/
  fastdrop-transport-wifi-direct/
  fastdrop-transport-wifi-aware/

clients/
web-client/
tests/
benchmarks/
docs/
scripts/
```

## Development Rules

- Keep security defaults enabled.
- Do not add dependencies without a reason.
- Do not implement cryptographic primitives manually.
- Add tests with behavior changes.
- Benchmark before making performance claims.
- Keep platform-specific networking behind transport adapters.

