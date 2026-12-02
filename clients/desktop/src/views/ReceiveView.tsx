import { useState } from "react";
import { Check, Copy, FolderOpen, Globe, Radio, Shield } from "lucide-react";
import { QrCodeCanvas } from "../components/QrCodeCanvas";
import { useFastDropStore } from "../store/useFastDropStore";
import { buildPairingQrPayload, shortFingerprint } from "../utils/format";

export function ReceiveView() {
  const deviceInfo = useFastDropStore((s) => s.deviceInfo);
  const settings = useFastDropStore((s) => s.settings);
  const gateway = useFastDropStore((s) => s.gateway);
  const updateSettings = useFastDropStore((s) => s.updateSettings);
  const openDownloadFolder = useFastDropStore((s) => s.openDownloadFolder);
  const pushToast = useFastDropStore((s) => s.pushToast);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      pushToast("info", val);
    }
  };

  const pairingPayload =
    deviceInfo?.primaryIp
      ? buildPairingQrPayload(
          deviceInfo.primaryIp,
          deviceInfo.transferPort,
          deviceInfo.fingerprint,
          deviceInfo.alias
        )
      : null;

  const toggleBrowserGateway = () => {
    if (!settings) return;
    void updateSettings({
      ...settings,
      browserGatewayEnabled: !settings.browserGatewayEnabled,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Receive Files
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Ready to receive encrypted HTTPS transfers on your local network or hotspot.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void openDownloadFolder()}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--primary)]"
        >
          <FolderOpen className="h-4 w-4 text-[var(--primary)]" />
          <span>Open Save Folder</span>
        </button>
      </div>

      {/* Main Identity + Pairing QR Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--success)]/15 text-[var(--success)]">
                <Radio className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-base font-semibold text-[var(--text-primary)]">
                  {deviceInfo?.alias ?? "FastDrop Device"}
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  {deviceInfo?.primaryIp
                    ? deviceInfo.isHotspot
                      ? `Hotspot Active (${deviceInfo.hotspotType ?? "Local AP"})`
                      : "Visible to devices on same LAN / Wi-Fi"
                    : "No active LAN network detected"}
                </div>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1 text-xs font-medium text-[var(--text-primary)]">
              <Shield className="h-3.5 w-3.5 text-[var(--accent)]" />
              {settings?.requiresApproval ? "Manual Approval" : "Auto-Accept"}
            </span>
          </div>

          <dl className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border)] bg-[var(--background)] p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Endpoint Address</dt>
              <dd className="mt-1 flex items-center gap-2 font-mono text-xs text-[var(--text-primary)]">
                <span className="truncate">
                  {deviceInfo?.primaryIp
                    ? `${deviceInfo.primaryIp}:${deviceInfo.transferPort}`
                    : "Unavailable"}
                </span>
                {deviceInfo?.primaryIp && (
                  <button
                    type="button"
                    aria-label="Copy endpoint address"
                    onClick={() =>
                      void copyText(
                        "addr",
                        `${deviceInfo.primaryIp}:${deviceInfo.transferPort}`
                      )
                    }
                    className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--primary)]"
                  >
                    {copiedKey === "addr" ? (
                      <Check className="h-3.5 w-3.5 text-[var(--success)]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </dd>
            </div>

            <div>
              <dt className="text-xs text-[var(--text-secondary)]">TLS Fingerprint</dt>
              <dd className="mt-1 flex items-center gap-2 font-mono text-xs text-[var(--accent)]">
                <span className="truncate">
                  {deviceInfo ? shortFingerprint(deviceInfo.fingerprint) : "--"}
                </span>
                {deviceInfo && (
                  <button
                    type="button"
                    aria-label="Copy full TLS fingerprint"
                    onClick={() => void copyText("fp", deviceInfo.fingerprint)}
                    className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--primary)]"
                  >
                    {copiedKey === "fp" ? (
                      <Check className="h-3.5 w-3.5 text-[var(--success)]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </dd>
            </div>

            <div className="sm:col-span-2">
              <dt className="text-xs text-[var(--text-secondary)]">Save Location</dt>
              <dd className="mt-1 truncate text-xs font-medium text-[var(--text-primary)]">
                {deviceInfo?.downloadDir || "Default system downloads directory"}
              </dd>
            </div>
          </dl>
        </section>

        {/* Pairing QR Card */}
        <section className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center">
          <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            Fast Pair QR
          </div>
          {pairingPayload ? (
            <>
              <QrCodeCanvas value={pairingPayload} size={156} label="Device pairing QR code" />
              <p className="mt-3 text-xs text-[var(--text-secondary)]">
                Scan from another FastDrop device to connect directly by TLS fingerprint.
              </p>
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--border)] px-4 py-8 text-xs text-[var(--text-secondary)]">
              Connect to Wi-Fi or enable Hotspot to generate a local pairing QR code.
            </div>
          )}
        </section>
      </div>

      {/* Optional Browser Sharing Gateway */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-elevated)] text-[var(--accent)]">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Browser Sharing Portal (Optional)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Let devices without the FastDrop app send or download queued files via a token-protected web portal.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={Boolean(settings?.browserGatewayEnabled)}
            onClick={toggleBrowserGateway}
            className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              settings?.browserGatewayEnabled
                ? "bg-[var(--primary)] text-white"
                : "border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
            }`}
          >
            {settings?.browserGatewayEnabled ? "Portal Enabled" : "Enable Portal"}
          </button>
        </div>

        {settings?.browserGatewayEnabled && gateway && (
          <div className="mt-4 flex flex-col items-start justify-between gap-4 rounded-xl border border-[var(--border)] bg-[var(--background)] p-4 sm:flex-row sm:items-center">
            <div className="min-w-0 space-y-1.5 text-xs">
              <div className="text-[var(--text-secondary)]">Portal URL</div>
              <div className="flex items-center gap-2 font-mono text-[var(--text-primary)]">
                <span className="truncate">
                  {gateway.url ?? `http://<local-ip>:${gateway.port}/?token=${gateway.token}`}
                </span>
                {gateway.url && (
                  <button
                    type="button"
                    aria-label="Copy browser portal URL"
                    onClick={() => void copyText("gw", gateway.url ?? "")}
                    className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--primary)]"
                  >
                    {copiedKey === "gw" ? (
                      <Check className="h-3.5 w-3.5 text-[var(--success)]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </div>
              <div>
                Access Token:{" "}
                <code className="rounded bg-[var(--surface-elevated)] px-2 py-0.5 font-mono font-semibold text-[var(--accent)]">
                  {gateway.token}
                </code>
              </div>
              {gateway.lastError && (
                <div className="text-[var(--error)]">{gateway.lastError}</div>
              )}
            </div>

            {gateway.url && (
              <QrCodeCanvas value={gateway.url} size={120} label="Browser gateway QR code" />
            )}
          </div>
        )}
      </section>
    </div>
  );
}

