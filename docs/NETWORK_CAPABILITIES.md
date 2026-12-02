# Network Capabilities

## Network Strategy

FASTDROP must choose transports by capability, not by assumption. Each device should publish a capability profile during discovery and negotiate the best mutually supported secure transport.

Preferred order for early development:

1. Local Wi-Fi network using TCP or QUIC.
2. Manual IP plus QR-assisted pairing.
3. Android Wi-Fi Direct where supported.
4. Platform-specific peer networking where supported.
5. Device hotspot fallback where supported and user-approved.
6. Browser fallback through local authenticated web service.

Bluetooth can assist discovery or pairing, but it is not an initial bulk-data transport.

## Capability Profile

Each device should report a local capability profile similar to:

```json
{
  "device_id": "ephemeral-id",
  "platform": "android",
  "app_version": "0.1.0",
  "supports_lan": true,
  "supports_mdns": true,
  "supports_wifi_direct": true,
  "supports_wifi_aware": false,
  "supports_hotspot_join": true,
  "supports_browser_fallback": true,
  "max_parallel_streams": 4,
  "supports_resume": true,
  "supported_protocol_versions": ["0.1"]
}
```

No sensitive long-term identifier should be required in the public discovery payload.

## Discovery Methods

### mDNS

Useful for local Wi-Fi networks where multicast is allowed. It may fail on networks that isolate clients, block multicast, or restrict local discovery.

### Local Broadcast

Potentially useful on simple LANs, but blocked or unreliable on many networks. Use only where appropriate and rate-limited.

### Wi-Fi Direct

Useful for direct Android-to-Android or supported desktop scenarios. Must be capability-detected. UX and permissions vary by OS and version.

### Wi-Fi Aware

Potentially strong Android direct-discovery option on supported Android 8.0+ devices. Not universally available. Requires runtime feature checks.

### QR Pairing

Required as a robust pairing path. QR should contain only ephemeral session data, such as:

- Protocol version.
- Session identifier.
- Host local endpoint candidates.
- Ephemeral public key or handshake bootstrap data.
- Expiration time.

QR must not contain private keys, permanent passwords, or long-term secrets.

### Manual IP

Required as an explicit fallback for difficult networks and early testing. Manual IP must still use authenticated pairing and encrypted transfer.

### Hotspot

Useful when no router is available and direct P2P transport is unavailable. Must be user-approved, platform-dependent, and carefully documented.

## Transfer Transports

### TCP

Initial implementation candidate because it is widely available, easy to test on loopback and LAN, and suitable for a stable protocol foundation.

### QUIC

Candidate for later performance and resilience work. It can provide multiplexed streams and modern congestion behavior, but dependency choice and platform compatibility must be audited.

### HTTP Fallback

Browser fallback may use local HTTP or HTTPS-like authenticated sessions. Plain unauthenticated HTTP download must not be the default behavior.

### WebRTC Data Channel

Potential browser-to-browser or browser-assisted path. It needs signaling, browser support review, and performance validation before any commitment.

## Transport Selection Rules

The transfer engine should score candidates using:

- Mutual support.
- Security properties.
- Expected throughput.
- Setup reliability.
- Permission friction.
- Battery cost.
- Number of receivers.
- Resume support.
- Observed recent failures.

The chosen transport must be visible in diagnostics.

## Failure Handling

If a selected transport fails:

- Save transfer state.
- Mark verified chunks.
- Return to discovery or reconnection.
- Avoid duplicate verified chunk transfer.
- Preserve authentication requirements.
- Show a meaningful user error.

## Official References

- Android Wi-Fi Direct: https://developer.android.com/develop/connectivity/wifi/wifi-direct
- Android Wi-Fi Aware: https://developer.android.com/develop/connectivity/wifi/wifi-aware
- Microsoft Wi-Fi Direct API overview: https://learn.microsoft.com/en-us/windows/win32/nativewifi/about-the-wi-fi-direct-api
- Apple Multipeer Connectivity: https://developer.apple.com/documentation/multipeerconnectivity
- MDN WebRTC API: https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API
- MDN WebTransport: https://developer.mozilla.org/en-US/docs/Web/API/WebTransport

