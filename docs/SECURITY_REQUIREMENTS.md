# Security Requirements

## Security Position

FASTDROP handles user files and runs on untrusted local networks. The default threat assumption is that nearby devices and network observers may be malicious.

Security must be built into the protocol from the first implementation milestone.

## Mandatory Defaults

- Encryption enabled.
- Authentication enabled.
- Receiver approval enabled.
- Integrity verification enabled.
- Session expiration enabled.
- Anonymous access disabled.
- Internet relay disabled.
- Peer-assisted relay disabled.

## Pairing Requirements

Pairing must authenticate the transfer session before file data is sent.

Required properties:

- Ephemeral session identity.
- Short session lifetime.
- Human-verifiable authentication code.
- Sender and receiver confirmation before transfer.
- QR payload limited to non-secret bootstrap data.
- Failed authentication terminates the session.
- Reused or expired pairing data is rejected.

Example verification UX:

```text
Sender:   84 29 17
Receiver: 84 29 17
```

## Cryptography Requirements

Use audited libraries and established primitives. Do not implement cryptographic algorithms manually.

Candidate primitives:

- X25519 for key exchange.
- ChaCha20-Poly1305 or AES-256-GCM for authenticated encryption.
- BLAKE3 or SHA-256 for hashing and integrity.
- OS cryptographic random sources for nonce/key material.

Final primitive choices must be documented in `docs/CRYPTOGRAPHY.md`.

## Transfer Security Requirements

- Every transfer message must be authenticated.
- File data must be encrypted in transit.
- Chunk indexes and sizes must be validated.
- Duplicate chunks must be handled safely.
- Out-of-range chunks must be rejected.
- Final file hash must be verified before completion.
- Partially received files must remain temporary until verification succeeds.
- Failed verification must never overwrite a trusted destination file.

## File-System Security Requirements

Never trust remote file names or paths.

Required protections:

- Strip or reject path traversal sequences.
- Normalize paths before writing.
- Reject absolute remote paths.
- Reject unsafe device names where relevant.
- Protect against symlink and special-file attacks.
- Use temporary files during transfer.
- Finalize atomically when possible.
- Check available disk space before and during transfer.
- Enforce metadata size limits.

## Protocol Security Requirements

All protocol parsers must defend against:

- Malformed packets.
- Oversized metadata.
- Unknown message types.
- Invalid state transitions.
- Replay attempts.
- Downgrade attempts.
- Integer overflow and underflow.
- Unbounded allocation.
- Excessive connection attempts.

## Privacy Requirements

FASTDROP should not require accounts or collect unnecessary personal information.

Do not log:

- File contents.
- Encryption keys.
- Private keys.
- Passwords.
- Pairing secrets.
- Sensitive personal data.

Diagnostics may log:

- Transfer ID.
- Error code.
- Connection type.
- Protocol version.
- Throughput.
- Packet loss.
- Retry count.
- CPU/RAM/storage metrics.

## Security Test Requirements

Before release, test:

- Unauthorized sender.
- Unauthorized receiver.
- MITM attempt.
- Replay attack.
- QR reuse.
- Expired session reuse.
- Malformed packets.
- Path traversal.
- Disk exhaustion.
- Oversized metadata.
- Chunk index manipulation.
- Corrupted chunk data.
- Dependency vulnerabilities.

Fuzzing must include discovery packets, handshake messages, manifests, transfer metadata, resume state, and file metadata.

## Initial Security Non-Goals

- Anonymous transfers.
- Public Internet rendezvous.
- Cloud relay.
- Persistent account identity.
- Mesh relay before core security is proven.

