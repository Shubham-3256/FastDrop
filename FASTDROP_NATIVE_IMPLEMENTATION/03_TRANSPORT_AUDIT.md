# 03 — TRANSPORT SUBSYSTEM AUDIT

**Target:** FastDrop Native Offline Wireless File-Transfer Application  
**Audit Date:** October 2026  
**Auditor:** Primary Engineering Agent (Antigravity)  
**Status:** In-Depth Inspection Completed  

---

## 1. Overview of the Transport Layer

FastDrop defines 5 transport crates inside the `transports/` workspace directory:

```text
transports/
├── fastdrop-transport-tcp/             [Active, functional TCP adapter]
├── fastdrop-transport-quic/            [Stub capability descriptor]
├── fastdrop-transport-http-fallback/   [Stub capability descriptor]
├── fastdrop-transport-wifi-direct/     [Stub capability descriptor]
└── fastdrop-transport-wifi-aware/      [Stub capability descriptor]
```

Our audit confirms that **TCP is the only functional native transport implementation** currently in the workspace. All other four transports are **stub capability descriptors** (< 40 lines each) containing only static metadata and unit tests verifying their default flags.

---

## 2. Per-Transport Detailed Audit

### 2.1 `fastdrop-transport-tcp` (160 lines) — THE ACTIVE BASELINE
- **Primary Function:** Provides point-to-point stream transport for wire frames over standard local TCP sockets.
- **Key Structs & Types:**
  - `TransportCapabilities`:
    - `name = "tcp"`, `is_wireless = true`, `is_direct_p2p = false`.
    - Bandwidth estimate: 1 Gbps default Wi-Fi LAN.
  - `TcpTransportListener`:
    - `bind(bind_addr)`: Binds `std::net::TcpListener`, sets nonblocking to `false`.
    - `accept()`: Accepts incoming connection, configures TCP stream (`nodelay=true`, 30s read/write timeouts), returns `(TcpTransportStream, SocketAddr)`.
  - `TcpTransportStream`:
    - `connect(target_addr)`: Connects with 5s timeout (`DEFAULT_TCP_CONNECT_TIMEOUT`).
    - `send_frame(&frame)`: Invokes `frame.encode(&mut self.stream)`.
    - `recv_frame()`: Invokes `WireFrame::decode(&mut self.stream)`.
- **Audit Findings & Critical Gaps:**
  1. **Unencrypted Frame Exchange:** `send_frame` and `recv_frame` directly call `WireFrame::encode` and `decode` in plaintext. The AEAD cipher from `fastdrop-crypto` is not applied.
  2. **Blocking IO / Thread-per-Connection:** Uses blocking `std::net::TcpStream`. While simple and robust, it requires a dedicated worker thread for reading and writing during transfer.
  3. **No Dynamic Heartbeat or Reconnection Logic:** If the TCP connection resets (e.g., Wi-Fi momentary glitch), `recv_frame()` errors with `std::io::ErrorKind::ConnectionReset`. The transport lacks reconnect state management.
  4. **No Unified Abstraction Trait:** `TcpTransportStream` does not implement a shared `Transport` trait because no shared transport trait currently exists in the workspace.

---

### 2.2 `fastdrop-transport-quic` (38 lines) — STUB
- **Current State:**
  ```rust
  pub struct QuicTransportCapabilities {
      pub is_enabled: false, // Disabled until QUIC crypto security validation phase
      pub max_bandwidth_estimate_bps: 2_400_000_000,
  }
  ```
- **Audit Finding:** Contains zero network code (no `quinn`, `quiche`, or UDP datagram handling). Exists purely as a design placeholder. Must remain disabled in production until a standard QUIC library is integrated in a future milestone.

---

### 2.3 `fastdrop-transport-http-fallback` (36 lines) — STUB
- **Current State:**
  ```rust
  pub struct HttpFallbackCapabilities {
      pub is_browser_compatible: true,
      pub max_bandwidth_estimate_bps: 500_000_000,
  }
  ```
- **Audit Finding:** Placeholder descriptor. (Note: The actual Node.js HTTP fallback was implemented separately in `server.js`, not in this crate).

---

### 2.4 `fastdrop-transport-wifi-direct` (38 lines) — STUB
- **Current State:**
  ```rust
  pub struct WifiDirectCapabilities {
      pub is_direct_p2p: true,
      pub requires_group_owner: true,
      pub max_bandwidth_estimate_bps: 1_200_000_000,
  }
  ```
- **Audit Finding:** Placeholder descriptor. Wi-Fi Direct requires platform-specific OS APIs (Android `WifiP2pManager`, Windows `WiFiDirectAdvertisementPublisher`). The core Rust crate cannot implement this without OS-specific C/JNI bindings.

---

### 2.5 `fastdrop-transport-wifi-aware` (38 lines) — STUB
- **Current State:**
  ```rust
  pub struct WifiAwareCapabilities {
      pub is_direct_p2p: true,
      pub supports_nan_ranging: true,
      pub max_bandwidth_estimate_bps: 800_000_000,
  }
  ```
- **Audit Finding:** Placeholder descriptor. Wi-Fi Aware (NAN) is Android/Linux specific and requires platform adapters.

---

## 3. The Missing Transport Abstraction Trait

In order to cleanly decouple the transfer engine from specific network protocols, we need a unified transport abstraction trait. Currently, each transport crate defines only its own concrete structs.

### Target Trait Specification

```rust
pub trait TransportStream: Send + Sync {
    fn send_frame(&mut self, frame: &WireFrame) -> Result<(), TransportError>;
    fn recv_frame(&mut self) -> Result<WireFrame, TransportError>;
    fn peer_addr(&self) -> Option<SocketAddr>;
    fn close(&mut self) -> Result<(), TransportError>;
}

pub trait TransportListener: Send + Sync {
    fn accept(&mut self) -> Result<(Box<dyn TransportStream>, SocketAddr), TransportError>;
    fn local_addr(&self) -> Option<SocketAddr>;
}
```

---

## 4. Transport Fallback Hierarchy for Native Offline Application

In accordance with Section 31 of the user instructions, the application must **never advertise or attempt to use transports that are not actually implemented**.

### Active Production Hierarchy:
1. **Tier 1 (Universal Default): TCP over Local Wi-Fi / Hotspot**:
   - Both devices connected to the same Wi-Fi router OR one device hosting a Wi-Fi Hotspot that the other joins.
   - Fully reliable, high throughput (50–100+ MB/s on modern 802.11ax/ac).
   - Zero Internet or cloud connectivity required.
2. **Tier 2 (Fallback): Manual IP Direct TCP**:
   - If UDP discovery fails due to router AP Client Isolation or multicast blocking, the user can manually enter the receiver's local IP address or scan a QR code with the IP.
3. **Future Extensibility Tiers (Post-Stabilization)**:
   - Wi-Fi Direct (Android $\leftrightarrow$ Android, Android $\leftrightarrow$ Windows).
   - Wi-Fi Aware (NAN).
   - QUIC.

---

## 5. Transport Audit Verdict

`fastdrop-transport-tcp` is functional and tested for loopback wire exchange. It constitutes the **sole reliable native transport backbone** for the FastDrop offline application. It must be fortified with AEAD wire encryption, connection retry handling, and unified under a clean transport manager interface.
