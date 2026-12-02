import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Clock, FolderOpen, Search, Trash2 } from "lucide-react";
import { useFastDropStore } from "../store/useFastDropStore";
import { formatBytes, formatTimestamp } from "../utils/format";

export function HistoryView() {
  const history = useFastDropStore((s) => s.history);
  const clearHistory = useFastDropStore((s) => s.clearHistory);
  const openDownloadFolder = useFastDropStore((s) => s.openDownloadFolder);

  const [filter, setFilter] = useState<"all" | "sent" | "received">("all");
  const [query, setQuery] = useState("");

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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Transfer History
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Persistent log of sent and received local transfers stored in SQLite.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void openDownloadFolder()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--primary)]"
          >
            <FolderOpen className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span>Downloads</span>
          </button>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => void clearHistory()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--error)]/40 bg-[var(--error)]/10 px-3 py-1.5 text-xs font-medium text-[var(--error)] hover:bg-[var(--error)]/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
          {(["all", "sent", "received"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium capitalize transition-colors ${
                filter === tab
                  ? "bg-[var(--primary)] text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
          <input
            type="search"
            aria-label="Search transfer history"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by file name, device, or status..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pr-3 pl-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
          />
        </div>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <Clock className="mx-auto mb-3 h-8 w-8 text-[var(--text-secondary)] opacity-60" />
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            {history.length === 0 ? "No transfers recorded yet" : "No matching transfers"}
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Completed, failed, and declined transfers appear here automatically.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {filtered.map((item) => {
            const isSent = item.direction === "sent";
            const statusUpper = item.status.toUpperCase();
            const isOk = statusUpper === "COMPLETED";
            const isBad =
              statusUpper === "FAILED" ||
              statusUpper === "REJECTED" ||
              statusUpper === "CANCELLED";

            return (
              <li
                key={item.transferId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      isSent
                        ? "bg-[var(--primary)]/15 text-[var(--primary)]"
                        : "bg-[var(--accent)]/15 text-[var(--accent)]"
                    }`}
                  >
                    {isSent ? (
                      <ArrowUpRight className="h-4 w-4" />
                    ) : (
                      <ArrowDownLeft className="h-4 w-4" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {item.summaryName}
                    </div>
                    <div className="truncate text-xs text-[var(--text-secondary)]">
                      {isSent ? "To" : "From"} {item.peerName} · {item.fileCount} item
                      {item.fileCount === 1 ? "" : "s"} · {formatBytes(item.totalBytes)} ·{" "}
                      {formatTimestamp(item.startedAtEpochMs)}
                    </div>
                    {item.errorMessage && (
                      <div className="truncate text-xs text-[var(--error)]">
                        {item.errorMessage}
                      </div>
                    )}
                  </div>
                </div>

                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    isOk
                      ? "bg-[var(--success)]/15 text-[var(--success)]"
                      : isBad
                        ? "bg-[var(--error)]/15 text-[var(--error)]"
                        : "bg-[var(--surface-elevated)] text-[var(--text-secondary)]"
                  }`}
                >
                  {statusUpper}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

