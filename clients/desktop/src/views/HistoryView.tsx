import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Files,
  FolderOpen,
  History as HistoryIcon,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { Button } from "../components/ui/Button";
import { SheetOrDialog } from "../components/ui/SheetOrDialog";
import { EmptyState, StatusBadge } from "../components/ui/StateBlocks";
import { useFastDropStore } from "../store/useFastDropStore";
import type { TransferHistoryRecord } from "../types/fastdrop";
import { formatBytes, formatHistoryDateGroup, formatTimestamp } from "../utils/format";

function cleanStatusLabel(rawStatus: string): string {
  switch (rawStatus.toUpperCase()) {
    case "COMPLETED":
      return "Completed";
    case "FAILED":
      return "Failed";
    case "CANCELLED":
      return "Cancelled";
    case "REJECTED":
      return "Declined";
    case "AWAITING_ACCEPTANCE":
      return "Waiting";
    case "CONNECTING":
      return "Interrupted";
    default:
      return rawStatus;
  }
}

export function HistoryView() {
  const history = useFastDropStore((s) => s.history);
  const clearHistory = useFastDropStore((s) => s.clearHistory);
  const deleteHistoryEntry = useFastDropStore((s) => s.deleteHistoryEntry);
  const openFilePath = useFastDropStore((s) => s.openFilePath);
  const openContainingFolder = useFastDropStore((s) => s.openContainingFolder);
  const retryLastTransfer = useFastDropStore((s) => s.retryLastTransfer);
  const setActiveTab = useFastDropStore((s) => s.setActiveTab);

  const [filter, setFilter] = useState<"all" | "sent" | "received">("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<TransferHistoryRecord | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((item) => {
      if (filter !== "all" && item.direction !== filter) return false;
      if (!q) return true;
      return (
        item.summaryName.toLowerCase().includes(q) ||
        item.peerName.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q)
      );
    });
  }, [history, filter, query]);

  const grouped = useMemo(() => {
    const groups: { label: string; items: TransferHistoryRecord[] }[] = [];
    for (const item of filtered) {
      const label = formatHistoryDateGroup(item.startedAtEpochMs);
      const existing = groups.find((g) => g.label === label);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.push({ label, items: [item] });
      }
    }
    return groups;
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight leading-tight text-[var(--text-primary)] md:text-[34px]">
            History
          </h1>
          <p className="mt-1.5 text-[15px] text-[var(--text-secondary)]">
            Past transfers synced with your local transfer log.
          </p>
        </div>

        {history.length > 0 && (
          <Button size="sm" variant="outline" onClick={() => void clearHistory()}>
            <Trash2 className="h-4 w-4" strokeWidth={1.75} />
            <span>Clear history</span>
          </Button>
        )}
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-1">
          {(["all", "sent", "received"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[34px] rounded-[7px] px-3.5 text-[13px] font-medium capitalize transition-colors duration-150 ${
                filter === tab
                  ? "bg-[var(--accent)] text-[#0A0A0A] font-semibold"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative min-w-[200px] flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            strokeWidth={1.75}
          />
          <input
            type="search"
            aria-label="Search transfer history"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search files or devices..."
            className="w-full rounded-[9px] border border-[var(--border)] bg-[var(--surface)] py-2 pr-3 pl-9 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>
      </div>

      {/* Grouped List */}
      {grouped.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon className="h-8 w-8" strokeWidth={1.75} />}
          title={history.length === 0 ? "No transfers yet" : "No matching transfers"}
          description="Sent and received transfers appear here automatically."
        />
      ) : (
        <div className="space-y-6">
          {grouped.map((group) => (
            <section key={group.label} className="space-y-2">
              <h2 className="text-[13px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
                {group.label}
              </h2>

              <ul className="divide-y divide-[var(--border)] rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
                {group.items.map((item) => {
                  const isSent = item.direction === "sent";
                  const ok = item.status.toUpperCase() === "COMPLETED";

                  return (
                    <li key={item.transferId}>
                      <button
                        type="button"
                        onClick={() => setSelected(item)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-[var(--surface-hover)]"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3.5">
                          <div className="text-[var(--text-secondary)]">
                            {isSent ? (
                              <ArrowUpRight className="h-5 w-5" strokeWidth={1.75} />
                            ) : (
                              <ArrowDownLeft className="h-5 w-5" strokeWidth={1.75} />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                              {item.summaryName}
                            </div>
                            <div className="mt-0.5 truncate tabular-nums text-[13px] text-[var(--text-secondary)]">
                              {isSent ? "To" : "From"} {item.peerName} · {formatBytes(item.totalBytes)} ·{" "}
                              {formatTimestamp(item.startedAtEpochMs)}
                            </div>
                          </div>
                        </div>

                        <StatusBadge tone={ok ? "accent" : "neutral"}>
                          {cleanStatusLabel(item.status)}
                        </StatusBadge>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {/* Contextual Details Sheet / Modal */}
      <SheetOrDialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.summaryName ?? "Transfer details"}
        subtitle={
          selected
            ? `${selected.direction === "sent" ? "Sent to" : "Received from"} ${selected.peerName}`
            : undefined
        }
      >
        {selected && (
          <div className="space-y-4">
            <dl className="divide-y divide-[var(--border)] rounded-[12px] border border-[var(--border)] bg-[var(--surface-elevated)] px-4 text-[14px]">
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-[var(--text-secondary)]">Status</dt>
                <dd className="font-semibold text-[var(--text-primary)]">
                  {cleanStatusLabel(selected.status)}
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-[var(--text-secondary)]">Size</dt>
                <dd className="tabular-nums font-medium text-[var(--text-primary)]">
                  {formatBytes(selected.totalBytes)} ({selected.fileCount} item
                  {selected.fileCount === 1 ? "" : "s"})
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-[var(--text-secondary)]">When</dt>
                <dd className="tabular-nums text-[var(--text-primary)]">
                  {formatTimestamp(selected.startedAtEpochMs)}
                </dd>
              </div>
              {selected.errorMessage && (
                <div className="py-2.5">
                  <dt className="text-[12px] text-[var(--text-muted)]">Note</dt>
                  <dd className="mt-1 text-[13px] text-[var(--text-primary)]">
                    {selected.errorMessage}
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex flex-wrap gap-2.5">
              {selected.savedPath && (
                <>
                  <Button
                    size="md"
                    variant="primary"
                    onClick={() => void openFilePath(selected.savedPath ?? "")}
                  >
                    <Files className="h-4 w-4" strokeWidth={1.75} />
                    <span>Open file</span>
                  </Button>
                  <Button
                    size="md"
                    variant="secondary"
                    onClick={() => void openContainingFolder(selected.savedPath ?? "")}
                  >
                    <FolderOpen className="h-4 w-4" strokeWidth={1.75} />
                    <span>Open folder</span>
                  </Button>
                </>
              )}

              {selected.direction === "sent" && selected.status.toUpperCase() === "FAILED" && (
                <Button
                  size="md"
                  variant="secondary"
                  onClick={async () => {
                    setSelected(null);
                    setActiveTab("send");
                    await retryLastTransfer();
                  }}
                >
                  <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
                  <span>Retry</span>
                </Button>
              )}

              <Button
                size="md"
                variant="outline"
                onClick={async () => {
                  const id = selected.transferId;
                  setSelected(null);
                  await deleteHistoryEntry(id);
                }}
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                <span>Remove</span>
              </Button>
            </div>
          </div>
        )}
      </SheetOrDialog>
    </div>
  );
}
