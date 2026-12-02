# 07 — PAIRING SUBSYSTEM ANALYSIS

## 1. Actual Sequence of Events (Web Bridge Pairing)

The pairing protocol in the active web bridge coordinates two browser clients through `server.js` using room-based Server-Sent Events (SSE):

```text
SENDER CLIENT                                SERVER DAEMON (server.js)                         RECEIVER CLIENT
     │                                                   │                                            │
     │ 1. User taps "Connect" (or enters PIN)           │                                            │
     │    activePin = cleanPin                           │                                            │
     │ 2. Subscribes to room events:                     │                                            │
     │    GET /api/events?pin=842917                     │                                            │
     │ ────────────────────────────────────────────────> │ Adds sender socket to room 842917          │
     │                                                   │                                            │
     │ 3. Initiates pairing request:                     │                                            │
     │    POST /api/pair/initiate                        │                                            │
     │    { pin: "842917", senderName: "Windows PC" }    │                                            │
     │ ────────────────────────────────────────────────> │                                            │
     │                                                   │ 4. Matches pin in activeReceivers          │
     │                                                   │    Dispatches PAIR_REQUEST via SSE:        │
     │                                                   │    data: {"type": "PAIR_REQUEST", ...}     │
     │                                                   │ ─────────────────────────────────────────> │
     │                                                   │                                            │ 5. Modal #modal-pairing-confirm opens
     │                                                   │                                            │    Shows senderName & PIN
     │ 6. Response 200 OK                                │                                            │    User taps "Accept"
     │    Transitions to #view-transfer                  │                                            │ 6. Emits response:
     │    Shows "Waiting for receiver to accept..."      │                                            │    POST /api/pair/respond
     │ <──────────────────────────────────────────────── │ <───────────────────────────────────────── │    { pin: "842917", accepted: true }
     │                                                   │                                            │
     │                                                   │ 7. Dispatches PAIR_RESPONSE via SSE:       │
     │                                                   │    data: {"type": "PAIR_RESPONSE", ...}    │
     │ <──────────────────────────────────────────────── │ ─────────────────────────────────────────> │
     │ 8. SSE onmessage receives PAIR_RESPONSE           │                                            │ 8. Transitions to #view-transfer
     │    Calls startTransferStream()                    │                                            │    Shows "Incoming Wireless Transfer..."
     │    Pipes binary payload to POST /api/upload       │                                            │
```

---

## 2. Meaning & Role of the PIN

- In `web-client/app.js`, when a user taps **RECEIVE**, the client generates:
  ```javascript
  activePin = Math.floor(100000 + Math.random() * 900000).toString();
  ```
- **Dual Functionality of the PIN:**
  1. **Rendezvous / Room Channel:** The PIN serves as the routing key (`roomSubscribers.get(pin)`) connecting the sender and receiver's SSE streams.
  2. **Out-of-Band Human Verification Code:** Displayed on the receiver screen (`XX XX XX`) and in QR format, allowing the human sender to visually verify they are connecting to the correct intended device.

---

## 3. Session State & Authorization

- **Session Identification:**
  - The Web Bridge does **not** generate a distinct session UUID. The `pin` itself acts as the ephemeral session identifier.
- **Authorization Model:**
  - The receiver must explicitly click **Accept** (`#btn-pairing-accept`) in the `#modal-pairing-confirm` dialog.
  - Tapping **Decline** (`#btn-pairing-reject`) emits `{ pin, accepted: false }`, triggering an alert on the sender: `"Receiver declined the transfer request"`.

---

## 4. Edge Cases, Failures & Timeouts

| Edge Case | Server Behavior | Client Behavior |
| :--- | :--- | :--- |
| **Incorrect / Typo PIN** | Returns HTTP `404 Not Found` with `{ success: false, error: "PIN mismatch..." }`. | Sender displays red error message in `#manual-pin-status` or browser alert dialog. Re-enables input. |
| **Expired Receiver PIN** | Returns HTTP `404 Not Found` (device not refreshed in >120s). | Sender alerted that receiver is no longer active. Instructed to reopen RECEIVE. |
| **Rejected Pairing** | Broadcasts `{ type: "PAIR_RESPONSE", accepted: false }`. | Sender transitions back to `#view-file-select`. Receiver stays on `#view-receiver`. |
| **Duplicate Concurrent Pairing** | Both senders subscribe to room `pin`. Both will receive `PAIR_RESPONSE`. | Handled as first-come stream upload. Server has no exclusive lock on PIN room. |
| **Receiver Drops Offline** | Sender stays in `"Waiting for receiver to accept..."` view. | Sender can tap "Cancel Transfer" to return to home screen. |

---

## 5. Documented Security Flow vs. Actual Web Flow (CRITICAL GAP)

### Documented Security Flow (`docs/SECURITY_ARCHITECTURE.md`)
1. Sender and Receiver exchange ephemeral X25519 public keys over the wire.
2. Both derive a mutual 256-bit master secret using Elliptic-Curve Diffie-Hellman (ECDH).
3. Both execute HKDF-SHA256 to calculate a symmetric Short Authentication String (SAS 6-digit PIN).
4. Both users compare the SAS PIN visually without ever transmitting the PIN across the network.
5. All payload chunks are encrypted with ChaCha20-Poly1305 AEAD using derived session keys.

### Actual Web Bridge Flow (`server.js` & `web-client/app.js`)
1. Receiver generates a random 6-digit number in JavaScript.
2. Receiver sends the PIN in plaintext over HTTP to `server.js` via `POST /api/discovery/register`.
3. Sender types or selects the plaintext PIN and transmits it to `server.js` via `POST /api/pair/initiate`.
4. SSE events and file streams are routed through `server.js` unencrypted (in plaintext over local Wi-Fi HTTP).

### Summary of the Gap
```text
DOCUMENTED SECURITY FLOW:
Zero-Knowledge X25519 ECDH + HKDF-SHA256 SAS derivation + ChaCha20-Poly1305 AEAD

ACTUAL WEB FLOW:
Plaintext 6-digit PIN over local HTTP REST/SSE

GAP:
The cryptographic primitives implemented in core/fastdrop-crypto are NOT invoked by
the web browser client or server.js. The web client relies entirely on local physical
Wi-Fi boundary isolation for security.
```
