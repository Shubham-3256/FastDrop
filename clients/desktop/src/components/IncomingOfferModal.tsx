import { useState } from "react";
import { ArrowDownLeft, Check, FolderOpen, ShieldCheck, X } from "lucide-react";
import { useFastDropStore } from "../store/useFastDropStore";
import { formatBytes, humanSaveLocation } from "../utils/format";
import { Button } from "./ui/Button";
import { SheetOrDialog } from "./ui/SheetOrDialog";

export function IncomingOfferModal() {
  const offer = useFastDropStore((s) => s.incomingOffer);
  const deviceInfo = useFastDropStore((s) => s.deviceInfo);
  const acceptIncomingOffer = useFastDropStore((s) => s.acceptIncomingOffer);
  const rejectIncomingOffer = useFastDropStore((s) => s.rejectIncomingOffer);
  const [trustDevice, setTrustDevice] = useState(false);
  const [busy, setBusy] = useState(false);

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
    <SheetOrDialog
      open={Boolean(offer)}
      onClose={() => void handleReject()}
      title="Incoming transfer"
      subtitle={offer ? `From ${offer.senderAlias}` : undefined}
    >
      {offer && (
        <div className="fd-incoming-enter space-y-4">
          <div className="flex items-center gap-3 rounded-[12px] border border-[var(--accent)]/40 bg-[var(--surface-elevated)] p-3.5">
            <ArrowDownLeft className="fd-receive-arrow fd-receive-arrow--incoming h-6 w-6 shrink-0" strokeWidth={1.75} />
            <div className="min-w-0 flex-1">
              <div title={offer.firstFile} className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                {offer.firstFile}
              </div>
              <div className="tabular-nums text-[13px] text-[var(--text-secondary)]">
                {offer.totalFiles} item{offer.totalFiles === 1 ? "" : "s"} ·{" "}
                {formatBytes(offer.totalBytes)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[12px] text-[var(--text-muted)]">
            <FolderOpen className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            <span className="truncate">
              Save to {humanSaveLocation(deviceInfo?.downloadDir, deviceInfo?.platform)}
            </span>
          </div>

          {offer.senderDeviceId && offer.senderFingerprint && (
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={trustDevice}
                onChange={(e) => setTrustDevice(e.target.checked)}
                className="h-4 w-4 accent-[#0A0A0A]"
              />
              <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>Always accept transfers from {offer.senderAlias}</span>
            </label>
          )}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <Button
              variant="outline"
              size="lg"
              disabled={busy}
              onClick={() => void handleReject()}
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
              <span>Decline</span>
            </Button>
            <Button
              variant="primary"
              size="lg"
              disabled={busy}
              onClick={() => void handleAccept()}
            >
              <Check className="h-4 w-4" strokeWidth={2} />
              <span>Accept</span>
            </Button>
          </div>
        </div>
      )}
    </SheetOrDialog>
  );
}
