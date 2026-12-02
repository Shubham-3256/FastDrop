# FastDrop Accessibility Guidelines

- **High Contrast**: Meets WCAG 2.1 AA standards for text and button contrast ratios.
- **ARIA Attributes**: All interactive elements, tabs, modals, and file drop areas include proper `role`, `aria-label`, and `aria-expanded` state tags.
- **Reduced Motion**: Respects `prefers-reduced-motion` CSS rules by disabling continuous radar animations when requested by the OS.
- **Screen Reader Navigation**: Logical focus order with explicit labels for file sizes, progress percentages, and speed badges.
