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

