import { useEffect } from "react";
import { MotionConfig } from "motion/react";
import { X } from "lucide-react";
import { ActiveTransferBanner } from "./components/ActiveTransferBanner";
import { IncomingOfferModal } from "./components/IncomingOfferModal";
import { NavShell } from "./components/NavShell";
import { useFastDropStore } from "./store/useFastDropStore";
import { HistoryView } from "./views/HistoryView";
import { ReceiveView } from "./views/ReceiveView";
import { SendView } from "./views/SendView";
import { SettingsView } from "./views/SettingsView";

export function App() {
  const activeTab = useFastDropStore((s) => s.activeTab);
  const toasts = useFastDropStore((s) => s.toasts);
  const dismissToast = useFastDropStore((s) => s.dismissToast);
  const initialize = useFastDropStore((s) => s.initialize);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let disposed = false;

    void initialize().then((fn) => {
      if (disposed) {
        fn();
      } else {
        cleanup = fn;
      }
    });

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [initialize]);

  return (
    <MotionConfig reducedMotion="user">
      <NavShell>
        <ActiveTransferBanner />
        {activeTab === "send" && <SendView />}
        {activeTab === "receive" && <ReceiveView />}
        {activeTab === "history" && <HistoryView />}
        {activeTab === "settings" && <SettingsView />}
      </NavShell>

      <IncomingOfferModal />

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed right-4 bottom-20 z-50 flex max-w-sm flex-col gap-2 md:bottom-5"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-lg ${
                t.kind === "error"
                  ? "border-[var(--error)]/50 bg-[var(--surface)] text-[var(--error)]"
                  : t.kind === "success"
                    ? "border-[var(--success)]/50 bg-[var(--surface)] text-[var(--success)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)]"
              }`}
            >
              <span className="leading-relaxed">{t.message}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(t.id)}
                className="shrink-0 opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </MotionConfig>
  );
}

export default App;

