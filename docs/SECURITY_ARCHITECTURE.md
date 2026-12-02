# Security Architecture

## Security Model

FASTDROP assumes the local network may be hostile. Discovery packets, nearby devices, and unauthenticated connection attempts are untrusted.

Security starts only after authenticated pairing and encrypted session establishment.

## Trust Boundaries

```text
User Interface
  |
  v
Application Controller
  |
  v
Security Manager ---- untrusted network ---- Remote Peer
  |
  v
Storage Engine ---- local filesystem
```

Trust boundaries:

- Network input is untrusted.
- Remote metadata is untrusted.
- Remote filenames are untrusted.
- Discovery identity is untrusted.
- Local user confirmation is trusted only for that session.
- Local filesystem writes must be constrained to approved destination paths.

## Pairing Design

Initial target:

- Sender creates ephemeral session.
- QR/manual code carries bootstrap data.
- Receiver connects to sender.
- Peers perform key exchange.
- Both sides display a short verification code derived from the handshake.
- User confirms matching code.
- Receiver explicitly accepts transfer.

Expired or reused pairing data must be rejected.

## Key Management

Requirements:

- Generate fresh ephemeral keys per session.
- Use OS secure randomness.
- Never log private keys or derived session keys.
- Bind negotiated parameters into the handshake transcript.
- Use independent keys for each receiver session.
- Destroy session keys after completion or cancellation.

## Encryption and Authentication

All transfer traffic after handshake must have:

- Confidentiality.
- Integrity.
- Peer authentication.
- Replay protection.

Potential primitives:

- X25519 for key exchange.
- HKDF for key derivation.
- ChaCha20-Poly1305 or AES-256-GCM for AEAD.
- BLAKE3 or SHA-256 for file and chunk hashing.

Final selections belong in `docs/CRYPTOGRAPHY.md` after dependency review.

## Authorization

Authorization decisions:

- Sender chooses what to share.
- Receiver approves incoming transfer.
- Sender approves each receiver.
- Peer-assisted relay requires explicit separate approval.
- Browser fallback sessions expire and are scoped to one transfer.

No device receives file data before authorization.

## Input Validation

Validate all:

- Message sizes.
- Message types.
- Protocol versions.
- State transitions.
- Chunk indexes.
- Chunk lengths.
- File counts.
- Path lengths.
- Metadata strings.
- Capability flags.

Unknown required features fail closed.

## Filesystem Defense

Receiver writes must:

- Stay inside selected destination.
- Use sanitized relative paths.
- Reject absolute paths.
- Reject path traversal.
- Use temporary files.
- Verify before finalization.
- Avoid following dangerous symlinks where platform APIs allow.
- Handle name collisions predictably.

## Resource Limits

The protocol must enforce limits for:

- Maximum metadata size.
- Maximum file count.
- Maximum path length.
- Maximum chunk size.
- Maximum parallel streams.
- Maximum receiver count.
- Maximum pending chunks.
- Maximum unauthenticated connections.
- Pairing attempt rate.

## Security Testing Hooks

Core parsers and state machines should be testable without UI or real networking.

Required test surfaces:

- Protocol message parser.
- Handshake state machine.
- Manifest validator.
- Path sanitizer.
- Resume state loader.
- Chunk validator.
- Scheduler resource limits.

Fuzzing should start once protocol types exist.

