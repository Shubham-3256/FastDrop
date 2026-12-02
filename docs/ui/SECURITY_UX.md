# FastDrop Security UX Guidelines

- **Visible Security Badges**: Highlighting `🔒 Encrypted Locally` and `✓ SHA-256 Verified` on transfer views.
- **Explicit Receiver Approval**: The receiver must explicitly tap `[ ACCEPT ]` before any transfer payload is written to storage.
- **Path Sanitization Shield**: Filenames are sanitized automatically (`../`, `C:\`, NUL bytes rejected) and displayed safely without raw shell code execution risk.
- **Session Ephemerality**: Pairing sessions expire automatically after 5 minutes of inactivity.
