# FastDrop 2.0 — Known Issues & Limitations

1. **Physical Two-Device Wireless Testing Pending Hardware**
   - `adb devices` reported zero attached Android devices on this build workstation, and no second Windows/macOS/Linux host was available on the local network for automated two-machine Wi-Fi or hotspot tests.
   - Multi-device discovery and Android APK runtime behavior (SAF picker, MulticastLock, Foreground Service notification) are verified at compile/APK-packaging level cleanly, and await live testing on a physical phone.

2. **Android Build Format (Debug vs Play Store Signed Release)**
   - Built APK (`clients/desktop/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`) is a debug build because no Android release signing keystore (`keystore.properties`) is configured in the repository.

3. **Windows GNU Toolchain Used Instead of MSVC / WiX**
   - The workstation builds with `stable-x86_64-pc-windows-gnu` and WinLibs MinGW-w64 because MSVC Build Tools (`link.exe`) is not installed. Therefore `cargo build --release` produces standalone executables (`fastdrop-desktop.exe`, `fastdrop-cli.exe`) rather than MSI/NSIS installers, and `.cargo/config.toml` passes `-Wl,--exclude-all-symbols` to avoid PE COFF export symbol overflow.

4. **Desktop Bundle Chunk Size Warning**
   - `vite build` notes `dist/assets/index-*.js` (`598 KB`, `190.8 KB` gzipped) exceeds Vite's default 500 KB warning threshold because `qrcode`, `jsqr`, `lucide-react`, and `motion` are bundled together cleanly offline (zero external CDN requests). Future releases can split `QrScannerModal` via `React.lazy()`.

5. **Unverified Target OS Platforms**
   - **Linux, macOS, and iOS** contain structural Rust/adapter support only and remain **Unverified** until compiled and tested on native hardware.

6. **Experimental Alternative Transports**
   - `fastdrop-transport-quic`, `fastdrop-transport-http-fallback`, `fastdrop-transport-wifi-aware`, and `fastdrop-transport-wifi-direct` remain isolated experimental capability crates outside the stable HTTPS-over-TCP transfer path.
