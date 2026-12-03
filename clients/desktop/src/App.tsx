import { useEffect } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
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
  const animationsEnabled = useFastDropStore((s) => s.animationsEnabled);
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
    <MotionConfig reducedMotion={animationsEnabled ? "user" : "always"}>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      >
        <NavShell transferBar={<ActiveTransferBanner />}>
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              className="fd-page-enter"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeTab === "send" && <SendView />}
              {activeTab === "receive" && <ReceiveView />}
              {activeTab === "history" && <HistoryView />}
              {activeTab === "settings" && <SettingsView />}
            </motion.div>
          </AnimatePresence>
        </NavShell>
      </motion.div>

      <IncomingOfferModal />

      {/* Monochrome + Acid Lime Toast Notifications */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed right-4 bottom-24 z-50 flex max-w-sm flex-col gap-2 md:bottom-6"
        >
          <AnimatePresence>
            {toasts.slice(-3).map((t) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.2 }}
                className={`flex items-start justify-between gap-3 rounded-[11px] border px-3.5 py-2.5 text-[13px] font-medium shadow-[var(--shadow-sm)] ${
                  t.kind === "success"
                    ? "border-[#0A0A0A]/20 bg-[var(--accent)] text-[#0A0A0A]"
                    : t.kind === "error"
                      ? "border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)]"
                }`}
              >
                <span className="leading-snug">{t.message}</span>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => dismissToast(t.id)}
                  className="shrink-0 opacity-75 hover:opacity-100"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </MotionConfig>
  );
}

export default App;
