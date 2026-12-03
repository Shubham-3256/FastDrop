import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FolderOpen,
  Laptop,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { useFastDropStore } from "../store/useFastDropStore";
import type { TransferState } from "../types/fastdrop";
import { formatBytes, formatEta } from "../utils/format";
import { Button } from "./ui/Button";
import { StatusBadge } from "./ui/StateBlocks";

function stateFriendlyLabel(state: TransferState, isSender: boolean): string {
  switch (state) {
    case "CONNECTING":
      return "Connecting...";
    case "AUTHENTICATING":
      return "Verifying device...";
    case "AWAITING_ACCEPTANCE":
      return "Waiting for approval";
    case "TRANSFERRING":
      return isSender ? "Sending your files..." : "Receiving files...";
    case "PAUSED":
      return "Paused";
    case "VERIFYING":
      return "Verifying integrity...";
    case "COMPLETED":
      return "All done";
    case "REJECTED":
      return "Declined";
    case "CANCELLED":
      return "Cancelled";
    case "FAILED":
      return "Connection interrupted";
    default:
      return "Ready";
  }
}

function AnimatedDoneCheck() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="12" cy="12" r="11" fill="var(--accent)" />
      <motion.path
        d="M7.5 12.5L10.5 15.5L16.5 9"
        stroke="#0A0A0A"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
}

