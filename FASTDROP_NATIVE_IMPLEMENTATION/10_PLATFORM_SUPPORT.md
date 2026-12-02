# 10 — PLATFORM CAPABILITIES & SUPPORT MATRIX

**Target:** FastDrop Native Offline Wireless File-Transfer Application  
**Audit Date:** October 2026  
**Auditor:** Primary Engineering Agent (Antigravity)  
**Status:** Platform Capabilities & Adapter Strategy Formulated  

---

## 1. Cross-Platform Philosophy

FastDrop core logic (framing, crypto, transfer engine, storage validation) is **100% platform-independent Rust**.

However, local wireless networking, background execution, and file storage interact directly with operating system security policies, sandboxes, and hardware power managers. We employ a **Platform Adapter Pattern**: the Rust core remains pure, while platform-specific requirements are handled by dedicated OS adapters.

---

## 2. Platform Capability Breakdown

| Platform | Primary Transport | Peer Discovery | Storage Target | Background Transfer Strategy |
| :--- | :--- | :--- | :--- | :--- |
| **Windows 10/11** | Local Wi-Fi / Hotspot TCP | UDP Subnet Broadcast (`:42425`) | `%USERPROFILE%\Downloads\FastDrop` | Windows Execution State (`SetThreadExecutionState` prevents sleep) |
| **Android (API 26+)** | Local Wi-Fi / Hotspot TCP / Wi-Fi Direct | UDP Broadcast + MulticastLock | `Downloads/FastDrop` (MediaStore / SAF) | Android Foreground Service + `WIFI_LOCK` + `WAKE_LOCK` |
| **macOS (11.0+)** | Local Wi-Fi / Hotspot TCP | UDP Broadcast / Bonjour | `~/Downloads/FastDrop` | `NSProcessInfo` activity assertion |
| **Linux (X11/Wayland)**| Local Wi-Fi / Hotspot TCP | UDP Subnet Broadcast | `~/Downloads/FastDrop` | Systemd / Inhibit sleep |
| **iOS / iPadOS (14+)** | Local Wi-Fi TCP | UDP Broadcast / Network.framework | App Documents / Files integration | Local Network permission prompt; Foreground advisory |

---

## 3. Deep-Dive per Target Platform

### 3.1 Windows 10 & 11 (Primary Target)
- **Status:** **Tier 1 (First-Class Desktop Target)**
- **Networking:**
  - Standard Berkeley-style sockets via `std::net::TcpListener` and `UdpSocket`.
  - Loopback, local wireless adapters, and Wi-Fi mobile hotspot supported natively.
- **Firewall Integration:**
  - On first launch, Windows Firewall displays an authorization prompt for private networks.
  - If blocked by user, the app must display actionable diagnostic guidance ("Check Windows Defender Firewall -> Allow FastDrop on Private Networks").
- **Filesystem & Storage:**
  - NTFS / ReFS / FAT32.
  - `fastdrop-storage` strictly handles Windows path traversal, stripping drive letters (`C:`), Windows reserved devices (`CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9`), and trailing dots or whitespace.
- **Native UI:** Tauri utilizes the built-in Microsoft Edge WebView2 runtime (pre-installed on Windows 10/11).

---

### 3.2 Android (Mobile Target)
- **Status:** **Tier 1 Mobile Target**
- **Networking Realities:**
  - **Multicast & Broadcast Lock:** Android kernels by default drop incoming multicast and broadcast packets to save battery. The Android platform adapter must acquire a `WifiManager.MulticastLock`:
    ```kotlin
    val wifiManager = context.getSystemService(Context.WIFI_SERVICE) as WifiManager
    val lock = wifiManager.createMulticastLock("FastDropMulticastLock")
    lock.setReferenceCounted(true)
    lock.acquire()
    ```
  - **Permissions:** Android 13+ (API 33+) requires `NEARBY_WIFI_DEVICES`. Android 10–12 requires `ACCESS_FINE_LOCATION` to discover peers on Wi-Fi.
- **Storage Sandbox:**
  - Modern Android enforces Scoped Storage. FastDrop writes incoming files to the public `Download/FastDrop` collection via `MediaStore.Downloads` or the Storage Access Framework (SAF).
- **Background Execution:**
  - When the screen turns off or the app is minimized, Android aggressively throttles background processes.
  - Transfers must run under a **Foreground Service** with an ongoing notification showing transfer progress ("Transferring 4.2 GB / 10 GB - 78 MB/s") and hold `PowerManager.PARTIAL_WAKE_LOCK` and `WifiManager.WIFI_MODE_FULL_HIGH_PERF`.

---

### 3.3 iOS / iPadOS (Mobile Target)
- **Status:** **Tier 2 Mobile Target**
- **Networking Realities:**
  - **Local Network Privacy:** iOS 14+ requires an explicit `Info.plist` entry (`NSLocalNetworkUsageDescription`). When FastDrop first attempts UDP broadcast or TCP bind, iOS prompts the user: "FastDrop would like to find and connect to devices on your local network". If denied, all local networking fails immediately.
  - **Background Restrictions:** iOS does not permit general background networking for file transfers. If the user switches apps or locks the screen, iOS suspends network sockets after ~30 seconds.
  - **UI Guidance:** The iOS client must display a clear visual advisory during active transfers: "Please keep FastDrop open until transfer completes".

---

## 4. Platform Adapter Architecture

```text
                  ┌──────────────────────────────┐
                  │      FastDrop Core Engine    │
                  └──────────────┬───────────────┘
                                 │
                  ┌──────────────▼───────────────┐
                  │    Platform Adapter Trait    │
                  └──────────────┬───────────────┘
                                 │
         ┌───────────────────────┼───────────────────────┐
         ▼                       ▼                       ▼
┌──────────────────┐   ┌──────────────────┐   ┌──────────────────┐
│  WindowsAdapter  │   │  AndroidAdapter  │   │   AppleAdapter   │
│ - Sleep Inhibit  │   │ - MulticastLock  │   │ - LocalNet Perm  │
│ - Firewall Check │   │ - ForegroundSvc  │   │ - Screen KeepOn  │
│ - WebView2 Host  │   │ - Scoped Storage │   │ - File Sandbox   │
└──────────────────┘   └──────────────────┘   └──────────────────┘
```
