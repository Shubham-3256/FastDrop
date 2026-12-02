# Networking Architecture

## Networking Goal

FASTDROP must transfer files over the fastest secure local path available without requiring Internet connectivity. Because platform support varies, networking is built around capability detection and transport adapters.

## Initial Transport Priority

1. Local TCP over loopback and LAN.
2. Manual IP connection.
3. mDNS local discovery.
4. QR bootstrap with endpoint candidates.
5. QUIC transport after TCP baseline.
6. Android Wi-Fi Direct.
7. Android Wi-Fi Aware.
8. Apple Multipeer Connectivity.
9. Windows/Linux Wi-Fi Direct where practical.
10. Browser fallback through local authenticated web service.

## Transport Interface

Each transport adapter should expose:

```text
name()
capabilities()
listen()
discover()
connect(peer)
accept()
send_frame()
receive_frame()
close()
metrics()
```

The transfer engine must not depend directly on platform networking APIs.

## Discovery Interface

Discovery providers should emit peer candidates:

```text
PeerCandidate
  ephemeral_device_id
  display_alias
  transport_hints
  protocol_versions
  expiration
  source
```

Candidates expire quickly and must be revalidated during pairing.

## Connection Selection

Connection selection should consider:

- Mutual transport support.
- Security properties.
- Expected throughput.
- Historical success/failure.
- Signal quality where available.
- Receiver count.
- Permission requirements.
- Power cost.

The selected transport should be visible in transfer diagnostics.

## TCP Baseline

TCP is the first implementation target because it can be tested locally and over ordinary Wi-Fi.

TCP baseline responsibilities:

- Listen on a local port.
- Accept inbound receiver connection.
- Carry encrypted FASTDROP frames.
- Measure throughput.
- Recover cleanly on disconnect.

## QUIC Candidate

QUIC may later provide:

- Multiplexed streams.
- Improved connection migration characteristics.
- Better stream-level flow control.

QUIC must not replace protocol-level authentication, authorization, manifest validation, or file integrity checks.

## Browser Fallback Networking

Browser fallback should be hosted by a native FASTDROP app.

Initial model:

1. Native sender opens an authenticated local web session.
2. Receiver scans QR or manually enters local URL.
3. Browser displays sender identity and verification code.
4. Receiver approves transfer.
5. Browser receives encrypted or otherwise authenticated transfer stream.

Open unauthenticated HTTP download is not acceptable as a default mode.

## Multi-Receiver Networking

The host should manage one logical receiver session per receiver.

Each receiver session tracks:

- Transport.
- Authentication state.
- Approved files.
- Progress.
- Throughput.
- Backpressure.
- Pause/resume state.
- Error state.

The scheduler should be allowed to slow or pause one receiver without blocking all others.

## Offline Behavior

Networking must tolerate:

- No Internet route.
- No DNS.
- No external time source.
- No cloud relay.
- Router client isolation.
- Multicast blocked.
- Device sleep.
- Wi-Fi roaming or reconnect.

Manual IP and QR pairing exist partly to recover from failed automatic discovery.

## Metrics

Each transport should report:

- Bytes sent and received.
- Current throughput.
- Rolling average throughput.
- Retry count.
- Disconnect count.
- Round-trip latency where available.
- Backpressure state.
- Error codes.

