import { useState } from "react";
import { ArrowDownToLine, ShieldCheck, X } from "lucide-react";
import { useFastDropStore } from "../store/useFastDropStore";
import { formatBytes, shortFingerprint } from "../utils/format";

export function IncomingOfferModal() {
  const offer = useFastDropStore((s) => s.incomingOffer);
  const acceptIncomingOffer = useFastDropStore((s) => s.acceptIncomingOffer);
  const rejectIncomingOffer = useFastDropStore((s) => s.rejectIncomingOffer);
  const [trustDevice, setTrustDevice] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!offer) return null;

  const handleAccept = async () => {
    setBusy(true);
    try {
      await acceptIncomingOffer(trustDevice);
    } finally {
      setBusy(false);
      setTrustDevice(false);
    }
  };

  const handleReject = async () => {
    setBusy(true);
    try {
      await rejectIncomingOffer();
    } finally {
      setBusy(false);
      setTrustDevice(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="incoming-offer-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/15 text-[var(--primary)]">
              <ArrowDownToLine className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="incoming-offer-title"
                className="text-base font-semibold text-[var(--text-primary)]"
              >
                Incoming Transfer Request
              </h2>
              <p className="truncate text-xs text-[var(--text-secondary)]">
                From <strong className="text-[var(--text-primary)]">{offer.senderAlias}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Decline transfer"
            disabled={busy}
            onClick={() => void handleReject()}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--background)] p-3.5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-secondary)]">Items</span>
            <span className="font-semibold text-[var(--text-primary)]">
              {offer.totalFiles} file{offer.totalFiles === 1 ? "" : "s"} ({formatBytes(offer.totalBytes)})
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-secondary)]">First File</span>
            <span className="max-w-[220px] truncate font-medium text-[var(--text-primary)]">
              {offer.firstFile}
            </span>
          </div>
          {offer.senderFingerprint && (
            <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2 text-xs">
              <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
                TLS Fingerprint
              </span>
              <code className="font-mono text-[var(--accent)]">
                {shortFingerprint(offer.senderFingerprint)}
              </code>
            </div>
          )}
        </div>

        {offer.senderDeviceId && offer.senderFingerprint && (
          <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={trustDevice}
              onChange={(e) => setTrustDevice(e.target.checked)}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            <span>Trust {offer.senderAlias} for future transfers without prompting</span>
          </label>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleReject()}
            className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--error)] hover:text-[var(--error)]"
          >
            Decline
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAccept()}
            className="min-h-[44px] rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--primary-hover)]"
          >
            Accept Files
          </button>
        </div>
      </div>
    </div>
  );
}

