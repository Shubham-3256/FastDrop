# FastDrop 2.0 — Platform Compatibility Matrix

> Only configurations verified on actual hardware or executed test runs are marked Verified. Unverified operating systems/devices are explicitly labeled **Unverified**.

| Platform | Target Role | Build Status | Runtime / Hardware Verification | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Windows 10 / 11 (`x86_64`)** | Desktop GUI (`fastdrop-desktop`) + CLI (`fastdrop-cli`) | **Verified Built** | **Loopback Verified** (all Rust unit/E2E/security/gateway tests + Vite/Playwright UI pass; LAN Wi-Fi two-device verification pending second physical Windows host) | Uses Tauri v2 WebView2, `rfd` native file/folder pickers, Windows Defender script (`scripts/setup_firewall.bat`) |
| **Android (`arm64-v8a`)** | Mobile App (Tauri v2 Android) | **Build in Progress / APK Generated** | **Unverified on Physical Device** (`adb devices` detected 0 attached devices during build session) | Includes `MulticastLock`, SAF `ACTION_OPEN_DOCUMENT` / `ACTION_OPEN_DOCUMENT_TREE` streaming stage bridge, `FastDropTransferService` (`dataSync`), and Android 13+ notification/media permissions |
| **Linux (`x86_64` / `aarch64`)** | Desktop / CLI | **Unverified** (structural support only) | **Not Tested** | Uses cross-platform `fastdrop-core`, `if-addrs`, `rfd`, and `xdg-open` |
| **macOS (`x86_64` / `arm64`)** | Desktop / CLI | **Unverified** (structural support only) | **Not Tested** | Requires Apple macOS host + Xcode toolchain |
| **iOS (`arm64`)** | Mobile App | **Unverified** (structural support only) | **Not Tested** | Requires macOS + Xcode + Apple Developer provisioning |
| **Browser Peers (LAN)** | Zero-install peer upload/download | **Verified via HTTP Test** | **Verified on Localhost** via `BrowserGatewayServer` automated test | Disabled by default; secured with 12-char ephemeral session token and strict filename sanitization |

---

## Real-Device Verification Checklist (Windows ↔ Android)

When connecting a physical Android phone on the same Wi-Fi network or hotspot:

1. Run `scripts\setup_firewall.bat` as Administrator on Windows so TCP `53317`/`53319` and UDP `53318` are permitted on both Private and Public profiles.
2. Install the APK on the Android phone (`adb install -r <apk>`).
3. Launch FastDrop on both Windows and Android and open **Settings → Network & Storage Diagnostics** to verify both report a physical LAN IP (e.g., `192.168.x.x`).
4. Confirm Android appears under Windows **Send → Nearby Devices** (or add manually via **Connect IP** / **Scan QR**).
5. Send single file, multi-file folder, and pause/resume a `>= 100 MB` file across Wi-Fi; confirm receiver prompt, SHA-256 verification, and final file saved in Downloads.

