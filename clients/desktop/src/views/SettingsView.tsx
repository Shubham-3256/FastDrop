import { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FolderOpen,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wifi,
} from "lucide-react";
import { Button } from "../components/ui/Button";
import { StatusBadge, ToggleSwitch } from "../components/ui/StateBlocks";
import { useFastDropStore } from "../store/useFastDropStore";
import type { AppSettingsRecord, DuplicatePolicy } from "../types/fastdrop";
import {
  deviceTypeLabel,
  formatBytes,
  humanSaveLocation,
  shortFingerprint,
} from "../utils/format";

export function SettingsView() {
  const settings = useFastDropStore((s) => s.settings);
  const deviceInfo = useFastDropStore((s) => s.deviceInfo);
  const trustedDevices = useFastDropStore((s) => s.trustedDevices);
  const diagnostics = useFastDropStore((s) => s.diagnostics);
  const animationsEnabled = useFastDropStore((s) => s.animationsEnabled);
  const notificationsEnabled = useFastDropStore((s) => s.notificationsEnabled);

  const updateSettings = useFastDropStore((s) => s.updateSettings);
  const pickDownloadFolder = useFastDropStore((s) => s.pickDownloadFolder);
  const revokeTrustedDevice = useFastDropStore((s) => s.revokeTrustedDevice);
  const refreshDiagnostics = useFastDropStore((s) => s.refreshDiagnostics);
  const openWifiSettings = useFastDropStore((s) => s.openWifiSettings);
  const setAnimationsEnabled = useFastDropStore((s) => s.setAnimationsEnabled);
  const setNotificationsEnabled = useFastDropStore((s) => s.setNotificationsEnabled);
  const pushToast = useFastDropStore((s) => s.pushToast);

  const [draft, setDraft] = useState<AppSettingsRecord | null>(settings);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  if (!draft) {
    return (
      <div className="py-8 text-[15px] text-[var(--text-secondary)]">
        Loading preferences...
      </div>
    );
  }

  const saveDraft = async (next: AppSettingsRecord) => {
    if (!next.alias.trim()) {
      pushToast("error", "Device name cannot be empty.");
      return;
    }
    if (next.transferPort === next.discoveryPort) {
      pushToast("error", "Transfer port and discovery port must be different.");
      return;
    }
    setDraft(next);
    await updateSettings({ ...next, alias: next.alias.trim() });
  };

  const handlePickFolder = async () => {
    const picked = await pickDownloadFolder();
    if (picked) {
      await saveDraft({ ...draft, downloadDir: picked });
    }
  };

  const handleCopyDiagnostics = async () => {
    if (!diagnostics) return;
    const sanitized = {
      appVersion: diagnostics.appVersion || "2.0.0",
      protocolVersion: diagnostics.protocolVersion || "1.0",
      platform: diagnostics.platform || "unknown",
      transferServerRunning: Boolean(diagnostics.transferServerRunning),
      transferPort: Number(diagnostics.transferPort || 53317),
      discoveryRunning: Boolean(diagnostics.discovery?.running),
      discoveryPort: Number(diagnostics.discovery?.discoveryPort || 53318),
      packetsSent: Number(diagnostics.discovery?.packetsSent || 0),
      packetsReceived: Number(diagnostics.discovery?.packetsReceived || 0),
      interfaceCount: diagnostics.discovery?.activeInterfaces?.length ?? 0,
      availableStorageBytes: diagnostics.availableStorageBytes ?? null,
      troubleshootingHints: diagnostics.troubleshootingHints ?? [],
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(sanitized, null, 2));
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 1800);
    } catch {
      pushToast("error", "Could not copy diagnostic report.");
    }
  };

  const saveDisplay = humanSaveLocation(draft.downloadDir, deviceInfo?.platform);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[28px] font-bold tracking-tight leading-tight text-[var(--text-primary)] md:text-[34px]">
          Settings
        </h1>
        <p className="mt-1.5 text-[15px] text-[var(--text-secondary)]">
          Customize appearance, transfer rules, trusted devices, and network diagnostics.
        </p>
      </div>

      {/* 1. Personalization */}
      <section className="space-y-4 border-b border-[var(--border)] pb-8">
        <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">Personalization</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="setting-alias"
              className="mb-1.5 block text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Device name
            </label>
            <div className="flex gap-2">
              <input
                id="setting-alias"
                type="text"
                maxLength={48}
                value={draft.alias}
                onChange={(e) => setDraft({ ...draft, alias: e.target.value })}
                className="min-w-0 flex-1 rounded-[9px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-[14px] text-[var(--text-primary)]"
              />
              <Button size="sm" variant="primary" onClick={() => void saveDraft(draft)}>
                Save
              </Button>
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-[13px] font-medium text-[var(--text-secondary)]">
              Appearance
            </span>
            <div className="inline-flex w-full rounded-[9px] border border-[var(--border)] bg-[var(--surface)] p-1">
              {(["dark", "light", "system"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => void saveDraft({ ...draft, theme: mode })}
                  className={`min-h-[34px] flex-1 rounded-[7px] text-[13px] font-medium capitalize transition-colors duration-150 ${
                    draft.theme === mode
                      ? "bg-[var(--accent)] font-semibold text-[#0A0A0A]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        <ToggleSwitch
          id="setting-animations"
          checked={animationsEnabled}
          onChange={setAnimationsEnabled}
          label="Smooth animations"
          description="Turn off for instant transitions without motion."
        />
      </section>

      {/* 2. Transfers */}
      <section className="space-y-4 border-b border-[var(--border)] pb-8">
        <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">Transfers</h2>

        <div className="flex flex-wrap items-center justify-between gap-3 py-1">
          <div className="min-w-0">
            <div className="text-[15px] font-medium text-[var(--text-primary)]">
              Default save location
            </div>
            <div className="mt-0.5 truncate text-[13px] text-[var(--text-secondary)]">
              {saveDisplay}
            </div>
          </div>

          {deviceInfo?.platform !== "android" && (
            <Button size="sm" variant="secondary" onClick={() => void handlePickFolder()}>
              <FolderOpen className="h-4 w-4" strokeWidth={1.75} />
              <span>Change</span>
            </Button>
          )}
        </div>

        <ToggleSwitch
          id="setting-approval"
          checked={draft.requiresApproval}
          onChange={(checked) => void saveDraft({ ...draft, requiresApproval: checked })}
          label="Ask before saving incoming files"
          description="Always confirm unknown devices before accepting transfers."
        />

        <ToggleSwitch
          id="setting-notifications"
          checked={notificationsEnabled}
          onChange={setNotificationsEnabled}
          label="Completion notifications"
          description="Show subtle status confirmations when transfers finish."
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div>
            <label
              htmlFor="setting-dup"
              className="block text-[15px] font-medium text-[var(--text-primary)]"
            >
              When file already exists
            </label>
            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              Choose how duplicate filenames are saved.
            </p>
          </div>
          <select
            id="setting-dup"
            value={draft.duplicatePolicy}
            onChange={(e) =>
              void saveDraft({
                ...draft,
                duplicatePolicy: e.target.value as DuplicatePolicy,
              })
            }
            className="rounded-[9px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-[14px] text-[var(--text-primary)]"
          >
            <option value="keep_both">Keep both</option>
            <option value="replace">Replace existing</option>
            <option value="skip">Skip</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <div>
            <label
              htmlFor="setting-protocol"
              className="block text-[14px] font-medium text-[var(--text-primary)]"
            >
              Transfer protocol
            </label>
            <p className="text-[12px] text-[var(--text-muted)]">
              Automatic selects the fastest reliable transport with TCP fallback.
            </p>
          </div>
          <select
            id="setting-protocol"
            value={draft.transferProtocol ?? "auto"}
            onChange={(e) =>
              void saveDraft({
                ...draft,
                transferProtocol: e.target.value as "auto" | "parallel_tcp" | "quic",
              })
            }
            className="rounded-[9px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-[14px] text-[var(--text-primary)]"
          >
            <option value="auto">Automatic (Recommended)</option>
            <option value="parallel_tcp">Parallel TCP</option>
            <option value="quic">QUIC</option>
          </select>
        </div>
      </section>

      {/* 3. Network & Privacy */}
      <section className="space-y-4 border-b border-[var(--border)] pb-8">
        <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">
          Network and privacy
        </h2>

        <div className="flex flex-wrap items-center justify-between gap-3 py-1">
          <div>
            <div className="text-[15px] font-medium text-[var(--text-primary)]">
              Device discovery
            </div>
            <div className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              {diagnostics?.discovery?.running
                ? "Looking for nearby peers on local Wi-Fi"
                : "Discovery paused or offline"}
            </div>
          </div>
          <StatusBadge tone={diagnostics?.discovery?.running ? "accent" : "neutral"}>
            {diagnostics?.discovery?.running ? "Visible" : "Offline"}
          </StatusBadge>
        </div>

        <ToggleSwitch
          id="setting-gateway"
          checked={draft.browserGatewayEnabled}
          onChange={(checked) => void saveDraft({ ...draft, browserGatewayEnabled: checked })}
          label="Browser sharing portal"
          description="Allow web browsers on your local network to transfer with a temporary code."
        />

        <div className="pt-2">
          <div className="mb-2.5 flex items-center gap-2 text-[15px] font-medium text-[var(--text-primary)]">
            <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
            <span>Trusted devices ({trustedDevices.length})</span>
          </div>

          {trustedDevices.length === 0 ? (
            <p className="text-[13px] text-[var(--text-secondary)]">
              No trusted devices yet. You can trust a device when accepting an incoming transfer.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)] rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
              {trustedDevices.map((dev) => (
                <li
                  key={dev.deviceId}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[var(--text-primary)]">
                      {dev.alias}
                    </div>
                    <div className="text-[12px] text-[var(--text-secondary)]">
                      {deviceTypeLabel(dev.platform)}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void revokeTrustedDevice(dev.deviceId)}
                    aria-label={`Remove ${dev.alias}`}
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                    <span>Remove</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* 4. Advanced (Technical & Diagnostics) */}
      <section className="space-y-4 border-b border-[var(--border)] pb-8">
        <button
          type="button"
          onClick={() => setAdvancedOpen((v) => !v)}
          aria-expanded={advancedOpen}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <div>
            <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">Advanced</h2>
            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              Network interfaces, ports, security fingerprints, and diagnostic export.
            </p>
          </div>
          {advancedOpen ? (
            <ChevronUp className="h-5 w-5 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} />
          ) : (
            <ChevronDown className="h-5 w-5 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} />
          )}
        </button>

        {advancedOpen && (
          <div className="space-y-4 pt-2 text-[13px]">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => void openWifiSettings()}>
                <Wifi className="h-4 w-4" strokeWidth={1.75} />
                <span>Wi-Fi settings</span>
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void refreshDiagnostics()}>
                <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
                <span>Refresh diagnostics</span>
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleCopyDiagnostics()}>
                {copiedReport ? (
                  <Check className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Copy className="h-4 w-4" strokeWidth={1.75} />
                )}
                <span>Export diagnostics</span>
              </Button>
            </div>

            {diagnostics && (
              <div className="space-y-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <div className="text-[12px] text-[var(--text-muted)]">Transfer server</div>
                    <div className="tabular-nums font-semibold text-[var(--text-primary)]">
                      {diagnostics.transferServerRunning
                        ? `Active (:${diagnostics.transferPort || 53317})`
                        : "Inactive"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] text-[var(--text-muted)]">Discovery packets</div>
                    <div className="tabular-nums font-semibold text-[var(--text-primary)]">
                      {diagnostics.discovery?.packetsSent ?? 0} sent /{" "}
                      {diagnostics.discovery?.packetsReceived ?? 0} recv
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] text-[var(--text-muted)]">Available storage</div>
                    <div className="tabular-nums font-semibold text-[var(--text-primary)]">
                      {diagnostics.availableStorageBytes !== null &&
                      diagnostics.availableStorageBytes !== undefined
                        ? formatBytes(diagnostics.availableStorageBytes)
                        : "Unavailable"}
                    </div>
                  </div>
                </div>

                <div className="border-t border-[var(--border)] pt-3">
                  <div className="text-[12px] text-[var(--text-muted)]">TLS fingerprint</div>
                  <div className="mt-0.5 break-all tabular-nums text-[var(--text-primary)]">
                    {diagnostics.fingerprint
                      ? shortFingerprint(diagnostics.fingerprint)
                      : "Unavailable"}
                  </div>
                </div>

                <div className="border-t border-[var(--border)] pt-3">
                  <div className="mb-1.5 text-[12px] text-[var(--text-muted)]">
                    Interfaces ({diagnostics.discovery?.activeInterfaces?.length ?? 0})
                  </div>
                  <div className="space-y-1.5">
                    {(diagnostics.discovery?.activeInterfaces ?? []).map((iface) => (
                      <div
                        key={`${iface.name}-${iface.ip}`}
                        className="flex items-center justify-between gap-2 rounded-[8px] bg-[var(--surface-elevated)] px-3 py-1.5"
                      >
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {iface.name}
                        </span>
                        <span className="tabular-nums text-[var(--text-secondary)]">
                          {iface.ip}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 5. About */}
      <section className="space-y-2 pb-4 text-[13px] text-[var(--text-secondary)]">
        <h2 className="text-[19px] font-semibold text-[var(--text-primary)]">About</h2>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span>fastdrop. Local Peer-to-Peer Transfer</span>
          <span className="tabular-nums font-medium text-[var(--text-primary)]">
            v{diagnostics?.appVersion ?? "2.0.0"} ({deviceTypeLabel(deviceInfo?.platform ?? "unknown")})
          </span>
        </div>
        <p className="text-[12px] text-[var(--text-muted)]">
          Typography: Tiny5 Duo (SIL Open Font License 1.1). Icons: Lucide (ISC License). Core engine: Rust, Tokio, Axum & Rustls.
        </p>
      </section>
    </div>
  );
}
