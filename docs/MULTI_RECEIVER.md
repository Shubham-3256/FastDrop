# Multi-Receiver Architecture

## Goal

FASTDROP must support one sender transferring the same file or folder set to multiple receivers while maintaining independent authentication, progress, speed, pause/resume, and failure handling for each receiver.

## Initial Model

The first multi-receiver model is host-driven:

```text
Sender
  |
  +-- Receiver A
  +-- Receiver B
  +-- Receiver C
```

Each receiver has a separate secure session. Peer-assisted distribution is not part of the initial enabled architecture.

## Receiver Session State

Each receiver tracks:

- Receiver ID.
- Transport.
- Authentication state.
- Approval state.
- Negotiated capabilities.
- Current file.
- Completed chunks.
- Pending chunks.
- Current throughput.
- Average throughput.
- Pause/resume state.
- Error state.

## Scheduler Responsibilities

The scheduler must:

- Allocate chunks per receiver.
- Respect per-receiver backpressure.
- Avoid unbounded queues.
- Keep slow receivers from blocking faster receivers.
- Support sender pause/cancel for one or all receivers.
- Support receiver-specific retry.
- Preserve fairness when bandwidth is shared.
- Expose metrics for UI and diagnostics.

## Bandwidth Policy

Initial policy:

- Start with fair allocation across active receivers.
- Reduce allocation for receivers with persistent backpressure.
- Increase allocation for receivers that can accept more data.
- Keep control messages responsive.
- Avoid excessive parallel streams by default.

The policy should be benchmark-driven later.

## Receiver Approval

Each receiver must be individually approved.

The sender UI should show:

- Receiver alias.
- Verification state.
- Requested transfer.
- Approval action.
- Connection type.

No receiver gets file data until approved.

## Independent Failure

Receiver failure should not automatically cancel other receivers.

Examples:

- Receiver A disconnects: A pauses; B and C continue.
- Receiver B fails verification: B stops with corruption error; A and C continue.
- Sender cancels all: all receivers stop.
- Sender removes one receiver: selected receiver stops; others continue.

## Peer-Assisted Transfer

Peer-assisted transfer is deferred.

Requirements before enabling:

- Single receiver transfer passes tests.
- Multi-receiver host transfer passes tests.
- Security review passes.
- Fuzzing passes.
- Replay protections are proven.
- Malicious peer injection is tested.
- User explicitly enables mesh mode.

Peer-assisted chunks must remain encrypted and authenticated. A relay peer must not gain unauthorized access to file contents or session keys for another receiver.

## UI Requirements

The UI should display per receiver:

- Name or alias.
- Verification status.
- Approval status.
- Progress.
- Current speed.
- ETA.
- Pause/resume control.
- Cancel/remove control.
- Error message.

## Testing Requirements

Test scenarios:

- One receiver.
- Two receivers.
- Three receivers.
- One slow receiver and one fast receiver.
- Receiver disconnect at 10%, 50%, and 90%.
- Receiver rejects transfer.
- Sender removes receiver.
- Corrupted chunk for one receiver.
- Sender cancellation.

