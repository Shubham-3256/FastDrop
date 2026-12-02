# FASTDROP Protocol

## Protocol Goals

The FASTDROP protocol must support secure, resumable, high-throughput file transfer between nearby devices over multiple transports.

Mandatory properties:

- Versioned messages.
- Authenticated session establishment.
- Encrypted transfer.
- Replay resistance.
- Chunked streaming.
- Resume from verified chunks.
- Per-receiver state.
- Explicit failure states.
- Forward-compatible message evolution.

## Protocol Phases

```text
DISCOVER
PAIR
AUTHENTICATE
NEGOTIATE
MANIFEST
TRANSFER
VERIFY
COMPLETE
```

## Session State Machine

```text
IDLE
  |
  v
DISCOVERING
  |
  v
PAIRING
  |
  v
AUTHENTICATING
  |
  v
NEGOTIATING
  |
  v
READY
  |
  v
TRANSFERRING
  |
  v
VERIFYING
  |
  v
COMPLETED
```

Failure states:

```text
REJECTED
CANCELLED
TIMEOUT
DISCONNECTED
CORRUPTED
AUTH_FAILED
STORAGE_ERROR
NETWORK_ERROR
PROTOCOL_ERROR
RESOURCE_LIMIT
UNSUPPORTED_VERSION
```

## Message Envelope

All protocol messages should use a versioned envelope:

```json
{
  "protocol": "fastdrop",
  "version": "0.1",
  "session_id": "ephemeral-session-id",
  "message_id": "unique-message-id",
  "sequence": 42,
  "type": "message_type",
  "payload": {}
}
```

After secure channel establishment, envelopes and payloads must be authenticated. Sensitive payloads must be encrypted.

## Discovery Message

Discovery advertises only non-sensitive candidate data:

```json
{
  "type": "discover_announce",
  "device_alias": "Sankh's Laptop",
  "ephemeral_device_id": "random-id",
  "protocol_versions": ["0.1"],
  "capabilities": {
    "lan": true,
    "manual_ip": true,
    "wifi_direct": false,
    "wifi_aware": false,
    "browser_fallback": true
  }
}
```

Discovery data is not authentication.

## Pairing Bootstrap

QR/manual pairing may contain:

- Protocol version.
- Ephemeral session ID.
- Host endpoint candidates.
- Ephemeral public key or handshake bootstrap key.
- Expiration timestamp.
- Supported handshake versions.

It must not contain:

- Private keys.
- Permanent passwords.
- Long-term secrets.
- Sensitive personal data.

## Authentication Flow

Initial target flow:

1. Sender creates an ephemeral session.
2. Receiver discovers or scans pairing data.
3. Devices perform authenticated key exchange.
4. Both devices compute a short verification code.
5. User confirms matching code.
6. Receiver approves transfer.
7. Encrypted session starts.

Authentication failure immediately terminates the session.

## Capability Negotiation

Peers negotiate:

- Protocol version.
- Transport.
- Encryption suite.
- Hash suite.
- Chunk size.
- Maximum streams.
- Resume support.
- Multi-receiver support.
- Browser fallback support.

Negotiation must reject downgrade attempts.

## Manifest

The sender transmits a manifest before file data:

```json
{
  "transfer_id": "transfer-id",
  "root_name": "safe-display-name",
  "total_bytes": 10737418240,
  "chunk_size": 16777216,
  "files": [
    {
      "file_id": "file-id",
      "relative_path": "folder/video.mp4",
      "size": 10737418240,
      "mtime": "optional-normalized-time",
      "chunk_count": 640,
      "hash": "whole-file-hash"
    }
  ]
}
```

The receiver must validate the manifest before accepting file data.

## Chunk Transfer

Each chunk message identifies:

- Transfer ID.
- File ID.
- Chunk index.
- Byte offset.
- Plaintext length.
- Ciphertext length.
- Chunk hash or authenticated tag.

The receiver must reject:

- Negative indexes.
- Out-of-range indexes.
- Offset/length mismatch.
- Duplicate unexpected chunks.
- Chunks for unknown files.
- Data before manifest acceptance.

## Resume Protocol

Resume begins with receiver state:

```json
{
  "transfer_id": "transfer-id",
  "files": [
    {
      "file_id": "file-id",
      "completed_chunks": [0, 1, 2, 8, 9]
    }
  ]
}
```

The sender must only resume chunks whose manifest identity and integrity settings match the current transfer.

## Completion

A transfer is complete only after:

- All chunks are received.
- Per-chunk integrity checks pass.
- Whole-file verification passes.
- Temporary file finalization succeeds.
- Receiver acknowledges completion.

## Protocol Compatibility

Protocol versions must be negotiated explicitly. Unknown required features must fail closed. Optional features may be ignored only when both sides can safely continue.

