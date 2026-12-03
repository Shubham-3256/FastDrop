import type { ReactNode } from "react";

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-5 py-8 text-center">
      <div className="mb-3 text-[var(--text-secondary)]">{icon}</div>
      <h3 className="text-[17px] font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-1.5 max-w-md text-[14px] text-[var(--text-secondary)]">{description}</p>
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function StatusBadge({
  tone = "neutral",
  children,
}: {
  tone?: "accent" | "neutral" | "emphasis";
  children: ReactNode;
}) {
  const styles =
    tone === "accent"
      ? "bg-[var(--accent)] text-[var(--accent-fg)] border border-[#0A0A0A]/15 font-semibold"
      : tone === "emphasis"
        ? "bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)] font-medium"
        : "bg-[var(--surface-elevated)] text-[var(--text-secondary)] border border-[var(--border)] font-medium";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] leading-5 ${styles}`}
    >
      {children}
    </span>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
  id,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  id?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <label htmlFor={id} className="block cursor-pointer text-[15px] font-medium text-[var(--text-primary)]">
          {label}
        </label>
        {description && (
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">{description}</p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-150 ${
          checked
            ? "border-[#0A0A0A]/20 bg-[var(--accent)]"
            : "border-[var(--border-strong)] bg-[var(--surface-elevated)]"
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full transition-transform duration-150 ${
            checked
              ? "translate-x-6 bg-[#0A0A0A]"
              : "translate-x-1 bg-[var(--text-secondary)]"
          }`}
        />
      </button>
    </div>
  );
}


export function PixelLoader({
  variant = "connecting",
  label,
}: {
  variant?: "connecting" | "reconnecting" | "verifying";
  label?: string;
}) {
  return (
    <span className="inline-flex items-center gap-2" role="status" aria-label={label ?? variant}>
      {variant === "reconnecting" ? (
        <span aria-hidden="true" className="inline-flex items-end gap-0.5">
          <span className="fd-pixel-dot h-2.5 w-1 rounded-[1px] bg-[var(--accent)]" />
          <span className="fd-pixel-dot fd-pixel-dot-2 h-1.5 w-1 rounded-[1px] bg-[var(--accent)]" />
          <span className="fd-pixel-dot fd-pixel-dot-3 h-2 w-1 rounded-[1px] bg-[var(--accent)]" />
        </span>
      ) : variant === "verifying" ? (
        <span aria-hidden="true" className="grid grid-cols-2 gap-0.5">
          <span className="fd-pixel-dot h-1.5 w-1.5 rounded-[1px] bg-[var(--accent)]" />
          <span className="fd-pixel-dot fd-pixel-dot-2 h-1.5 w-1.5 rounded-[1px] bg-[var(--accent)]" />
          <span className="fd-pixel-dot fd-pixel-dot-3 h-1.5 w-1.5 rounded-[1px] bg-[var(--accent)]" />
          <span className="fd-pixel-dot h-1.5 w-1.5 rounded-[1px] bg-[var(--accent)]" />
        </span>
      ) : (
        <span aria-hidden="true" className="inline-flex items-center gap-1">
          <span className="fd-pixel-dot h-1.5 w-1.5 rounded-[1px] bg-[var(--accent)]" />
          <span className="fd-pixel-dot fd-pixel-dot-2 h-1.5 w-1.5 rounded-[1px] bg-[var(--accent)]" />
          <span className="fd-pixel-dot fd-pixel-dot-3 h-1.5 w-1.5 rounded-[1px] bg-[var(--accent)]" />
        </span>
      )}
      {label && <span className="text-[12px] font-medium text-[var(--text-secondary)]">{label}</span>}
    </span>
  );
}

export function CompletionCheckmark({ label = "Completed" }: { label?: string }) {
  return (
    <span
      role="status"
      aria-label={label}
      className="fd-complete-pop inline-flex h-6 w-6 items-center justify-center rounded-[7px] bg-[var(--accent)] text-[#0A0A0A]"
    >
      <svg
        aria-hidden="true"
        className="h-3.5 w-3.5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20 6 9 17l-5-5" />
      </svg>
    </span>
  );
}
