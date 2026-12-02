# FastDrop Web Client Architecture

The FastDrop Web Client provides a high-performance, offline wireless file-sharing interface styled with a VisionOS glassmorphic design system.

---

## Directory Structure & Refactored Modules

The frontend source code is cleanly split into focused, decoupled modules in `src/`, eliminating the monolithic 3,000-line codebases.

```
web-client/
├── index.html                 # Main application HTML entry point
├── styles.css                 # Generated bundle (served to browsers & embedded in binary)
├── app.js                     # Generated bundle (served to browsers & embedded in binary)
├── qrcode.min.js              # Standalone QR code generator engine
├── README.md                  # Frontend architectural documentation
└── src/
    ├── css/                   # Modular Stylesheets
    │   ├── 01-variables.css   # Color tokens, glassmorphic surfaces, dark/light themes
    │   ├── 02-base.css        # Resets, ambient luminous background mesh, floating orbs
    │   ├── 03-app-shell.css   # App container, header bar, brand, profile pill, icon buttons
    │   ├── 04-view-home.css   # Hero block, action cards (Send/Receive), network banners
    │   ├── 05-view-select.css # Category filters, file drop zone, selected queue list
    │   ├── 06-view-radar.css  # VisionOS animated sonar radar, sweep beam, nearby peer orbs
    │   ├── 07-view-pairing.css# 6-digit PIN boxes, pairing countdown timer, status alerts
    │   ├── 08-view-transfer-hud.css # Live telemetry HUD, MB/s sparkline SVG, chunk bitmap grid
    │   ├── 09-view-complete.css# Batch transfer completion screen, received items cards
    │   ├── 10-view-receiver.css# Receiver mode, session PIN, mobile connection QR modal
    │   ├── 11-view-settings.css# Settings section cards, auto-accept toggle, diagnostics
    │   ├── 12-modals.css      # Modal overlays, frosted backdrops, modal cards
    │   ├── 13-profile.css     # Device profile avatar picker grid, nickname input
    │   ├── 14-view-history.css# Transfer history list, filter pills, history item cards
    │   └── 15-responsive.css  # Mobile and tablet responsive adaptations (100dvh, safe area)
    │
    └── js/                    # Modular Logic Subsystems
        ├── 01-header.js       # File banner & DOMContentLoaded wrapper start
        ├── 02-state.js        # Reactive appState, API_BASE resolution, Tauri IPC bridge
        ├── 03-api.js          # REST API client (health, discovery, pairing, local & stream upload)
        ├── 04-sse.js          # Reusable SSE manager & real-time room event dispatcher
        ├── 05-dom.js          # Cached DOM element selectors map
        ├── 06-navigation.js   # View routing (showView), history/settings toggle handlers
        ├── 07-profile.js      # Device profile editor, avatar picker, header pill synchronization
        ├── 08-trusted-devices.js # Trusted device management, automatic approval logic
        ├── 09-history.js      # Transfer history persistence, filtering, clear history
        ├── 10-duplicates.js   # Duplicate file detection, non-blocking auto-fallback resolution
        ├── 11-crypto.js       # PBKDF2/Web-Crypto session key derivation helper
        ├── 12-startup-network.js # Healthcheck bootstrap, Wi-Fi hotspot auto-prompt banner
        ├── 13-file-selection.js # Native file picker, drag & drop, folder selection, file queue
        ├── 14-discovery.js    # Nearby peers polling, sonar radar orb rendering, peer cards
        ├── 15-pairing.js      # PIN pairing handshake, initiate pair, manual PIN modal
        ├── 16-receiver.js     # Receiver session lifecycle, incoming request modal, QR code
        ├── 17-hud-telemetry.js# Live HUD speed telemetry, SVG sparkline drawing, chunk bitmap grid
        ├── 18-upload-engine.js# Sequential priority queue upload loop, progress calculations
        ├── 19-receiver-transfer.js # Incoming stream progress listener, FILE_AVAILABLE handler
        ├── 20-completion.js   # Batch completion screen, file cards, download link resolution
        ├── 21-qr-scanner.js   # Real camera QR scanner modal, laser animation, video stream
        ├── 22-settings.js     # Dark/light theme toggles, diagnostics modal
        └── 23-utilities-bootstrap.js # QR renderer, byte formatting, initialization trigger
```

---

## Development & Build Workflow

### 1. Instant Build (< 15ms)
To merge changes from `src/` into the production assets:
```powershell
node build-frontend.js
```

### 2. Live Auto-Watch Mode (Recommended for Development)
To automatically re-bundle on file save while you work:
```powershell
node build-frontend.js --watch
```

### 3. Debugging Benefits
- **Targeted Editing**: Want to fix a pairing issue? Open `src/js/15-pairing.js`. Want to tune the HUD chunk grid? Open `src/js/17-hud-telemetry.js`.
- **Zero Monoliths**: Every file is focused and typically 100–300 lines long.
- **Syntax Validation**: `build-frontend.js` validates syntax with `node -c` on every save, preventing runtime syntax bugs.
- **Binary Compatibility**: Both `FastDrop.exe` (Rust embedded server) and `FastDrop.apk` (Android WebView) continue to function identically with zero build breakage.
