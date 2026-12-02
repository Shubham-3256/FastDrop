# FastDrop 2.0 — Troubleshooting Guide

## 1. Devices Not Showing Up Under Nearby Devices

1. **Same Network Check**: Confirm both devices are connected to the same Wi-Fi SSID (or one device is connected to the other's Mobile Hotspot).
2. **Router AP / Client Isolation**: Many public/campus/guest Wi-Fi networks and some dual-band routers block UDP multicast (`224.0.0.167:53318`) or device-to-device traffic.
   - **Workaround 1**: On the sender, enter the receiver's IP shown in **Receive** into **Connect IP** (e.g., `192.168.1.42` or `192.168.1.42:53317`).
   - **Workaround 2**: Scan the **Fast Pair QR** displayed on the **Receive** screen.
3. **Windows Defender Firewall (Public Profile)**: Windows defaults hotspot & unfamiliar Wi-Fi networks to **Public**, which blocks inbound connections.
   - Run `scripts\setup_firewall.bat` as Administrator.
4. **Virtual Network Adapters (VPN / WSL / Docker / Hyper-V)**:
   - Open **Settings → Network & Storage Diagnostics** and inspect detected interfaces. FastDrop prioritizes physical/hotspot adapters automatically, but VPN split-tunneling can intercept local routes.

---

## 2. Transfer Failed or Rejected

- **Approval Timeout (`120s`)**: Receiver must click **Accept Files** within 120 seconds when **Require Explicit Approval** is enabled. Trust frequent peers to skip future prompts.
- **Insufficient Storage (`507`)**: Receiver checks available free disk space before accepting an offer. Free space or change **Download Directory** in **Settings**.
- **SHA-256 Mismatch (`422`)**: Temporary `.fastdrop.part` files are automatically deleted if stream verification fails. Retry the transfer or verify disk health.
- **Duplicate Files**: Check **Settings → Duplicate Files** (`Keep Both`, `Replace`, or `Skip`).

---

## 3. Windows Build Linker Errors (MinGW-w64 vs MSVC)

If compiling on Windows without Visual Studio Build Tools (`link.exe`), `scripts\check.ps1` automatically selects `stable-x86_64-pc-windows-gnu` + WinLibs MinGW-w64, and `.cargo\config.toml` passes `-Wl,--exclude-all-symbols` to prevent PE COFF symbol table overflow in `fastdrop-desktop`.

---

## 4. Browser Sharing Portal Access

- Disabled by default for minimal attack surface.
- Enable in **Receive → Browser Sharing Portal** or **Settings**.
- Devices must provide the one-time 12-character access token (`/?token=<token>` or `x-gateway-token` header). Only files currently staged in your Send queue are downloadable.

