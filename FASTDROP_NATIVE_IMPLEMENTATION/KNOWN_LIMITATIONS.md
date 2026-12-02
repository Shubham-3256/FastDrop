# FASTDROP — KNOWN LIMITATIONS & HONEST TECHNICAL CONSTRAINTS

## 1. Overview

Per project guidelines, FastDrop strictly disallows fake functionality. This document details the precise real-world limitations and current boundaries of the implementation.

---

## 2. Platform & Transport Limitations

### 2.1 Wi-Fi Direct & Wi-Fi Aware Hardware Adapters
- **Current State**: The repository provides formal transport abstractions in `transports/fastdrop-transport-wifi-direct` and `transports/fastdrop-transport-wifi-aware`.
- **Limitation**: Windows WinRT Wi-Fi Direct APIs (`Windows.Devices.WiFiDirect`) require specific Wi-Fi adapter driver support and elevation. In this release, transport selection automatically selects the **Local Network TCP Transport**, which operates across all local Wi-Fi networks, mobile hotspots, and ethernet connections without requiring special wireless card driver modes.

### 2.2 Android & iOS Frontends
- **Current State**: The underlying Rust protocol, crypto, and streaming storage crates compile for mobile targets (`aarch64-linux-android`, `aarch64-apple-ios`).
- **Limitation**:
  - Android native UI (Kotlin Activity + JNI FFI bindings) requires the Android SDK, NDK, and Gradle toolchain, which are not installed on this Windows engineering environment.
  - iOS native UI (Swift + SwiftUI + Multipeer Connectivity) requires a macOS host with Xcode and Apple Developer signing certificates.

### 2.3 Browser Camera QR Code Scanning
- **Current State**: Visual QR codes are generated dynamically using SVG.
- **Limitation**: Real in-browser camera scanning via `navigator.mediaDevices.getUserMedia` requires a secure HTTPS context or localhost in modern browsers. When accessed over plain HTTP from a secondary device (e.g., `http://192.168.1.10:8080`), browser security policies block camera access. FastDrop provides 6-digit visual PIN pairing as the primary robust pairing mechanism.

### 2.4 Unicast Loopback Discovery on Windows
- **Current State**: UDP broadcast operates on `255.255.255.255:42425` and `127.0.0.1:42425`.
- **Limitation**: Windows socket stacks restrict multiple applications from binding the exact same UDP port without specific socket sharing flags. The native desktop app and CLI handle this gracefully by falling back to direct endpoint input when two instances run concurrently on the exact same physical machine.
