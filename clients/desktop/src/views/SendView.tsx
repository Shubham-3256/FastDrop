import { useState } from "react";
import {
  File as FileIcon,
  FolderPlus,
  Laptop,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Upload,
  WifiOff,
} from "lucide-react";
import { useFastDropStore } from "../store/useFastDropStore";
import type { PeerInfo } from "../types/fastdrop";
import { deviceTypeLabel, formatBytes, shortFingerprint } from "../utils/format";
import { QrScannerModal } from "../components/QrScannerModal";

function PeerPlatformIcon({ platform }: { platform: PeerInfo["platform"] }) {
  if (platform === "android" || platform === "ios") {
    return <Smartphone className="h-5 w-5 text-[var(--accent)]" />;
  }
  return <Laptop className="h-5 w-5 text-[var(--primary)]" />;
}

export function SendView() {
  const selectedFiles = useFastDropStore((s) => s.selectedFiles);
  const peers = useFastDropStore((s) => s.peers);
  const transfer = useFastDropStore((s) => s.transfer);
  const isRefreshingPeers = useFastDropStore((s) => s.isRefreshingPeers);
  const manualIpInput = useFastDropStore((s) => s.manualIpInput);
  const isAddingPeer = useFastDropStore((s) => s.isAddingPeer);
  const setManualIpInput = useFastDropStore((s) => s.setManualIpInput);

  const pickFiles = useFastDropStore((s) => s.pickFiles);
  const pickFolder = useFastDropStore((s) => s.pickFolder);
  const removeSelectedFile = useFastDropStore((s) => s.removeSelectedFile);
  const clearSelectedFiles = useFastDropStore((s) => s.clearSelectedFiles);
  const refreshPeers = useFastDropStore((s) => s.refreshPeers);
  const probeManualPeer = useFastDropStore((s) => s.probeManualPeer);
  const sendToPeer = useFastDropStore((s) => s.sendToPeer);
  const pushToast = useFastDropStore((s) => s.pushToast);

  const [dragHover, setDragHover] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const totalQueueBytes = selectedFiles.reduce((sum, f) => sum + f.sizeBytes, 0);
  const transferActive =
    transfer.state === "CONNECTING" ||
    transfer.state === "AUTHENTICATING" ||
    transfer.state === "AWAITING_ACCEPTANCE" ||
    transfer.state === "TRANSFERRING" ||
    transfer.state === "PAUSED" ||
    transfer.state === "VERIFYING";

  const handleManualConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    await probeManualPeer(manualIpInput);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Send Files
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Select files or folders, then choose a nearby device over HTTPS-pinned local P2P.
          </p>
        </div>
      </div>

      {/* File & Folder Selection Dropzone */}
      <section
        aria-label="File Selection"
        onDragOver={(e) => {
          e.preventDefault();
          setDragHover(true);
        }}
        onDragLeave={() => setDragHover(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragHover(false);
          if (!window.__TAURI_INTERNALS__) {
            pushToast("info", "Use native Tauri desktop app for OS drag-and-drop file paths.");
          }
        }}
        className={`rounded-2xl border-2 border-dashed p-5 transition-colors ${
          dragHover
            ? "border-[var(--primary)] bg-[var(--primary)]/10"
            : "border-[var(--border)] bg-[var(--surface)]"
        }`}
      >
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-3.5 text-center sm:text-left">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary)]/15 text-[var(--primary)]">
              <Upload className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Drop files or folders here
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Direct streaming with SHA-256 verification and automatic subfolder structure
              </div>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center justify-center gap-2.5 sm:w-auto sm:justify-end">
            <button
              type="button"
              onClick={() => void pickFiles()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--primary-hover)] sm:flex-initial"
            >
              <Plus className="h-4 w-4" />
              <span>Select Files</span>
            </button>
            <button
              type="button"
              onClick={() => void pickFolder()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--primary)] sm:flex-initial"
            >
              <FolderPlus className="h-4 w-4" />
              <span>Folder</span>
            </button>
          </div>
        </div>

        {/* Queued Items */}
        {selectedFiles.length > 0 && (
          <div className="mt-5 border-t border-[var(--border)] pt-4">
            <div className="mb-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                Ready to send: {selectedFiles.length} item
                {selectedFiles.length === 1 ? "" : "s"} ({formatBytes(totalQueueBytes)})
              </span>
              <button
                type="button"
                onClick={() => void clearSelectedFiles()}
                className="font-medium text-[var(--error)] hover:underline"
              >
                Clear Queue
              </button>
            </div>

            <ul className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
              {selectedFiles.map((file, idx) => (
                <li
                  key={`${file.absolutePath}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileIcon className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {file.relativeName}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="text-[var(--text-secondary)]">
                      {formatBytes(file.sizeBytes)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${file.relativeName}`}
                      onClick={() => void removeSelectedFile(idx)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--error)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Nearby Devices & Manual Connect */}
      <section aria-label="Nearby Devices" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Nearby Devices
            </h2>
            <span className="rounded-full bg-[var(--surface-elevated)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
              {peers.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--primary)]"
            >
              <QrCode className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>Scan QR</span>
            </button>
            <button
              type="button"
              onClick={() => void refreshPeers()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--primary)]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshingPeers ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Manual IP / Endpoint Bar */}
        <form onSubmit={(e) => void handleManualConnect(e)} className="flex flex-wrap gap-2">
          <input
            type="text"
            aria-label="Manual IP address or endpoint"
            value={manualIpInput}
            onChange={(e) => setManualIpInput(e.target.value)}
            placeholder="Connect by IP (e.g. 192.168.1.42 or 192.168.1.42:53317)"
            className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
          />
          <button
            type="submit"
            disabled={isAddingPeer}
            className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--primary)] disabled:opacity-50"
          >
            {isAddingPeer ? "Probing..." : "Connect IP"}
          </button>
        </form>

        {peers.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
              <WifiOff className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              No FastDrop devices discovered yet
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
              Make sure the other device has FastDrop open on the same Wi-Fi network or mobile
              hotspot. If your router isolates Wi-Fi clients, use <strong>Connect IP</strong> or{" "}
              <strong>Scan QR</strong> above.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {peers.map((peer) => (
              <div
                key={peer.deviceId}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--primary)]/60"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-elevated)]">
                    <PeerPlatformIcon platform={peer.platform} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {peer.alias}
                    </div>
                    <div className="truncate text-xs text-[var(--text-secondary)]">
                      {deviceTypeLabel(peer.platform)} · {peer.primaryIp}:{peer.port}
                    </div>
                    <div className="truncate font-mono text-[11px] text-[var(--accent)]">
                      {shortFingerprint(peer.fingerprint)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label={`Send to ${peer.alias}`}
                  disabled={selectedFiles.length === 0 || transferActive}
                  onClick={() => void sendToPeer(peer)}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <QrScannerModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onResolvedEndpoint={async (endpoint) => {
          await probeManualPeer(endpoint);
        }}
      />
    </div>
  );
}
