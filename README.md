# FASTDROP

FASTDROP is a secure, offline-first, wireless file-transfer application focused on high-throughput local transfer, large files, resumability, multi-receiver sharing, and strong authentication.

The project is intentionally being built from requirements and feasibility upward. Current work has reached Phase 2: Project Foundation.

## Current Phase

Phase 0 documentation exists:

- `docs/REQUIREMENTS.md`
- `docs/PLATFORM_SUPPORT.md`
- `docs/NETWORK_CAPABILITIES.md`
- `docs/SECURITY_REQUIREMENTS.md`
- `docs/FEASIBILITY.md`

Phase 1 architecture documentation exists:

- `docs/ARCHITECTURE.md`
- `docs/PROTOCOL.md`
- `docs/NETWORKING.md`
- `docs/SECURITY_ARCHITECTURE.md`
- `docs/DATA_FLOW.md`
- `docs/MULTI_RECEIVER.md`
- `docs/FAILURE_MODES.md`

Implementation has not started yet. Rust tooling is also not currently available on this machine, so the first implementation milestone will require installing or providing `rustc` and `cargo`.

Phase 2 scaffold exists:

- Root Rust workspace in `Cargo.toml`.
- Core crate placeholders under `core/`.
- Transport crate placeholders under `transports/`.
- Client placeholders under `clients/`.
- Browser fallback placeholder under `web-client/`.
- Test-suite organization under `tests/`.
- Benchmark organization under `benchmarks/`.
- CI workflow under `.github/workflows/`.
- Local check script under `scripts/`.

## Core Goals

- Transfer files without Internet, cloud storage, external servers, Ethernet, USB, or cellular data.
- Support direct wireless and local-network transports where each platform allows them.
- Authenticate devices before transfer.
- Encrypt transfer sessions end to end.
- Verify file integrity.
- Stream large files without loading them into memory.
- Resume interrupted transfers from verified chunks.
- Support one sender to multiple receivers.
- Benchmark real throughput instead of promising theoretical speeds.

## Development Rule

Do not declare a phase complete without validation. For this project, "works on my machine" is not enough; security, reliability, performance, and compatibility all need evidence.