export function ActiveTransferBanner() {
  const transfer = useFastDropStore((s) => s.transfer);
  const transferExpanded = useFastDropStore((s) => s.transferExpanded);
  const setTransferExpanded = useFastDropStore((s) => s.setTransferExpanded);
  const sessionTransfers = useFastDropStore((s) => s.sessionTransfers);
  const selectedFiles = useFastDropStore((s) => s.selectedFiles);
  const lastTargetPeer = useFastDropStore((s) => s.lastTargetPeer);

  const pauseTransfer = useFastDropStore((s) => s.pauseTransfer);
  const resumeTransfer = useFastDropStore((s) => s.resumeTransfer);
  const cancelTransfer = useFastDropStore((s) => s.cancelTransfer);
  const dismissTransfer = useFastDropStore((s) => s.dismissTransfer);
  const retryLastTransfer = useFastDropStore((s) => s.retryLastTransfer);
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

  const statusText = stateFriendlyLabel(transfer.state, transfer.isSender);

  return (
    <motion.section
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      aria-live="polite"
      className="mb-6 rounded-[14px] border border-[var(--border-strong)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]"
    >
      {/* Compact Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setTransferExpanded(!transferExpanded)}
          aria-expanded={transferExpanded}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          {isSuccess ? (
            <AnimatedDoneCheck />
          ) : isError ? (
            <AlertCircle className="h-5 w-5 shrink-0 text-[var(--text-primary)]" strokeWidth={1.75} />
          ) : transfer.isSender ? (
            <ArrowUpRight className="h-5 w-5 shrink-0 text-[var(--text-primary)]" strokeWidth={1.75} />
          ) : (
            <ArrowDownLeft className="h-5 w-5 shrink-0 text-[var(--text-primary)]" strokeWidth={1.75} />
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                {statusText}
              </span>
              <StatusBadge tone={isSuccess ? "accent" : isError ? "emphasis" : "neutral"}>
                {transfer.isSender ? "To" : "From"} {transfer.remotePeerName ?? "Peer"}
              </StatusBadge>
              <span className="tabular-nums text-[13px] font-semibold text-[var(--text-primary)]">
                {pct}%
              </span>
            </div>
            <div className="mt-0.5 truncate text-[13px] text-[var(--text-secondary)]">
              {transfer.currentFile || `${transfer.totalFiles} item(s)`}
            </div>
          </div>

          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]">
            {transferExpanded ? (
              <ChevronUp className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
            )}
          </span>
        </button>

        {/* Quick Inline Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {isRunning && transfer.isSender && transfer.state === "TRANSFERRING" && (
            <Button size="sm" variant="secondary" onClick={() => void pauseTransfer()} aria-label="Pause transfer">
              <Pause className="h-4 w-4" strokeWidth={1.75} />
              <span>Pause</span>
            </Button>
          )}
          {isRunning && transfer.isSender && transfer.state === "PAUSED" && (
            <Button size="sm" variant="primary" onClick={() => void resumeTransfer()} aria-label="Resume transfer">
              <Play className="h-4 w-4" strokeWidth={1.75} />
              <span>Resume</span>
            </Button>
          )}
          {isRunning && (
            <Button size="sm" variant="outline" onClick={() => void cancelTransfer()} aria-label="Cancel transfer">
              <X className="h-4 w-4" strokeWidth={1.75} />
              <span>Cancel</span>
            </Button>
          )}

          {isSuccess && !transfer.isSender && (
            <Button size="sm" variant="secondary" onClick={() => void openDownloadFolder()}>
              <FolderOpen className="h-4 w-4" strokeWidth={1.75} />
              <span>Open folder</span>
            </Button>
          )}

          {isSuccess && transfer.isSender && selectedFiles.length > 0 && (
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await clearSelectedFiles();
                await dismissTransfer();
              }}
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} />
              <span>Clear queue</span>
            </Button>
          )}

          {isError && transfer.isSender && lastTargetPeer && selectedFiles.length > 0 && (
            <Button size="sm" variant="secondary" onClick={() => void retryLastTransfer()}>
              <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
              <span>Retry</span>
            </Button>
          )}

          {isTerminal && (
            <Button size="sm" variant="primary" onClick={() => void dismissTransfer()}>
              <span>Done</span>
            </Button>
          )}
        </div>
      </div>

      {/* Device Data-Flow Channel + High-Speed Light Trails */}
      <div className="mt-3 flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--surface-elevated)]">
          {transfer.isSender ? (
            <Laptop className="h-6 w-6 text-[var(--text-primary)]" strokeWidth={1.75} />
          ) : (
            <Smartphone className="h-6 w-6 text-[var(--text-primary)]" strokeWidth={1.75} />
          )}
        </div>
        <div className="relative h-9 min-w-0 flex-1 overflow-hidden">
          <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-[var(--border)]" />
          {transfer.state === "TRANSFERRING" && (
            <>
              <div className="fd-trail absolute top-1.5 left-0 flex items-center">
                <span className="h-[2.5px] w-16 bg-gradient-to-r from-transparent to-[var(--accent)]" />
                <span className="h-1.5 w-1.5 bg-[var(--accent)]" />
              </div>
              <div className="fd-trail fd-trail-2 absolute top-1/2 left-0 flex -translate-y-1/2 items-center">
                <span className="h-[2.5px] w-20 bg-gradient-to-r from-transparent to-[var(--accent)]" />
                <span className="h-1.5 w-1.5 bg-[var(--accent)]" />
              </div>
              <div className="fd-trail fd-trail-3 absolute bottom-1.5 left-0 flex items-center">
                <span className="h-[2.5px] w-14 bg-gradient-to-r from-transparent to-[var(--accent)]" />
                <span className="h-1.5 w-1.5 bg-[var(--accent)]" />
              </div>
            </>
          )}
        </div>
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--surface-elevated)]">
          {transfer.isSender ? (
            <Smartphone className="h-6 w-6 text-[var(--text-primary)]" strokeWidth={1.75} />
          ) : (
            <Laptop className="h-6 w-6 text-[var(--text-primary)]" strokeWidth={1.75} />
          )}
        </div>
      </div>

      {/* Overall Progress & Prominent Transfer Speed */}
      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Overall progress</div>
          <div className="tabular-nums text-[20px] font-bold leading-tight text-[var(--text-primary)]">
            {pct}%
          </div>
        </div>
        <div className="text-right">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Transfer speed</div>
          <div className="tabular-nums text-[20px] font-bold leading-tight text-[var(--accent)]">
            {transfer.state === "TRANSFERRING" && transfer.speedMbps > 0
              ? `${transfer.speedMbps.toFixed(1)} MB/s`
              : "--"}
          </div>
        </div>
      </div>

      {/* Pixel-Segmented Progress Track */}
      <div className="mt-2.5">
        <div
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="grid w-full grid-cols-32 gap-[2px]"
        >
          {Array.from({ length: 32 }, (_, idx) => {
            const threshold = ((idx + 1) / 32) * 100;
            const filled = pct >= threshold || (pct > 0 && idx === 0);
            return (
              <span
                key={idx}
                className={`h-2.5 rounded-[1px] transition-colors duration-150 ${
                  filled ? "bg-[var(--accent)]" : "bg-[var(--surface-elevated)]"
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Expandable Detail + Multi-Transfer Queue Drawer */}
      <AnimatePresence initial={false}>
        {transferExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-4 space-y-3 border-t border-[var(--border)] pt-3 text-[13px]">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <div className="text-[12px] text-[var(--text-muted)]">Transferred</div>
                  <div className="tabular-nums font-semibold text-[var(--text-primary)]">
                    {formatBytes(transfer.bytesTransferred)} / {formatBytes(transfer.totalBytes)}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[var(--text-muted)]">Speed</div>
                  <div className="tabular-nums font-semibold text-[var(--text-primary)]">
                    {transfer.speedMbps > 0 ? `${transfer.speedMbps.toFixed(1)} MB/s` : "--"}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[var(--text-muted)]">Remaining</div>
                  <div className="tabular-nums font-semibold text-[var(--text-primary)]">
                    {isSuccess ? "0s" : formatEta(transfer.etaSeconds)}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[var(--text-muted)]">Files</div>
                  <div className="tabular-nums font-semibold text-[var(--text-primary)]">
                    {Math.min(transfer.fileIndex + 1, Math.max(transfer.totalFiles, 1))} /{" "}
                    {Math.max(transfer.totalFiles, 1)}
                  </div>
                </div>
              </div>

              {transfer.sasCode && (
                <div className="inline-flex items-center gap-2 rounded-[9px] border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[12px] text-[var(--text-primary)]">
                  <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>Verification code:</span>
                  <strong className="tabular-nums tracking-wider">{transfer.sasCode}</strong>
                </div>
              )}

              {transfer.errorMessage && (
                <p className="rounded-[9px] border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3 py-2 text-[13px] text-[var(--text-primary)]">
                  {transfer.errorMessage}
                </p>
              )}

              {((transfer.files && transfer.files.length > 0) || sessionTransfers.length > 0) && (
                <div className="pt-1">
                  <div className="mb-2 flex items-center justify-between text-[12px] font-medium text-[var(--text-muted)]">
                    <span>
                      {transfer.files && transfer.files.length > 0
                        ? `Transfer queue (${transfer.files.length})`
                        : `Recent queue (${sessionTransfers.length})`}
                    </span>
                    {transfer.files && transfer.files.length > 0 && (
                      <span className="tabular-nums text-[var(--accent)]">
                        {transfer.files.filter((f) => f.status === "COMPLETED").length}/{transfer.files.length} done
                      </span>
                    )}
                  </div>
                  <ul className="space-y-1.5">
                    {transfer.files && transfer.files.length > 0
                      ? transfer.files.map((file) => {
                          const isFileActive = file.status === "TRANSFERRING";
                          const filePct =
                            file.totalBytes > 0
                              ? Math.min(100, Math.round((file.transferredBytes / file.totalBytes) * 100))
                              : 0;
                          const shortStatus =
                            file.status === "TRANSFERRING"
                              ? transfer.isSender
                                ? "Sending"
                                : "Receiving"
                              : file.status === "COMPLETED"
                                ? "Completed"
                                : file.status === "CANCELLED"
                                  ? "Cancelled"
                                  : file.status === "INTERRUPTED" || file.status === "FAILED"
                                    ? "Interrupted"
                                    : file.status === "PAUSED"
                                      ? "Paused"
                                      : "Waiting";
                          return (
                            <li
                              key={file.fileId}
                              className={`flex items-center gap-3 rounded-[10px] border px-3 py-2.5 ${
                                isFileActive
                                  ? "border-[var(--accent)]/60 bg-[var(--surface-elevated)]"
                                  : "border-[var(--border)] bg-[var(--surface)]/70"
                              }`}
                            >
                              {/* 1. Left zone: compact state icon */}
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-[var(--border)] bg-[var(--surface-elevated)]">
                                {file.status === "COMPLETED" ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} />
                                ) : file.status === "FAILED" || file.status === "INTERRUPTED" ? (
                                  <AlertCircle className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} />
                                ) : file.status === "CANCELLED" ? (
                                  <X className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} />
                                ) : file.status === "PAUSED" ? (
                                  <Pause className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} />
                                ) : isFileActive ? (
                                  transfer.isSender ? (
                                    <ArrowUpRight className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} />
                                  ) : (
                                    <ArrowDownLeft className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} />
                                  )
                                ) : (
                                  <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} />
                                )}
                              </div>

                              {/* 2. Center zone: filename + individual metadata + active mini progress */}
                              <div className="min-w-0 flex-1">
                                <div
                                  title={file.relativePath || file.filename}
                                  className={`truncate text-[13px] font-medium ${
                                    isFileActive ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
                                  }`}
                                >
                                  {file.filename}
                                </div>
                                <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-[var(--text-muted)]">
                                  <span className="tabular-nums">{formatBytes(file.totalBytes)}</span>
                                  {isFileActive && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="tabular-nums">
                                        {formatBytes(file.transferredBytes)} {transfer.isSender ? "sent" : "received"}
                                      </span>
                                    </>
                                  )}
                                  {file.status === "COMPLETED" && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>Transfer complete</span>
                                    </>
                                  )}
                                </div>
                                {isFileActive && (
                                  <div className="mt-1.5 flex items-center gap-2">
                                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--border)]">
                                      <div
                                        className="h-full bg-[var(--accent)] transition-[width] duration-150"
                                        style={{ width: `${filePct}%` }}
                                      />
                                    </div>
                                    <span className="shrink-0 text-[10px] font-medium tabular-nums text-[var(--text-muted)]">
                                      {filePct}%
                                    </span>
                                  </div>
                                )}
                              </div>

                              {/* 3. Right zone: compact status badge */}
                              <span
                                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  isFileActive
                                    ? "border-[var(--accent)]/50 bg-[var(--accent)]/15 text-[var(--accent)]"
                                    : file.status === "COMPLETED"
                                      ? "border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                                      : "border-[var(--border)] bg-transparent text-[var(--text-muted)]"
                                }`}
                              >
                                {shortStatus}
                              </span>
                            </li>
                          );
                        })
                      : sessionTransfers.slice(0, 4).map((item) => {
                      const isItemActive =
                        item.state === "TRANSFERRING" ||
                        item.state === "CONNECTING" ||
                        item.state === "AUTHENTICATING" ||
                        item.state === "VERIFYING";
                      const itemPct =
                        item.totalBytes > 0
                          ? Math.min(100, Math.round((item.bytesTransferred / item.totalBytes) * 100))
                          : 0;
                      const shortStatus =
                        item.state === "TRANSFERRING"
                          ? item.isSender
                            ? "Sending"
                            : "Receiving"
                          : item.state === "COMPLETED"
                            ? "Completed"
                            : item.state === "CANCELLED"
                              ? "Cancelled"
                              : item.state === "FAILED" || item.state === "REJECTED"
                                ? "Interrupted"
                                : item.state === "PAUSED"
                                  ? "Paused"
                                  : "Waiting";
                      const fileLabel = item.currentFile || item.remotePeerName || "Transfer";
                      return (
                        <li
                          key={item.transferId}
                          className={`flex items-center gap-3 rounded-[10px] border px-3 py-2.5 ${
                            isItemActive
                              ? "border-[var(--accent)]/60 bg-[var(--surface-elevated)]"
                              : "border-[var(--border)] bg-[var(--surface)]/70"
                          }`}
                        >
                          {/* 1. Left zone: compact state icon */}
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-[var(--border)] bg-[var(--surface-elevated)]">
                            {item.state === "COMPLETED" ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} />
                            ) : item.state === "FAILED" || item.state === "REJECTED" ? (
                              <AlertCircle className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} />
                            ) : item.state === "CANCELLED" ? (
                              <X className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} />
                            ) : item.state === "PAUSED" ? (
                              <Pause className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} />
                            ) : isItemActive ? (
                              item.isSender ? (
                                <ArrowUpRight className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} />
                              ) : (
                                <ArrowDownLeft className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} />
                              )
                            ) : (
                              <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} />
                            )}
                          </div>

                          {/* 2. Center zone: filename + metadata + active mini progress */}
                          <div className="min-w-0 flex-1">
                            <div
                              title={fileLabel}
                              className={`truncate text-[13px] font-medium ${
                                isItemActive ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
                              }`}
                            >
                              {fileLabel}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-[var(--text-muted)]">
                              <span className="tabular-nums">{formatBytes(item.totalBytes)}</span>
                              <span aria-hidden="true">·</span>
                              <span>{item.isSender ? "Outgoing" : "Incoming"}</span>
                              {item.remotePeerName && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">{item.remotePeerName}</span>
                                </>
                              )}
                            </div>
                            {isItemActive && (
                              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[var(--border)]">
                                <div
                                  className="h-full bg-[var(--accent)] transition-[width] duration-150"
                                  style={{ width: `${itemPct}%` }}
                                />
                              </div>
                            )}
                          </div>

                          {/* 3. Right zone: compact status badge */}
                          <span
                            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              isItemActive
                                ? "border-[var(--accent)]/50 bg-[var(--accent)]/15 text-[var(--accent)]"
                                : item.state === "COMPLETED"
                                  ? "border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                                  : "border-[var(--border)] bg-transparent text-[var(--text-muted)]"
                            }`}
                          >
                            {shortStatus}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
