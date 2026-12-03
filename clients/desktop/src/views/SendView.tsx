import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Archive,
  ArrowUpRight,
  Check,
  File,
  FileText,
  Files,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Laptop,
  Music,
  RefreshCw,
  ScanLine,
  Smartphone,
  Wifi,
  X,
} from "lucide-react";
import { QrScannerModal } from "../components/QrScannerModal";
import { Button } from "../components/ui/Button";
import { StatusBadge } from "../components/ui/StateBlocks";
import { useFastDropStore } from "../store/useFastDropStore";
import type { PeerInfo } from "../types/fastdrop";
import { deviceTypeLabel, formatBytes } from "../utils/format";

function PeerTypeIcon({ platform }: { platform: PeerInfo["platform"] }) {
  if (platform === "android" || platform === "ios") {
    return <Smartphone className="h-6 w-6 shrink-0 text-[var(--text-primary)]" strokeWidth={1.75} />;
  }
  return <Laptop className="h-6 w-6 shrink-0 text-[var(--text-primary)]" strokeWidth={1.75} />;
}

function FileTypeIcon({ filename }: { filename: string }) {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (["mp4", "mov", "mkv", "avi", "webm", "m4v"].includes(ext)) {
    return <Film className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />;
  }
  if (["jpg", "jpeg", "png", "gif", "webp", "svg", "heic", "bmp"].includes(ext)) {
    return <ImageIcon className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />;
  }
  if (["mp3", "wav", "flac", "aac", "ogg", "m4a"].includes(ext)) {
    return <Music className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />;
  }
  if (["zip", "rar", "7z", "tar", "gz", "bz2"].includes(ext)) {
    return <Archive className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />;
  }
  if (["pdf", "doc", "docx", "txt", "md", "csv", "xlsx", "pptx"].includes(ext)) {
    return <FileText className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />;
  }
  return <File className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />;
}

