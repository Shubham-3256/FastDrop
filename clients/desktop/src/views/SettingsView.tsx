import { useEffect, useState } from "react";
import {
  Activity,
  Check,
  Copy,
  FolderOpen,
  RefreshCw,
  Shield,
  Trash2,
  Wifi,
} from "lucide-react";
import { useFastDropStore } from "../store/useFastDropStore";
import type { AppSettingsRecord, DuplicatePolicy } from "../types/fastdrop";
import { deviceTypeLabel, formatBytes, shortFingerprint } from "../utils/format";

export function SettingsView() {
  const settings = useFastDropStore((s) => s.settings);
  const trustedDevices = useFastDropStore((s) => s.trustedDevices);
  const diagnostics = useFastDropStore((s) => s.diagnostics);
  const updateSettings = useFastDropStore((s) => s.updateSettings);
  const pickDownloadFolder = useFastDropStore((s) => s.pickDownloadFolder);
  const revokeTrustedDevice = useFastDropStore((s) => s.revokeTrustedDevice);
  const refreshDiagnostics = useFastDropStore((s) => s.refreshDiagnostics);
  const openWifiSettings = useFastDropStore((s) => s.openWifiSettings);
  const pushToast = useFastDropStore((s) => s.pushToast);

  const [draft, setDraft] = useState<AppSettingsRecord | null>(settings);
  const [copiedReport, setCopiedReport] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  if (!draft) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--text-secondary)]">
        Loading settings...
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.alias.trim()) {
      pushToast("error", "Device name cannot be empty.");
      return;
    }
    if (draft.transferPort === draft.discoveryPort) {
      pushToast("error", "Transfer port and discovery port must be distinct.");
      return;
    }
    await updateSettings({ ...draft, alias: draft.alias.trim() });
  };

  const handlePickFolder = async () => {
    const picked = await pickDownloadFolder();
    if (picked) {
      setDraft({ ...draft, downloadDir: picked });
    }
  };

  const handleCopyDiagnostics = async () => {
    if (!diagnostics) return;
    const sanitized = {
      appVersion: diagnostics.appVersion,
      protocolVersion: diagnostics.protocolVersion,
      platform: diagnostics.platform,
      transferServerRunning: diagnostics.transferServerRunning,
      transferPort: diagnostics.transferPort,
      transferServerError: diagnostics.transferServerError,
      discovery: {
        running: diagnostics.discovery.running,
        discoveryPort: diagnostics.discovery.discoveryPort,
        multicastJoined: diagnostics.discovery.multicastJoined,
        lastError: diagnostics.discovery.lastError,
        packetsSent: diagnostics.discovery.packetsSent,
        packetsReceived: diagnostics.discovery.packetsReceived,
        interfaceCount: diagnostics.discovery.activeInterfaces.length,
      },
      availableStorageBytes: diagnostics.availableStorageBytes,
      storageError: diagnostics.storageError,
      troubleshootingHints: diagnostics.troubleshootingHints,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(sanitized, null, 2));
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 1800);
    } catch {
      pushToast("error", "Clipboard write failed.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          Settings & Diagnostics
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Configure device identity, storage policy, security controls, and inspect network health.
        </p>
      </div>

      {/* Preferences Form */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="setting-alias"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Device Alias
            </label>
            <input
              id="setting-alias"
              type="text"
              maxLength={48}
              value={draft.alias}
              onChange={(e) => setDraft({ ...draft, alias: e.target.value })}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="setting-theme"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Theme
            </label>
            <select
              id="setting-theme"
              value={draft.theme}
              onChange={(e) => setDraft({ ...draft, theme: e.target.value })}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
              <option value="system">System</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="setting-dl"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Download Directory
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="setting-dl"
                type="text"
                value={draft.downloadDir}
                onChange={(e) => setDraft({ ...draft, downloadDir: e.target.value })}
                className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={() => void handlePickFolder()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--primary)]"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>Browse</span>
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="setting-dup"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Duplicate Files
            </label>
            <select
              id="setting-dup"
              value={draft.duplicatePolicy}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  duplicatePolicy: e.target.value as DuplicatePolicy,
                })
              }
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              <option value="keep_both">Keep Both (append suffix)</option>
              <option value="replace">Replace Existing</option>
              <option value="skip">Skip Existing</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="setting-tx-port"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                HTTPS Port
              </label>
              <input
                id="setting-tx-port"
                type="number"
                min={1024}
                max={65535}
                value={draft.transferPort}
                onChange={(e) =>
                  setDraft({ ...draft, transferPort: Number(e.target.value) || 53317 })
                }
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor="setting-disc-port"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                UDP Port
              </label>
              <input
                id="setting-disc-port"
                type="number"
                min={1024}
                max={65535}
                value={draft.discoveryPort}
                onChange={(e) =>
                  setDraft({ ...draft, discoveryPort: Number(e.target.value) || 53318 })
                }
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-[var(--border)] pt-4">
          <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
            <div>
              <div className="font-medium text-[var(--text-primary)]">
                Require Explicit Approval
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Prompt before saving incoming files from untrusted peers.
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.requiresApproval}
              onChange={(e) =>
                setDraft({ ...draft, requiresApproval: e.target.checked })
              }
              className="h-4 w-4 accent-[var(--primary)]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
            <div>
              <div className="font-medium text-[var(--text-primary)]">
                Enable Browser Sharing Portal
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Expose optional token-protected HTTP portal for devices without FastDrop.
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.browserGatewayEnabled}
              onChange={(e) =>
                setDraft({ ...draft, browserGatewayEnabled: e.target.checked })
              }
              className="h-4 w-4 accent-[var(--primary)]"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="min-h-[42px] rounded-xl bg-[var(--primary)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--primary-hover)]"
          >
            Save Preferences
          </button>
        </div>
      </form>

      {/* Trusted Devices */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-3 flex items-center gap-2">
          <Shield className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Trusted Devices ({trustedDevices.length})
          </h2>
        </div>

        {trustedDevices.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            No pinned trusted peers yet. You can trust a device when accepting an incoming offer.
          </p>
        ) : (
          <ul className="space-y-2">
            {trustedDevices.map((dev) => (
              <li
                key={dev.deviceId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--text-primary)]">
                    {dev.alias}{" "}
                    <span className="font-normal text-[var(--text-secondary)]">
                      ({deviceTypeLabel(dev.platform)})
                    </span>
                  </div>
                  <code className="font-mono text-[var(--accent)]">
                    {shortFingerprint(dev.fingerprint)}
                  </code>
                </div>

                <button
                  type="button"
                  onClick={() => void revokeTrustedDevice(dev.deviceId)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--error)]/40 px-2.5 py-1 text-xs font-medium text-[var(--error)] hover:bg-[var(--error)]/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Revoke</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Network & System Diagnostics */}
      <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[var(--primary)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Network & Storage Diagnostics
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void openWifiSettings()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
            >
              <Wifi className="h-3.5 w-3.5" />
              <span>Wi-Fi</span>
            </button>
            <button
              type="button"
              onClick={() => void refreshDiagnostics()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyDiagnostics()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
            >
              {copiedReport ? (
                <Check className="h-3.5 w-3.5 text-[var(--success)]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>Copy Report</span>
            </button>
          </div>
        </div>

        {diagnostics && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-3">
                <div className="text-[var(--text-secondary)]">HTTPS Server</div>
                <div className="mt-1 font-semibold text-[var(--text-primary)]">
                  {diagnostics.transferServerRunning
                    ? `Listening :${diagnostics.transferPort}`
                    : "Stopped"}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-3">
                <div className="text-[var(--text-secondary)]">UDP Discovery</div>
                <div className="mt-1 font-semibold text-[var(--text-primary)]">
                  {diagnostics.discovery.running
                    ? `Active :${diagnostics.discovery.discoveryPort} (${diagnostics.discovery.packetsSent}tx / ${diagnostics.discovery.packetsReceived}rx)`
                    : "Stopped"}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-3">
                <div className="text-[var(--text-secondary)]">Free Storage</div>
                <div className="mt-1 font-semibold text-[var(--text-primary)]">
                  {diagnostics.availableStorageBytes !== null
                    ? formatBytes(diagnostics.availableStorageBytes)
                    : diagnostics.storageError ?? "Unavailable"}
                </div>
              </div>
            </div>

            {diagnostics.troubleshootingHints.length > 0 && (
              <div className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 p-3 text-[var(--text-primary)]">
                <div className="mb-1 font-semibold">Diagnostics Hints</div>
                <ul className="list-inside list-disc space-y-1 text-[var(--text-secondary)]">
                  {diagnostics.troubleshootingHints.map((hint, i) => (
                    <li key={i}>{hint}</li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <div className="mb-1.5 font-medium text-[var(--text-secondary)]">
                Detected OS Network Interfaces ({diagnostics.discovery.activeInterfaces.length})
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {diagnostics.discovery.activeInterfaces.map((iface) => (
                  <div
                    key={`${iface.name}-${iface.ip}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[var(--text-primary)]">
                        {iface.name}
                      </div>
                      <div className="font-mono text-[var(--text-secondary)]">{iface.ip}</div>
                    </div>
                    <span className="shrink-0 rounded-full bg-[var(--surface-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      {iface.isHotspot
                        ? iface.hotspotType ?? "Hotspot"
                        : iface.isVirtual
                          ? "Virtual"
                          : "Physical"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

