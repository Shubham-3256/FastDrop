interface BrandMarkProps {
  compact?: boolean;
  size?: "sm" | "lg";
}

export function BrandSymbol({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        width="32"
        height="32"
        rx="8"
        fill="#0A0A0A"
        stroke="currentColor"
        strokeOpacity="0.18"
      />
      <path
        d="M8.5 12H22.5L18.5 8"
        stroke="#C6FF00"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M23.5 20H9.5L13.5 24"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandWordmark({ compact = false, size = "lg" }: BrandMarkProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <BrandSymbol size={compact ? 28 : 30} />
      {!compact && (
        <span
          className={`font-bold tracking-tight lowercase text-[var(--text-primary)] ${
            size === "lg" ? "text-[30px] leading-none" : "text-[26px] leading-none"
          }`}
        >
          fastdrop
          <span
            className="inline-block rounded-[2px] text-[var(--accent)] drop-shadow-[0_0_0_rgba(0,0,0,0)]"
            style={{
              textShadow: "0 0 1px rgba(10,10,10,0.45)",
            }}
          >
            .
          </span>
        </span>
      )}
    </span>
  );
}