export function SendView() {
  const selectedFiles = useFastDropStore((s) => s.selectedFiles);
  const peers = useFastDropStore((s) => s.peers);
  const transfer = useFastDropStore((s) => s.transfer);
  const isRefreshingPeers = useFastDropStore((s) => s.isRefreshingPeers);

  const pickFiles = useFastDropStore((s) => s.pickFiles);
  const pickFolder = useFastDropStore((s) => s.pickFolder);
  const removeSelectedFile = useFastDropStore((s) => s.removeSelectedFile);
  const clearSelectedFiles = useFastDropStore((s) => s.clearSelectedFiles);
  const refreshPeers = useFastDropStore((s) => s.refreshPeers);
  const probeManualPeer = useFastDropStore((s) => s.probeManualPeer);
  const sendToPeer = useFastDropStore((s) => s.sendToPeer);
  const pushToast = useFastDropStore((s) => s.pushToast);

  const [dragHover, setDragHover] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);
  const dragDepthRef = useRef(0);
  const prevCountRef = useRef(selectedFiles.length);

  useEffect(() => {
    const prev = prevCountRef.current;
    const curr = selectedFiles.length;
    prevCountRef.current = curr;
    if (curr > prev) {
      const diff = curr - prev;
      setAddedNotice(diff === 1 ? "1 file added" : `${diff} files added`);
      const timer = window.setTimeout(() => setAddedNotice(null), 2400);
      return () => window.clearTimeout(timer);
    }
    if (curr === 0) {
      setAddedNotice(null);
    }
  }, [selectedFiles.length]);

  const totalQueueBytes = selectedFiles.reduce((sum, f) => sum + f.sizeBytes, 0);
  const transferActive =
    transfer.state === "CONNECTING" ||
    transfer.state === "AUTHENTICATING" ||
    transfer.state === "AWAITING_ACCEPTANCE" ||
    transfer.state === "TRANSFERRING" ||
    transfer.state === "PAUSED" ||
    transfer.state === "VERIFYING";

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div>
        <h1 className="text-[28px] font-bold tracking-tight leading-tight text-[var(--text-primary)] md:text-[34px]">
          Send files
        </h1>
        <p className="mt-1.5 text-[15px] text-[var(--text-secondary)]">
          Pick or drop your files to share locally without internet.
        </p>
      </div>

      {/* File Selection: Dedicated Mobile Action Row + Desktop Drop Area */}
      <section aria-label="File Selection" className="space-y-4">
        {/* Mobile compact actions (< 768px) */}
        <div className="grid grid-cols-2 gap-3 md:hidden">
          <Button variant="primary" size="lg" onClick={() => void pickFiles()}>
            <Files className="h-5 w-5" strokeWidth={1.75} />
            <span>Add files</span>
          </Button>
          <Button variant="secondary" size="lg" onClick={() => void pickFolder()}>
            <FolderPlus className="h-5 w-5" strokeWidth={1.75} />
            <span>Add folder</span>
          </Button>
        </div>

        {/* Desktop drag-and-drop region (>= 768px) */}
        <div
          onDragEnter={(e) => {
            e.preventDefault();
            dragDepthRef.current += 1;
            setDragHover(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!dragHover) setDragHover(true);
          }}
          onDragLeave={() => {
            dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
            if (dragDepthRef.current === 0) setDragHover(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            dragDepthRef.current = 0;
            setDragHover(false);
            if (!window.__TAURI_INTERNALS__) {
              pushToast("info", "Use the desktop app for drag-and-drop file paths.");
            }
          }}
          className={`fd-dropzone hidden rounded-[14px] border border-dashed p-6 md:flex md:items-center md:justify-between md:gap-6 ${
            dragHover
              ? "fd-dropzone--active"
              : "border-[var(--border-strong)] bg-[var(--surface)]"
          }`}
        >
          <div className="flex items-center gap-4">
            <Files
              className="fd-dropzone-icon h-8 w-8 shrink-0 text-[var(--text-primary)]"
              strokeWidth={1.75}
            />
            <div>
              <div className="text-[16px] font-semibold text-[var(--text-primary)]">
                {dragHover ? "Drop to add files." : "Pick or drop your files"}
              </div>
              <div className="mt-0.5 text-[14px] text-[var(--text-secondary)]">
                {dragHover
                  ? "Release to add these files to your selection."
                  : "Folders keep their exact subfolder structure on arrival."}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <Button variant="primary" size="md" onClick={() => void pickFiles()}>
              <Files className="h-4 w-4" strokeWidth={1.75} />
              <span>Add files</span>
            </Button>
            <Button variant="secondary" size="md" onClick={() => void pickFolder()}>
              <FolderPlus className="h-4 w-4" strokeWidth={1.75} />
              <span>Add folder</span>
            </Button>
          </div>
        </div>

        {/* Queued Files Flat List */}
        <AnimatePresence initial={false}>
          {selectedFiles.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="rounded-[14px] border border-[var(--border)] bg-[var(--surface)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span className="tabular-nums text-[14px] font-semibold text-[var(--text-primary)]">
                    {selectedFiles.length} item{selectedFiles.length === 1 ? "" : "s"} ·{" "}
                    {formatBytes(totalQueueBytes)}
                  </span>
                  {addedNotice && (
                    <span
                      role="status"
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]"
                    >
                      <Check className="h-3 w-3" strokeWidth={2.25} />
                      <span>{addedNotice}</span>
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void clearSelectedFiles()}
                  className="text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Clear all
                </button>
              </div>

              <ul className="max-h-64 divide-y divide-[var(--border)] overflow-y-auto">
                {selectedFiles.map((file, idx) => {
                  const lastSlash = Math.max(
                    file.relativeName.lastIndexOf("/"),
                    file.relativeName.lastIndexOf("\\")
                  );
                  const displayName =
                    lastSlash >= 0 ? file.relativeName.slice(lastSlash + 1) : file.relativeName;
                  const folderPath = lastSlash >= 0 ? file.relativeName.slice(0, lastSlash) : "";
                  return (
                    <li
                      key={`${file.absolutePath}-${idx}`}
                      style={idx < 6 ? { animationDelay: `${idx * 25}ms` } : undefined}
                      className="fd-file-enter flex items-center justify-between gap-3 px-4 py-2.5 text-[14px]"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-elevated)]">
                          <FileTypeIcon filename={displayName} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            title={file.relativeName}
                            className="truncate font-medium text-[var(--text-primary)]"
                          >
                            {displayName}
                          </div>
                          {folderPath && (
                            <div
                              title={folderPath}
                              className="truncate text-[11px] text-[var(--text-muted)]"
                            >
                              {folderPath}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="tabular-nums text-[13px] text-[var(--text-secondary)]">
                          {formatBytes(file.sizeBytes)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${file.relativeName}`}
                          onClick={() => void removeSelectedFile(idx)}
                          className="flex h-9 w-9 items-center justify-center rounded-[8px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                        >
                          <X className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Nearby Devices */}
      <section aria-label="Nearby devices" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">
              Nearby devices
            </h2>
            <StatusBadge tone={peers.length > 0 ? "accent" : "neutral"}>
              {peers.length}
            </StatusBadge>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setConnectOpen(true)}
              aria-label="Connect via IP or QR"
            >
              <ScanLine className="h-4 w-4" strokeWidth={1.75} />
              <span>Connect</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void refreshPeers()}
              aria-label="Refresh nearby devices"
              title="Refresh nearby devices"
            >
              <RefreshCw
                className={`h-4 w-4 ${isRefreshingPeers ? "animate-spin" : ""}`}
                strokeWidth={1.75}
              />
              <span>Refresh</span>
            </Button>
          </div>
        </div>

        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="flex flex-col items-center gap-6 md:grid md:grid-cols-[200px_minmax(0,1fr)] md:items-center md:gap-8">
            {/* Persistent Left/Top Radar: Expanding Network Waves + Pixel Sonar */}
            <div className="flex flex-col items-center gap-3">
              <div className="relative flex h-[150px] w-[150px] items-center justify-center overflow-hidden sm:h-[180px] sm:w-[180px]">
                <div className="fd-sonar-field pointer-events-none absolute inset-0" aria-hidden="true" />
                <span className="fd-sonar-wave pointer-events-none absolute h-12 w-12 rounded-[12px] border border-dashed border-[var(--accent)]/75 sm:h-14 sm:w-14" aria-hidden="true" />
                <span className="fd-sonar-wave fd-sonar-wave-2 pointer-events-none absolute h-12 w-12 rounded-[12px] border border-dashed border-[var(--accent)]/60 sm:h-14 sm:w-14" aria-hidden="true" />
                <span className="fd-sonar-wave fd-sonar-wave-3 pointer-events-none absolute h-12 w-12 rounded-[12px] border border-dashed border-[var(--accent)]/45 sm:h-14 sm:w-14" aria-hidden="true" />
                <div className="relative flex h-12 w-12 items-center justify-center rounded-[12px] border border-[var(--accent)]/50 bg-[var(--surface-elevated)] sm:h-14 sm:w-14">
                  <Wifi className="h-6 w-6 text-[var(--text-primary)] sm:h-7 sm:w-7" strokeWidth={1.75} />
                </div>
              </div>
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="fd-pixel-dot" />
                <span className="fd-pixel-dot fd-pixel-dot-2" />
                <span className="fd-pixel-dot fd-pixel-dot-3" />
              </div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[var(--accent)] uppercase">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                <span>{isRefreshingPeers ? "Refreshing..." : "Discovery active"}</span>
              </div>
            </div>

            {/* Right/Bottom Content: Empty State OR Discovered Device Cards */}
            <div className="w-full min-w-0">
              {peers.length === 0 ? (
                <div className="flex flex-col items-center text-center md:items-start md:text-left">
                  <h3 className="text-[17px] font-semibold text-[var(--text-primary)]">
                    {isRefreshingPeers ? "Looking for nearby devices..." : "Looking for nearby devices"}
                  </h3>
                  <p className="mt-1.5 max-w-md text-[14px] text-[var(--text-secondary)]">
                    Make sure FastDrop is open on your devices and connected to the same Wi-Fi network or hotspot.
                  </p>
                  <div className="mt-4">
                    <Button size="md" variant="secondary" onClick={() => setConnectOpen(true)}>
                      <ScanLine className="h-4 w-4" strokeWidth={1.75} />
                      <span>Connect by QR or IP</span>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                    {peers.length} {peers.length === 1 ? "device" : "devices"} available
                  </div>
                  <div className="space-y-2.5">
                    <AnimatePresence>
                      {peers.map((peer, index) => (
                        <motion.div
                          key={peer.deviceId}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.98 }}
                          transition={{ duration: 0.22, delay: Math.min(index * 0.04, 0.2) }}
                          className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--surface-elevated)] p-3.5 transition-colors duration-150 hover:border-[var(--accent)]/60"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <PeerTypeIcon platform={peer.platform} />
                            <div className="min-w-0">
                              <div className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                                {peer.alias}
                              </div>
                              <div className="mt-0.5 flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
                                <span>{deviceTypeLabel(peer.platform)}</span>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                                  Available
                                </span>
                              </div>
                            </div>
                          </div>

                          <Button
                            variant="primary"
                            size="md"
                            aria-label={`Send to ${peer.alias}`}
                            disabled={selectedFiles.length === 0 || transferActive}
                            onClick={() => void sendToPeer(peer)}
                          >
                            <span>Send</span>
                            <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} />
                          </Button>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Searching for other devices on your local network.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <QrScannerModal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        onResolvedEndpoint={async (endpoint) => {
          await probeManualPeer(endpoint);
        }}
      />
    </div>
  );
}
