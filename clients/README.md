# Clients

Client applications should stay thin and delegate protocol, security, transfer, resume, scheduling, and diagnostics behavior to the Rust core wherever practical.

Initial client targets:

- `android/` for Kotlin plus Rust core.
- `desktop/` for Windows/Linux/macOS desktop UI.
- `ios/` for Swift plus Rust core where practical.

