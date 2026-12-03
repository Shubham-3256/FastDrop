# Contributing to FastDrop

Thank you for your interest in contributing to FastDrop!

## Development Setup

1. Install **Rust** (stable), **Node.js** (18+), and **Visual Studio Build Tools** (Desktop development with C++ on Windows).
2. Run Rust workspace tests:
   ```powershell
   cargo test --offline
   ```
3. Run frontend tests and type-checking:
   ```powershell
   cd clients/desktop
   npm test
   npm run build
   ```

## Pull Request Guidelines

- Keep changes focused and preserve existing transfer-engine and security guarantees.
- Add or update unit/integration tests for any bug fixes or UI state changes.
- Ensure `cargo test --offline`, `npm test`, and `npm run build` pass before submitting.
