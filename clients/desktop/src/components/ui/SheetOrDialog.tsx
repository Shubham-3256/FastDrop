import { useEffect, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";

interface SheetOrDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidthClass?: string;
}

export function SheetOrDialog({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = "md:max-w-md",
}: SheetOrDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-sheet-title"
          className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70"
          />

          <motion.div
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            className={`relative z-10 w-full rounded-t-[20px] border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-[var(--shadow-lg)] md:rounded-[18px] md:p-6 ${maxWidthClass}`}
            style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
          >
            {/* Mobile drag handle indicator */}
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[var(--border-strong)] md:hidden" />

            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="modal-sheet-title"
                  className="text-[19px] font-semibold leading-tight text-[var(--text-primary)]"
                >
                  {title}
                </h2>
                {subtitle && (
                  <p className="mt-1 truncate text-[13px] text-[var(--text-secondary)]">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={onClose}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[9px] border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-[0.97]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

