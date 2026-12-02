# FastDrop Pairing Flow Specification

## Two-Stage Pairing Model

### Stage 1: Discovery
- Nearby devices advertise ephemeral beacons (`FastDrop` protocol version, temporary session ID, device name, device type).
- Devices appear as interactive cards in the discovery area (`📱 Rahul's Phone`, `💻 Laptop`).

### Stage 2: Ephemeral Cryptographic Handshake
1. Sender selects target receiver device card.
2. X25519 DH key exchange establishes temporary session keys.
3. Both sender and receiver calculate and display a matching **6-Digit Verification PIN** (e.g. `84 29 17`).
4. Receiver taps `[ ACCEPT ]`, Sender taps `[ MATCH — CONNECT ]`.
5. Session state transitions to `TRANSFER_READY`.

### QR Code Alternative
- Receiver generates an ephemeral QR code containing the session URL `http://<HOST_IP>:8080/?pin=842917`.
- Sender scans QR code with camera to bypass device selection.
