# FastDrop (`fastdrop.`) — UI/UX Design System

---

## 1. Creative Direction & Branding

- **Minimal Editorial Interface**: Clean typography, generous whitespace, flat hairline-divided sections, smooth motion, zero decorative clutter.
- **Wordmark**: `fastdrop.` (lowercase bold with acid lime `#C6FF00` trailing period and minimal geometric bidirectional transfer emblem).
- **Zero Internet Requirement**: All font files, QR encoder/decoder libraries, icons, and styles are bundled offline inside the application binary.

---

## 2. Strict Three-Primary-Color + Grayscale Token System

Primary palette: **Acid Lime (`#C6FF00`)**, **Black (`#0A0A0A`)**, and **White (`#FFFFFF`)** paired with neutral grayscale shades. No red, blue, purple, orange, or teal accent hues are introduced.

### Dark Theme (`data-theme="dark"`)
- `--bg`: `#0A0A0A`
- `--surface`: `#141414`
- `--surface-elevated`: `#1C1C1C`
- `--surface-hover`: `#222222`
- `--border`: `#292929`
- `--border-strong`: `#404040`
- `--text-primary`: `#FFFFFF`
- `--text-secondary`: `#A3A3A3`
- `--text-muted`: `#858585`

### Light Theme (`data-theme="light"`)
- `--bg`: `#FFFFFF`
- `--surface`: `#F5F5F5`
- `--surface-elevated`: `#FAFAFA`
- `--surface-hover`: `#EEEEEE`
- `--border`: `#E5E5E5`
- `--border-strong`: `#CCCCCC`
- `--text-primary`: `#0A0A0A`
- `--text-secondary`: `#626262`
- `--text-muted`: `#757575`

### Shared Accent Tokens
- `--accent`: `#C6FF00`
- `--accent-hover`: `#B5EB00`
- `--accent-pressed`: `#A6D600`
- `--accent-fg`: `#0A0A0A` *(ensures accessible high contrast; lime is never used as small text on white backgrounds)*

---

## 3. Typography (`Tiny5 Duo`)

- **Exact Family**: `'Tiny5 Duo'` (Variable `100..900`, normal & italic, designed by Stefan Schmidt, SIL Open Font License 1.1).
- **Local Bundled Assets**: 16 WOFF2 subsets (`src/assets/fonts/tiny5-duo-*.woff2`, `OFL.txt`) mapped in `src/assets/fonts/fonts.css`.
- **Scale & Metrics**:
  - Brand wordmark: `26–30px` (`fastdrop.`)
  - Desktop page headings: `34px`
  - Mobile page headings: `28px`
  - Section headings: `19px`
  - Body text: `14–15px`
  - Buttons: `13–15px`
  - Metadata / tabular stats: `12–13px` with `font-variant-numeric: tabular-nums`

---

## 4. Iconography

Exclusive **Lucide** icons (`strokeWidth={1.75}`, rounded caps/joins):
`ArrowUpRight`, `ArrowDownLeft`, `History`, `Settings2`, `Files`, `FolderPlus`, `Laptop`, `Smartphone`, `ScanLine`, `Wifi`, `ShieldCheck`, `RefreshCw`, `Pause`, `Play`, `X`, `Check`.

---

## 5. Layout, Spacing, Radii & Motion

- **Spacing Scale**: `4px`, `8px`, `12px`, `16px`, `24px`, `32px`, `48px`.
- **Radii**: Controls `9px`, Cards `14px`, Dialogs `18px`, Mobile Bottom Sheets `20px` top corners.
- **Navigation**: 4 primary destinations (`Send`, `Receive`, `History`, `Settings`).
  - Desktop (`>= 768px`): Compact expandable left navigation rail (`74px` / `196px`) + minimal sticky header + independently scrollable workspace + persistent expandable transfer bar.
  - Mobile (`< 768px`): Safe-area-aware top header + single-column scrollable content + fixed 4-tab bottom navigation (`min-height: 50px`, `safe-bottom-nav`) + spring bottom sheets.
- **Motion**: App entrance `300ms`, Page crossfade `200ms`, Nav indicator `250ms`, Button hover `150ms` / press `100ms scale(0.97)`, Progress track `150ms`, Completion check `400ms` path animation, Sheet spring `300–350ms`; respects `prefers-reduced-motion` and Settings **Smooth animations** toggle.
