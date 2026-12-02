# Platform Support

## Support Policy

FASTDROP will only claim support for capabilities that can be implemented and tested on each platform. When an operating system restricts direct wireless control, FASTDROP must document the limitation and select the strongest available fallback.

## Initial Platform Targets

| Platform | Initial target | Native client direction | Status |
| --- | --- | --- | --- |
| Android | Android 8.0+ preferred baseline for Wi-Fi Aware exploration; Android 13+ requires additional nearby Wi-Fi permission handling | Kotlin UI plus Rust core | Feasibility phase |
| Windows | Windows 10/11 primary target; Windows 8+ has Wi-Fi Direct APIs but modern testing should target supported Windows releases | Rust/Tauri or native Rust UI | Feasibility phase |
| Linux | Modern desktop Linux with NetworkManager or platform-specific networking support | Rust/Tauri or native Rust UI | Feasibility phase |
| macOS | Modern macOS with local network permissions and Apple networking frameworks | Rust/Tauri or Swift UI plus Rust core | Feasibility phase |
| iOS/iPadOS | Modern iOS/iPadOS with Multipeer Connectivity and local network permissions | Swift UI plus Rust core where practical | Feasibility phase |
| Browser | Chromium, Firefox, and Safari capability review required | Local web client | Feasibility phase |

## Android Notes

Android supports Wi-Fi Direct APIs for discovering and connecting to nearby devices without requiring a network or hotspot. The official Android documentation states that Wi-Fi Direct uses standard Java sockets and still requires the Android `INTERNET` permission even though it does not require Internet connectivity.

Android 13/API 33 and higher require `NEARBY_WIFI_DEVICES` for many Wi-Fi APIs. Older versions may still require location-related permissions for Wi-Fi discovery behavior. Runtime permission handling must be part of the Android client design.

Wi-Fi Aware is available starting with Android 8.0/API 26 on devices that include hardware and vendor support. FASTDROP must detect availability at runtime rather than assuming all Android devices support it.

## Windows Notes

Microsoft documents Wi-Fi Direct support through Windows APIs. Older desktop Wi-Fi Direct APIs were introduced with Windows 8 and Windows Server 2012, but user pairing and device capability can affect usability. FASTDROP should treat Wi-Fi Direct as a capability to detect and test, not a guaranteed transport.

Windows local-network transfer over normal Wi-Fi TCP/QUIC is likely the first desktop transport target.

## Apple Platform Notes

Apple's Multipeer Connectivity framework supports discovery and communication with nearby devices. Apple documents use of infrastructure Wi-Fi, peer-to-peer Wi-Fi, and Bluetooth personal area networks on iOS; macOS also includes Ethernet as an underlying transport, but FASTDROP must not require Ethernet.

iOS and iPadOS apps using local network discovery need the appropriate local network and Bonjour declarations. FASTDROP must not assume low-level Wi-Fi Direct control on iOS.

## Linux Notes

Linux support is feasible for local-network TCP/QUIC transfer and mDNS discovery. Wi-Fi Direct support depends on hardware, drivers, supplicant configuration, desktop permissions, and distribution packaging. Linux Wi-Fi Direct should be treated as an advanced platform-specific transport after the core protocol is stable.

## Browser Notes

Browser fallback can provide a local web interface hosted by a native FASTDROP app. Browser APIs vary by secure-context rules, browser, and platform. A browser fallback must not become an unauthenticated HTTP download mode.

The likely first browser fallback is:

- Native app hosts a local authenticated page.
- Receiver opens the page through QR/manual URL.
- Browser downloads through an authenticated session.
- Security code confirms the pairing.

WebRTC data channels may support peer-to-peer file transfer, but browser-only offline discovery and signaling remain constrained. A native local host remains the safer first target.

## Minimum Support Decision

Final minimum OS versions are not locked yet. They must be decided after Phase 0 research and proof-of-capability tests.

Initial engineering assumption:

- Android: Android 8.0+ target for Wi-Fi Aware-capable devices, with broader Android support through Wi-Fi Direct/local-network fallback where practical.
- Windows: Windows 10/11 first.
- Linux: recent desktop distributions first.
- macOS: recent supported macOS releases first.
- iOS/iPadOS: recent supported releases using Apple-approved peer/local networking APIs.
- Browser: modern evergreen browsers only.

## Official References

- Android Wi-Fi Direct: https://developer.android.com/develop/connectivity/wifi/wifi-direct
- Android Wi-Fi Aware: https://developer.android.com/develop/connectivity/wifi/wifi-aware
- Android nearby Wi-Fi permissions: https://developer.android.com/develop/connectivity/wifi/wifi-permissions
- Microsoft Wi-Fi Direct API overview: https://learn.microsoft.com/en-us/windows/win32/nativewifi/about-the-wi-fi-direct-api
- Windows WiFiDirect namespace: https://learn.microsoft.com/en-us/uwp/api/windows.devices.wifidirect
- Apple Multipeer Connectivity: https://developer.apple.com/documentation/multipeerconnectivity
- MDN WebRTC API: https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API
- MDN Secure Contexts: https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts

