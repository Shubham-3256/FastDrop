# Feasibility

## Summary

FASTDROP is feasible as a phased local-transfer application if the first production target is a secure local-network transfer core, followed by platform-specific direct wireless transports. The most important feasibility constraint is that no single wireless discovery or direct-connect method works uniformly across Android, Windows, Linux, macOS, iOS, and browsers.

The project should begin with a Rust core protocol and a LAN/manual-IP transport that can be tested on one machine and then across local Wi-Fi. Direct wireless transports should be added behind capability detection after the protocol, security model, file engine, and resume model are stable.

## Feasible Now

- Rust core protocol library.
- Chunked streaming file transfer.
- Manifest-based resume.
- Per-chunk and whole-file integrity verification.
- Authenticated session handshake using audited crypto crates.
- Local TCP transport.
- Local-network discovery using mDNS where network policy allows it.
- QR-assisted pairing.
- Manual IP fallback.
- Multi-receiver scheduling model over local-network connections.
- Browser fallback hosted by native app with authenticated sessions.
- Automated unit and integration tests on loopback.
- Security parser tests and fuzzing harness.
- Performance benchmarks for local disk, loopback, and LAN.

## Feasible With Platform-Specific Work

- Android Wi-Fi Direct.
- Android Wi-Fi Aware on supported devices.
- Android hotspot-assisted fallback.
- Windows Wi-Fi Direct.
- Linux Wi-Fi Direct on supported hardware and configuration.
- Apple Multipeer Connectivity on iOS/macOS.
- Native desktop installers.
- Mobile app packaging.

These require device testing and cannot be treated as guaranteed until verified.

## Constrained or Risky

### Universal Direct Wireless

There is no universal cross-platform direct wireless API. FASTDROP must use a transport abstraction and select the best available path per platform.

### iOS Low-Level Wi-Fi Control

iOS does not expose the same low-level Wi-Fi Direct control expected on Android. Apple platform support should use approved frameworks such as Multipeer Connectivity and local network APIs.

### Browser-Only Offline Operation

A browser-only transfer mode has difficult discovery and signaling constraints. A native app serving a local authenticated browser interface is more feasible for the first browser fallback.

### Performance Goal

10 GB in under 60 seconds is feasible only on capable hardware and favorable wireless/storage conditions. It must remain a benchmark target, not a promise.

### Peer-Assisted Mesh

Peer-assisted transfer is feasible in principle but high risk. It should be deferred until single receiver, multi-receiver, authentication, encryption, resume, and integrity verification pass security tests.

## Recommended Development Path

1. Finish Phase 0 documents.
2. Complete Phase 1 architecture and protocol docs.
3. Create Rust workspace and core crates.
4. Implement local loopback transfer with authentication and integrity.
5. Add manifest-based resume.
6. Add local-network transfer.
7. Add mDNS/manual IP discovery.
8. Add Android and desktop clients.
9. Add platform-specific direct wireless transports.
10. Add multi-receiver scheduling.
11. Add browser fallback.
12. Add peer-assisted transfer only after security validation.

## Environment Feasibility

Current machine status:

- Git is available.
- `rustc` is not available.
- `cargo` is not available.

Before implementation starts, install or provide a Rust toolchain with:

- `rustc`
- `cargo`
- `rustfmt`
- `clippy`

## Phase 0 Decision

Proceed to Phase 1 only after the remaining feasibility questions are resolved:

- Final minimum OS targets.
- First supported transfer path.
- Initial crypto crate choices.
- Initial Rust workspace layout.
- Initial client priority.
- Test hardware availability.
- Whether Android or desktop is the first native client.

## Official References Reviewed

- Android Wi-Fi Direct: https://developer.android.com/develop/connectivity/wifi/wifi-direct
- Android Wi-Fi Aware: https://developer.android.com/develop/connectivity/wifi/wifi-aware
- Android nearby Wi-Fi permissions: https://developer.android.com/develop/connectivity/wifi/wifi-permissions
- Microsoft Wi-Fi Direct API overview: https://learn.microsoft.com/en-us/windows/win32/nativewifi/about-the-wi-fi-direct-api
- Windows WiFiDirect namespace: https://learn.microsoft.com/en-us/uwp/api/windows.devices.wifidirect
- Apple Multipeer Connectivity: https://developer.apple.com/documentation/multipeerconnectivity
- MDN WebRTC API: https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API
- MDN WebTransport: https://developer.mozilla.org/en-US/docs/Web/API/WebTransport
- MDN Secure Contexts: https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts
