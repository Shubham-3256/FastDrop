# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `3.0.x` | Yes |

## Security Boundaries

- **Native Transfers**: Encrypted with TLS-pinned HTTPS/TCP or QUIC, with peer fingerprint verification and SHA-256 integrity checks.
- **Browser Sharing Portal**: Uses plain HTTP on the local network with a temporary session token. Do not expose the portal to untrusted or public networks.

## Reporting a Vulnerability

If you discover a security vulnerability, please report it privately to the repository maintainer via GitHub Security Advisories rather than opening a public issue.
