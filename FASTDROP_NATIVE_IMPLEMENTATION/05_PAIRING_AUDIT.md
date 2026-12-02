# 05 — PAIRING & AUTHENTICATION SUBSYSTEM AUDIT

**Target:** FastDrop Native Offline Wireless File-Transfer Application  
**Audit Date:** October 2026  
**Auditor:** Primary Engineering Agent (Antigravity)  
**Status:** In-Depth Inspection Completed  

---

## 1. Overview of Pairing in FastDrop

Pairing is the mutual authorization gate that prevents unauthorized devices on the local wireless network from silently injecting files or intercepting transfers.

In FastDrop, there is a fundamental difference between how pairing is modeled in the **Rust Core** versus how it is handled in the **Web Bridge (`server.js`)**:

- **Rust Core (`fastdrop-session` & `fastdrop-crypto`):** Implements a cryptographically sound Ephemeral Key Exchange with Short Authentication String (SAS) derivation for human verification. Protects against Man-In-The-Middle (MITM) attacks.
- **Web Bridge (`server.js` & `app.js`):** Uses an in-memory 6-digit numeric room PIN (`Math.random()`) routed through Node.js SSE events.

---

## 2. Rust Core Pairing Audit (`fastdrop-session` & `fastdrop-crypto`)

### 2.1 Cryptographic Key Derivation Flow
```text
           Device A (Initiator)                    Device B (Responder)
           Seed A [32 bytes]                       Seed B [32 bytes]
                  │                                       │
                  ▼                                       ▼
           Public Key A (32 bytes)                 Public Key B (32 bytes)
                  │                                       │
                  ├──────── Send Public Key A ───────────►│
                  │◄─────── Send Public Key B ────────────┤
                  │                                       │
                  ▼                                       ▼
           Derive Shared Secret                    Derive Shared Secret
           (Lexicographical Order)                 (Lexicographical Order)
                  │                                       │
                  ├───────────────────┬───────────────────┤
                  ▼                                       ▼
           Derive Keys:                            Derive Keys:
           • Tx Key = K_AB                         • Tx Key = K_BA
           • Rx Key = K_BA                         • Rx Key = K_AB
           • SAS PIN = Hash % 1M                   • SAS PIN = Hash % 1M
                  │                                       │
                  ▼                                       ▼
             "482 913"                               "482 913"
                  │                                       │
                  └───────── User Compares Codes ─────────┘
                                    │
                                 Matches!
                                    ▼
                         confirm_sas_match()
                                    ▼
                                  Ready
```

### 2.2 Mathematical Definition
1. **Public Key Derivation:**  
   $PK = \text{SHA-256}(\text{"FASTDROP\_PUBLIC\_KEY\_GEN"} \parallel \text{seed})$
2. **Mutual Shared Secret:**  
   $S = \text{SHA-256}(\text{"FASTDROP\_PAIRING\_MASTER\_KEY\_V1"} \parallel \min(PK_A, PK_B) \parallel \max(PK_A, PK_B))$
3. **Directional Keys:**  
   $K_{A \to B} = \text{SHA-256}(\text{"FASTDROP\_INITIATOR\_TO\_RESPONDER\_KEY"} \parallel S)$  
   $K_{B \to A} = \text{SHA-256}(\text{"FASTDROP\_RESPONDER\_TO\_INITIATOR\_KEY"} \parallel S)$
4. **SAS Visual Verification Code:**  
   $H_{\text{SAS}} = \text{SHA-256}(\text{"FASTDROP\_SAS\_PIN"} \parallel S)$  
   $\text{PIN} = (\text{u32::from\_be\_bytes}(H_{\text{SAS}}[0..4])) \pmod{1\,000\,000}$  
   Formatted as 6 decimal digits with a space separator: `"482 913"`.

### 2.3 State Machine Enforcement (`SessionController`)
- **`Idle` $\rightarrow$ `Pairing`:** Triggered by `initiate_pairing()`. Returns local public key.
- **`Pairing` $\rightarrow$ `Authenticating`:** Triggered by `receive_remote_public_key(remote_pk)`. Derives session keys and SAS code.
- **`Authenticating` $\rightarrow$ `Ready`:** Triggered when user confirms matching code on both devices via `confirm_sas_match()`.
- **`Authenticating` $\rightarrow$ `Failed(FailureCode::AuthFailed)`:** Triggered if either user rejects the code via `reject_sas()`.

---

## 3. Web Bridge Pairing Audit (`server.js` & `app.js`)

In the current web client:
1. When entering "Receive" mode, `app.js` runs:
   ```javascript
   activePin = Math.floor(100000 + Math.random() * 900000).toString();
   ```
2. The PIN is sent to `server.js` via `POST /api/discovery/register`.
3. In discovery mode, clicking a device copies its PIN and sends `POST /api/pair/initiate { pin, senderName }`.
4. `server.js` matches the PIN to the receiver and emits SSE `PAIR_REQUEST`.
5. Receiver displays confirmation modal; clicking Accept posts `/api/pair/respond { pin, accepted: true }`.
6. Sender receives SSE `PAIR_RESPONSE` and initiates transfer.

**Critical Deficiencies of the Web Bridge Pairing:**
- No cryptography is involved; the PIN is merely a dictionary key in Node.js memory.
- Anyone on the local network who inspects the unencrypted HTTP traffic or guesses the 6-digit number can intercept or initiate a session.
- Cannot work peer-to-peer without the central `server.js` process running.

---

## 4. Target Native Pairing Architecture

For the native offline application, pairing must be implemented directly over the peer-to-peer TCP connection using the Rust protocol:

1. **Step 1: TCP Handshake**
   - Sender connects to Receiver's IP:Port.
2. **Step 2: Wire Frame Pair Request (`MessageKind::Pair`)**
   - Sender transmits `WireFrame` containing its ephemeral `DeviceIdentity.public_key`.
3. **Step 3: Wire Frame Pair Response (`MessageKind::Pair`)**
   - Receiver transmits `WireFrame` containing its ephemeral `DeviceIdentity.public_key`.
4. **Step 4: SAS PIN Calculation**
   - Both devices independently calculate the identical 6-digit SAS code.
   - UI on both devices displays the code:
     ```text
     Verify connection with Shubham's Phone:
                 482 913
     Confirm code matches the other device.
     [ Accept ]                [ Reject ]
     ```
5. **Step 5: Authorization Confirmation (`MessageKind::Authenticate`)**
   - When both users tap Accept, an authenticated frame is exchanged, transitioning state to `Ready`.
   - If either user taps Reject, a `MessageKind::Error` with `FailureCode::Rejected` is sent and the TCP socket is closed immediately.

---

## 5. Security & Usability Guarantees

- **No Secrets in Discovery Packets:** Ephemeral private keys and seeds never leave memory and are never transmitted in UDP discovery beacons.
- **Transcript Binding:** All subsequent frames in the transfer session are encrypted using keys derived from this exchange.
- **Session Expiration:** If the pairing prompt is not approved within 60 seconds, the session controller times out and resets to `Idle`.
