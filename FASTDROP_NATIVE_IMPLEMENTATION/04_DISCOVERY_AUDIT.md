# 04 — PEER DISCOVERY SUBSYSTEM AUDIT

**Target:** FastDrop Native Offline Wireless File-Transfer Application  
**Audit Date:** October 2026  
**Auditor:** Primary Engineering Agent (Antigravity)  
**Status:** In-Depth Inspection Completed  

---

## 1. Overview of Discovery in FastDrop

Peer discovery is the mechanism by which two devices on the same wireless local network find each other without an Internet connection, cloud rendezvous service, or manual IP entry.

In FastDrop, discovery currently exists in two completely separate implementations:
1. **The Native Rust UDP Discovery Subsystem (`fastdrop-discovery`)**:
   - Implements binary beacon serialization with magic header `FDBD`.
   - Uses non-blocking UDP sockets and an in-memory thread-safe `PeerRegistry`.
   - Passes unit tests for encoding, decoding, registry expiration, and loopback exchange.
2. **The Node.js In-Memory Discovery Bridge (`server.js`)**:
   - Implements HTTP REST registration (`/api/discovery/register`), polling (`/api/discovery/peers`), and heartbeat tracking.
   - Used by the web client.

---

## 2. Rust UDP Discovery Audit (`fastdrop-discovery`)

### 2.1 Wire Packet Structure
```text
┌─────────────────┬─────────────────────────────────────────────────────────┐
│ Magic (4 Bytes) │               JSON Payload (Variable Length)            │
│     "FDBD"      │ {"protocol_version":"0.1","peer":{...},"nonce":12345}   │
└─────────────────┴─────────────────────────────────────────────────────────┘
```

- **Magic Header:** `FDBD` (`[0x46, 0x44, 0x42, 0x44]`). Prevents processing of arbitrary UDP noise or packets from other applications.
- **Payload Schema:**
  ```json
  {
    "protocol_version": "0.1",
    "peer": {
      "peer_id": "dev-a1b2c3d4",
      "display_name": "Shubham's Laptop",
      "device_type": "Desktop",
      "addresses": ["192.168.1.105:42426"],
      "capabilities": {
        "supports_wifi_direct": false,
        "supports_wifi_aware": false,
        "supports_quic": false,
        "preferred_transport": "LocalNetwork",
        "max_chunk_size": 16777216
      },
      "last_seen_epoch_ms": 1728300000000
    },
    "nonce": 987654321
  }
  ```

### 2.2 Peer Registry Lifecycle
- `PeerRegistry` maintains a `HashMap<String, PeerInfo>`.
- `register_peer()` records or updates a peer's `last_seen_epoch_ms`.
- `active_peers(ttl)` filters out peers whose last seen timestamp exceeds the TTL (default 30 seconds).
- `prune_expired(ttl)` removes dead entries to prevent memory unbounded growth.

### 2.3 UDP Socket Implementation
- `DiscoverySocket::bind("0.0.0.0:42425")` creates a non-blocking `UdpSocket`.
- `send_beacon()` transmits the encoded packet to a target `SocketAddr` (e.g., `255.255.255.255:42425`).
- `recv_beacon()` attempts non-blocking read into a 4 KB buffer, parses magic and JSON, and returns `Option<(DiscoveryBeacon, SocketAddr)>`.

---

## 3. Discovered Gaps & Networking Realities

### 3.1 Missing Active Background Daemon
- In the current core, `DiscoverySocket` has methods, but **no active loop or thread is running**.
- To work in a real application:
  - **Broadcaster Worker:** A background thread must broadcast a beacon once every 2 to 3 seconds while in "Receive" or "Discovery" mode.
  - **Listener Worker:** A background thread must continuously poll `recv_beacon()`, update `PeerRegistry`, and notify the application controller.

### 3.2 Broadcast vs. Multicast on Real Wi-Fi
- The documentation in `docs/` and `FASTDROP_PROJECT_ANALYSIS/` references multicast IP `239.255.60.60:53530`.
- **Field Networking Reality:**
  - Many consumer Wi-Fi routers enable IGMP Snooping or aggressively filter IPv4 multicast to conserve airtime.
  - Subnet UDP Broadcast (`255.255.255.255` or interface-specific broadcast e.g. `192.168.1.255`) is significantly more reliable across diverse routers, phone hotspots, and guest networks.
  - **Recommendation:** FastDrop should broadcast to `255.255.255.255:42425` as the primary mechanism, with multicast as secondary.

### 3.3 AP Client Isolation & Manual Fallback
- On some enterprise or public Wi-Fi networks (hotels, cafes, universities), **AP Client Isolation** is enabled on the router, which blocks all direct peer-to-peer traffic between wireless stations.
- Under AP Client Isolation, UDP beacons will not reach other devices.
- **Required Mitigation:** FastDrop must provide:
  1. A clear UI diagnostic if no devices are discovered ("Check if AP isolation is on").
  2. Mobile Hotspot recommendation ("One device turn on Wi-Fi hotspot, other connect to it").
  3. QR code fallback containing the receiver's local IP address and port.
  4. Manual IP input option.

---

## 4. Comparison: Native UDP Discovery vs. `server.js` Bridge

| Dimension | Native Rust Discovery (`fastdrop-discovery`) | Current `server.js` Discovery |
| :--- | :--- | :--- |
| **Network Primitive** | UDP Subnet Broadcast (`:42425`) | HTTP REST + SSE over TCP (`:8080`) |
| **Topology** | Pure Peer-to-Peer direct | Centralized relay (all poll 1 server) |
| **External Dependency**| None (Zero external dependencies) | Requires Node.js daemon running |
| **Peer Identity** | Ephemeral `peer_id` + `display_name` | Ephemeral `deviceId` + `pin` |
| **Stale Detection** | Sliding window 30s TTL in `PeerRegistry` | 120s sliding window on server |
| **Target Architecture**| **PRODUCTION TARGET** | **DEVELOPMENT FALLBACK ONLY** |

---

## 5. Discovery Implementation Action Plan

1. Create a `DiscoveryManager` inside the application controller.
2. Spawn a background thread running a broadcast ticker (every 2.5s) while discovery is active.
3. Spawn a background listener thread listening on `0.0.0.0:42425` with `SO_BROADCAST` enabled.
4. Integrate interface address enumeration (`local_ip_address` or similar) so beacons include the device's actual reachable local IP.
5. Feed discovered peers directly into the application controller state machine and emit events to the UI.
