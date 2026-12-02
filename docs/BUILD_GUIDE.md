# FastDrop 2.0 — Build Guide

## 1. Prerequisites

- **Rust Toolchain**: `rustc` / `cargo` (`1.100.1+`, `rustup`), components `rustfmt` and `clippy`.
  - **Windows MSVC**: Visual Studio Build Tools (`link.exe`, Windows SDK) OR
  - **Windows GNU (Verified on this host)**: `stable-x86_64-pc-windows-gnu` with WinLibs MinGW-w64 (`gcc`/`ld`). See `.cargo/config.toml` and `scripts/check.ps1`.
- **Node.js & npm**: Node.js `v20+` (`v24.18.0` verified) for building the React + TypeScript + Vite frontend under `clients/desktop`.
- **Android Builds (Optional for mobile)**:
  - **JDK 17+**: Eclipse Adoptium Temurin JDK 17 (`JAVA_HOME`)
  - **Android SDK + NDK**: Android SDK Platform Tools + NDK `26.3.11579264` (`ANDROID_HOME`, `NDK_HOME`)
  - **Rust Android Target**: `rustup target add aarch64-linux-android`

---

## 2. Verification Checks (`fmt`, `clippy`, `test`)

Run the full workspace verification script from `D:\NEW_PROJECT`:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\check.ps1
```

Or run each suite individually:

```powershell
# Rust formatting, strict Clippy (-D warnings), and workspace tests
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace

# Frontend unit & UI component tests + production build
cd clients\desktop
npm install
npm test
npm run build
```

---

## 3. Building Desktop & CLI Release Executables (Windows)

```powershell
cd D:\NEW_PROJECT\clients\desktop
npx tauri build --no-bundle -- --features custom-protocol

cd D:\NEW_PROJECT
cargo build --release -p fastdrop-cli
```

Output binaries:
- `target\release\fastdrop-cli.exe` — Standalone headless CLI (`receive`, `send`, `discover`, `diagnostics`, `benchmark`)
- `target\release\fastdrop-desktop.exe` — Tauri v2 desktop application embedding the `clients\desktop\dist` frontend

Configure Windows Defender Firewall (elevated prompt):

```cmd
scripts\setup_firewall.bat
```

Opens inbound TCP `53317` (HTTPS transfer), UDP `53318` (Multicast/Broadcast discovery), and TCP `53319` (optional Browser Gateway).

---

## 4. Building the Android APK

Run `build_apk.bat` from `D:\NEW_PROJECT` or invoke Tauri Android CLI directly:

```powershell
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:NDK_HOME = "$env:LOCALAPPDATA\Android\Sdk\ndk\26.3.11579264"
$env:Path = "C:\Users\sankh\.cargo\bin;$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;" + $env:Path

cd D:\NEW_PROJECT\clients\desktop
npx tauri android build --apk --target aarch64
```

Generated APK artifacts appear under `clients\desktop\src-tauri\gen\android\app\build\outputs\apk\`.

