import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "destructive";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--accent)] text-[var(--accent-fg)] border border-[#0A0A0A]/15 font-semibold hover:bg-[var(--accent-hover)] active:bg-[var(--accent-pressed)]",
  secondary:
    "bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border)] font-medium hover:bg-[var(--surface-hover)] hover:border-[var(--border-strong)]",
  outline:
    "bg-transparent text-[var(--text-primary)] border border-[var(--border-strong)] font-medium hover:bg-[var(--surface-hover)]",
  ghost:
    "bg-transparent text-[var(--text-secondary)] border border-transparent font-medium hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]",
  destructive:
    "bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)] font-medium",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-[36px] px-3 py-1.5 text-[13px] rounded-[8px]",
  md: "min-h-[44px] px-4 py-2 text-[14px] rounded-[9px]",
  lg: "min-h-[48px] px-5 py-2.5 text-[15px] rounded-[10px]",
};

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  disabled,
  className = "",
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  const hasPixelFill = variant !== "ghost";
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 transition-[background-color,border-color,color,transform] duration-[90ms] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 ${hasPixelFill ? `fd-pixel-btn fd-pixel-btn--${variant}` : ""} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {hasPixelFill && (
        <span className="fd-pixel-cols" aria-hidden="true">
          <span className="fd-pixel-col" />
          <span className="fd-pixel-col" />
          <span className="fd-pixel-col" />
          <span className="fd-pixel-col" />
          <span className="fd-pixel-col" />
          <span className="fd-pixel-col" />
          <span className="fd-pixel-col" />
        </span>
      )}
      <span className="fd-pixel-content">{children}</span>
    </button>
  );
}

