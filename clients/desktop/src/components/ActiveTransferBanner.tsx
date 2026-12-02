import { AlertCircle, CheckCircle2, FolderOpen, Pause, Play, ShieldCheck, Trash2, X } from "lucide-react";
import { motion } from "motion/react";
import { useFastDropStore } from "../store/useFastDropStore";
import { formatBytes, formatEta } from "../utils/format";

export function ActiveTransferBanner() {
  const transfer = useFastDropStore((s) => s.transfer);
  const selectedFiles = useFastDropStore((s) => s.selectedFiles);
  const pauseTransfer = useFastDropStore((s) => s.pauseTransfer);
  const resumeTransfer = useFastDropStore((s) => s.resumeTransfer);
  const cancelTransfer = useFastDropStore((s) => s.cancelTransfer);
  const dismissTransfer = useFastDropStore((s) => s.dismissTransfer);
  const openDownloadFolder = useFastDropStore((s) => s.openDownloadFolder);
  const clearSelectedFiles = useFastDropStore((s) => s.clearSelectedFiles);

  if (transfer.state === "IDLE" || transfer.state === "DISCOVERING") {
    return null;
  }

  const pct =
    transfer.totalBytes > 0
      ? Math.min(100, Math.round((transfer.bytesTransferred / transfer.totalBytes) * 100))
      : transfer.state === "COMPLETED"
        ? 100
        : 0;

  const isRunning =
    transfer.state === "CONNECTING" ||
    transfer.state === "AUTHENTICATING" ||
    transfer.state === "AWAITING_ACCEPTANCE" ||
    transfer.state === "TRANSFERRING" ||
    transfer.state === "PAUSED" ||
    transfer.state === "VERIFYING";

  const isError =
    transfer.state === "FAILED" ||
    transfer.state === "REJECTED" ||
    transfer.state === "CANCELLED";
  const isSuccess = transfer.state === "COMPLETED";
  const isTerminal = isSuccess || isError;

  return (
    <motion.section
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      aria-live="polite"
      className="mb-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {isSuccess && <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--success)]" />}
            {isError && <AlertCircle className="h-4 w-4 shrink-0 text-[var(--error)]" />}
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              {transfer.isSender ? "Sending to" : "Receiving from"}{" "}
              {transfer.remotePeerName ?? "Peer"}
            </span>
            <span className="rounded-full bg-[var(--surface-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
              {transfer.state.replace(/_/g, " ")}
            </span>
            {transfer.sasCode && (
              <span
                title="Short Authentication String (SAS)"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                SAS {transfer.sasCode}
              </span>
            )}
          </div>

          <div className="truncate text-xs text-[var(--text-secondary)]">
            {transfer.currentFile
              ? `${transfer.currentFile} (File ${Math.min(transfer.fileIndex + 1, Math.max(transfer.totalFiles, 1))}/${Math.max(transfer.totalFiles, 1)})`
              : `${transfer.totalFiles} item(s)`}
          </div>
          {transfer.errorMessage && (
            <p className="text-xs font-medium text-[var(--error)]">{transfer.errorMessage}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isRunning && (
            <>
              {transfer.isSender && transfer.state === "TRANSFERRING" && (
                <button
                  type="button"
                  onClick={() => void pauseTransfer()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--primary)]"
                >
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </button>
              )}
              {transfer.isSender && transfer.state === "PAUSED" && (
                <button
                  type="button"
                  onClick={() => void resumeTransfer()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--primary-hover)]"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Resume</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void cancelTransfer()}
                aria-label="Cancel transfer"
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--error)]/40 bg-[var(--error)]/10 px-3 py-1.5 text-xs font-medium text-[var(--error)] hover:bg-[var(--error)]/20"
              >
                <X className="h-3.5 w-3.5" />
                <span>Cancel</span>
              </button>
            </>
          )}

          {isSuccess && !transfer.isSender && (
            <button
              type="button"
              onClick={() => void openDownloadFolder()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--primary)]"
            >
              <FolderOpen className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>Open Downloads</span>
            </button>
          )}

          {isSuccess && transfer.isSender && selectedFiles.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                await clearSelectedFiles();
                await dismissTransfer();
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--primary)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Queue & Done</span>
            </button>
          )}

          {isTerminal && (
            <button
              type="button"
              onClick={() => void dismissTransfer()}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[var(--primary)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--primary-hover)]"
            >
              <span>Done</span>
            </button>
          )}
        </div>
      </div>

      {/* Progress Track */}
      <div className="mt-3 space-y-1.5">
        <div
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-elevated)]"
        >
          <div
            className="h-full rounded-full transition-all duration-150"
            style={{
              width: `${pct}%`,
              backgroundColor: isError
                ? "var(--error)"
                : isSuccess
                  ? "var(--success)"
                  : "var(--primary)",
            }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <span>
            {formatBytes(transfer.bytesTransferred)} / {formatBytes(transfer.totalBytes)} ({pct}%)
          </span>
          <span>
            {isSuccess
              ? "Verified (SHA-256)"
              : transfer.speedMbps > 0
                ? `${transfer.speedMbps.toFixed(1)} MB/s · ETA ${formatEta(transfer.etaSeconds)}`
                : `ETA ${formatEta(transfer.etaSeconds)}`}
          </span>
        </div>
      </div>
    </motion.section>
  );
}
