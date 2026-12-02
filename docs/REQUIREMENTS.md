# FASTDROP Requirements

## Product Summary

FASTDROP is a local wireless file-transfer system for moving files and folders between nearby devices without depending on Internet access, cloud storage, accounts, external servers, Ethernet, USB, or cellular data.

The user experience should be simple:

```text
Open app
Select Send or Receive
Choose device
Authenticate
Transfer
Verify
Complete
```

The internal implementation must be secure, resumable, observable, and efficient enough to handle very large transfers and multiple receivers.

## Required Functional Capabilities

- Send one or more files from one device to another.
- Send folders while preserving directory structure safely.
- Support files larger than 4 GB.
- Support very large files, including 10 GB, 50 GB, and 100 GB where storage allows.
- Stream file data; never load an entire file into memory.
- Transfer to one receiver.
- Transfer to multiple receivers.
- Show per-receiver progress, speed, ETA, status, and errors.
- Allow receivers to approve or reject transfers.
- Allow sender or receiver cancellation.
- Support pause and resume.
- Resume after network interruption where platform and OS lifecycle rules allow it.
- Verify final file integrity.
- Avoid retransmitting chunks already verified.

## Required Offline Capabilities

Normal local transfers must not require:

- Internet access.
- Cellular data.
- Cloud relay.
- External backend.
- User account.
- Ethernet.
- USB cable.

Supported offline paths may include:

- Existing local Wi-Fi network.
- Wi-Fi Direct where supported.
- Wi-Fi Aware where supported.
- Device-created hotspot where supported.
- Apple peer-to-peer connectivity where supported.
- Manual IP connection.
- QR-assisted pairing.
- Bluetooth-assisted discovery or pairing control where useful.

Bluetooth must not be used for bulk file transfer when a faster Wi-Fi-class transport is available.

## Required Security Capabilities

- Authenticated pairing before transfer.
- Receiver approval before receiving data.
- Session encryption enabled by default.
- Integrity verification enabled by default.
- Replay protection.
- Session expiration.
- Secure random session identifiers.
- No hardcoded secrets.
- No long-term secrets in QR codes.
- Path traversal prevention.
- File-name sanitization.
- Malformed message rejection.
- Resource exhaustion limits.
- Dependency security review before release.

Default behavior:

```text
Encryption: ON
Authentication: ON
Receiver approval: ON
Session expiration: ON
Integrity verification: ON
Internet relay: OFF
Mesh relay: OFF
Anonymous access: OFF
```

## Required Performance Capabilities

The application should optimize end-to-end throughput, not just raw network throughput.

Measured bottlenecks must include:

- Wireless link.
- Storage read speed.
- Storage write speed.
- CPU.
- Encryption overhead.
- Hashing overhead.
- RAM usage.
- OS throttling.
- Thermal throttling.
- Multi-receiver scheduling overhead.

The project target of transferring 10 GB in under 60 seconds is a benchmark goal, not a guarantee. Actual performance depends on hardware, signal quality, network congestion, storage, CPU, OS behavior, and number of receivers.

## Required Documentation

The project must maintain documentation for:

- Requirements.
- Platform support.
- Network capabilities.
- Architecture.
- Protocol.
- Security architecture.
- Cryptography.
- Threat model.
- Privacy.
- Performance.
- Compatibility.
- Development workflow.
- Troubleshooting.

## Required Validation

Before production release, the project must demonstrate:

- Functional file transfer.
- Offline operation.
- Secure pairing.
- Encrypted session transfer.
- Integrity verification.
- Large-file transfer.
- Resume after interruption.
- Multi-receiver transfer.
- Security testing.
- Fuzzing.
- Performance benchmarking.
- Reliability testing.
- Compatibility testing.
- Dependency audit.
- Reproducible builds.

## Initial Non-Goals

- Cloud relay transfer.
- Account-based transfer.
- Public Internet transfer.
- Anonymous open download mode.
- Peer-assisted mesh relay enabled by default.
- Unsupported platform claims.
- Performance guarantees without measured benchmarks.

