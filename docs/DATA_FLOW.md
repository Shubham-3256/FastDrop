# Data Flow

## Send Flow

```text
User selects files
  |
  v
Storage engine scans metadata
  |
  v
Manifest builder creates transfer manifest
  |
  v
Session manager creates transfer session
  |
  v
Discovery/QR exposes sender availability
  |
  v
Receiver connects and pairs
  |
  v
Authentication and verification code confirmation
  |
  v
Capability negotiation
  |
  v
Receiver approves transfer
  |
  v
Scheduler queues chunks
  |
  v
Transfer engine streams encrypted chunks
  |
  v
Receiver verifies and writes temporary files
  |
  v
Final whole-file verification
  |
  v
Atomic finalization
  |
  v
Completion acknowledgement
```

## Receive Flow

```text
Receiver scans/discovers sender
  |
  v
Receiver initiates pairing
  |
  v
Receiver verifies code
  |
  v
Receiver reviews manifest summary
  |
  v
Receiver selects destination
  |
  v
Receiver accepts transfer
  |
  v
Chunks arrive
  |
  v
Chunks are authenticated and verified
  |
  v
Temporary files are updated
  |
  v
Resume state is persisted
  |
  v
Final hash verification
  |
  v
Temporary files are finalized
```

## Chunk Data Path

Sender:

```text
File reader
  -> chunk planner
  -> chunk hasher
  -> encryptor
  -> transport frame writer
```

Receiver:

```text
Transport frame reader
  -> decryptor
  -> chunk validator
  -> temporary file writer
  -> resume state updater
  -> integrity tracker
```

## Resume Data Flow

```text
Interrupted transfer
  |
  v
Receiver persists completed verified chunks
  |
  v
Sender/receiver reconnect
  |
  v
Session is reauthenticated or resumed through approved secure mechanism
  |
  v
Receiver sends resume map
  |
  v
Sender validates manifest identity
  |
  v
Scheduler sends missing chunks only
  |
  v
Final verification
```

## Multi-Receiver Data Flow

```text
Shared manifest
  |
  +-- Receiver A session -> chunk queue A -> progress A
  +-- Receiver B session -> chunk queue B -> progress B
  +-- Receiver C session -> chunk queue C -> progress C
```

Each receiver has independent authentication, authorization, transport, progress, and failure state.

## Data That Must Not Cross Trust Boundaries

Do not send or log:

- Private keys.
- Session keys.
- Permanent secrets.
- Full local absolute paths.
- File contents outside encrypted transfer.
- User contact data.
- Account identifiers.

## Data Persisted Locally

Sender may persist:

- Transfer manifest.
- Transfer status.
- Receiver status.
- Diagnostics.

Receiver may persist:

- Temporary files.
- Resume manifest.
- Completed verified chunk map.
- Final destination mapping.
- Diagnostics.

Persisted state must not include encryption keys unless a future secure resume design explicitly requires it and stores it safely.

