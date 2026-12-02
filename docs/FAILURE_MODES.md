# Failure Modes

## Failure Philosophy

FASTDROP must fail safely, preserve user data, and report actionable errors. Failures should not corrupt existing files, bypass security, leak sensitive data, or leave users guessing.

## Network Failures

### Wi-Fi Disconnect

Expected behavior:

- Pause affected receiver session.
- Preserve verified chunk state.
- Show reconnecting status.
- Resume missing chunks after secure reconnection.

### Transport Timeout

Expected behavior:

- Mark receiver as temporarily unavailable.
- Close stale transport.
- Keep transfer state.
- Offer retry or automatic reconnection where safe.

### Discovery Failure

Expected behavior:

- Keep manual IP and QR fallback available.
- Explain that automatic discovery may be blocked.
- Do not weaken authentication.

## Security Failures

### Authentication Failure

Expected behavior:

- Terminate session.
- Discard unauthenticated state.
- Show clear failure.
- Rate-limit repeated attempts.

### Verification Code Mismatch

Expected behavior:

- Stop pairing.
- Warn user not to continue.
- Require new pairing session.

### Replay Attempt

Expected behavior:

- Reject message.
- Mark protocol error.
- Keep session secure.
- Log non-sensitive diagnostic event.

### Protocol Downgrade Attempt

Expected behavior:

- Reject negotiation.
- Terminate session if needed.
- Report unsupported or unsafe negotiation.

## File and Storage Failures

### Disk Full

Expected behavior:

- Pause receiver.
- Preserve temporary files and resume state where possible.
- Show required free space.
- Resume after space is available.

### Path Traversal Attempt

Expected behavior:

- Reject manifest or offending file.
- Do not write outside destination.
- Mark security error.

### File Verification Failure

Expected behavior:

- Do not finalize file.
- Keep or quarantine temporary file according to user-safe policy.
- Request retransmission if chunk-level recovery is possible.
- Report corruption.

### Permission Denied

Expected behavior:

- Pause or fail the affected file.
- Prompt user to select a valid destination.
- Do not retry endlessly.

## Process and Device Failures

### Sender Process Killed

Expected behavior:

- Receiver saves verified state.
- Receiver reports sender disconnected.
- Resume when sender returns and authenticates.

### Receiver Process Killed

Expected behavior:

- Sender marks receiver disconnected.
- Other receivers continue.
- Receiver resumes from persisted state on restart where possible.

### Device Sleep

Expected behavior:

- Treat as temporary disconnect.
- Preserve state.
- Resume after wake if platform allows.

## Resource Exhaustion

Defend against:

- Too many connections.
- Too many receivers.
- Too many files.
- Too many chunks.
- Oversized metadata.
- Excessive retries.
- Memory pressure.

Expected behavior:

- Reject or slow new work.
- Keep existing authorized sessions stable where possible.
- Return `RESOURCE_LIMIT`.

## User Cancellations

### Sender Cancels One Receiver

Expected behavior:

- Stop selected receiver session.
- Keep other receivers active.
- Delete or preserve receiver temporary files according to receiver policy.

### Sender Cancels Entire Transfer

Expected behavior:

- Notify all receivers.
- Stop chunk scheduling.
- Close sessions.
- Preserve diagnostics.

### Receiver Rejects Transfer

Expected behavior:

- Sender sees rejection.
- No file data is sent to that receiver.
- Session closes cleanly.

## Error Message Standard

Every user-facing error should include:

- What happened.
- Whether transfer can resume.
- How much data is already verified.
- What action is needed.

Example:

```text
Transfer paused

Reason:
Wi-Fi connection lost.

Already verified:
7.42 GB / 10.0 GB

Waiting for reconnection...
```

