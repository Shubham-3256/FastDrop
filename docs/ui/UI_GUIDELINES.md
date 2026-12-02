# FastDrop UI Guidelines

## Design Principles

1. **Transfer-First Simplicity**:
   The entire application revolves around two main actions: **SEND** and **RECEIVE**. No ads, news feeds, cloud logins, or clutter.

2. **Zero-Networking UX**:
   Users should never be forced to type or understand IP addresses, subnet masks, or port numbers in the primary flow. Device discovery, QR codes, and 6-digit numeric codes automate pairing seamlessly.

3. **Visual Feedback & Motion**:
   - Subtle pulse radar animations for nearby device discovery.
   - Live progress bars with percentage indicators.
   - Speed indicators in **MB/s** and **Mbps**.
   - Cryptographic security badges (`🔒 Encrypted`, `✓ SHA-256 Verified`).

4. **Security Visibility**:
   Security is displayed clearly without overwhelming technical jargon (`🔒 Encrypted Locally`). Advanced details (QUIC, AES-256, Wi-Fi Direct) are accessible via an expandable "Connection Details" sheet.
