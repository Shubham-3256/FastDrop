# FastDrop 2.0 — UI/UX Design System

---

## 1. Design Philosophy

- **Modern, Minimal, Functional**: Inspired by LocalSend's clarity and immediacy, with an independent FastDrop identity.
- **Strictly Prohibited**: Excessive gradients, heavy glassmorphism blurs, glowing neon orbs, decorative sonar radar animations, fake progress/chunk visualizations, and multi-step wizard clutter.

---

## 2. Color Tokens

### Dark Theme (`data-theme="dark"`)
```css
--background: #0D0F14;
--surface: #171A23;
--surface-elevated: #202431;
--border: #2B3040;
--primary: #6366F1;
--primary-hover: #818CF8;
--accent: #2DD4BF;
--text-primary: #F1F5F9;
--text-secondary: #94A3B8;
--success: #22C55E;
--warning: #F59E0B;
--error: #EF4444;
```

### Light Theme (`data-theme="light"`)
```css
--background: #F6F7FB;
--surface: #FFFFFF;
--surface-elevated: #EEF0F6;
--border: #E2E8F0;
--primary: #4F46E5;
--primary-hover: #4338CA;
--accent: #0D9488;
--text-primary: #111827;
--text-secondary: #64748B;
--success: #15803D;
--warning: #B45309;
--error: #DC2626;
```

---

## 3. Typography & Icons

- **Font Stack**: `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` (bundled locally or native system fallback — **no external Google Fonts CDN calls**).
- **Icons**: `lucide-react` exclusively for crisp, consistent 1.75px stroke iconography.
- **Motion**: Subtle `motion` transitions respecting `prefers-reduced-motion`.

---

## 4. Navigation & Responsive Breakpoints

- **4 Primary Destinations**: `Send`, `Receive`, `History`, `Settings` (with Diagnostics accessible in Settings and a persistent active-transfer drawer/banner).
- **Desktop (>= 768px)**: Compact left sidebar (`220px`) + main workspace + optional active transfer panel.
- **Mobile (320px – 767px)**: Fixed bottom navigation bar (`min-height: 56px`, `>= 44px` touch targets, `env(safe-area-inset-bottom)` support), zero horizontal overflow at `320px`, `360px`, `390px`, `430px`.

---

## 5. Accessibility

- Full keyboard navigation, visible `:focus-visible` rings (`2px solid var(--primary)`), semantic `<nav>`, `<main>`, `<button>`, `aria-label` on icon controls, `role="dialog"` on modals, and WCAG AA contrast ratios.

