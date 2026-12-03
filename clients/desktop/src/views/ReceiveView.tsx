import { useState } from "react";
import {
  ArrowDownLeft,
  Check,
  Copy,
  FolderOpen,
  Globe,
  ScanLine,
  ShieldCheck,
} from "lucide-react";
import { QrCodeCanvas } from "../components/QrCodeCanvas";
import { Button } from "../components/ui/Button";
import { SheetOrDialog } from "../components/ui/SheetOrDialog";
import { StatusBadge, ToggleSwitch } from "../components/ui/StateBlocks";
import { useFastDropStore } from "../store/useFastDropStore";
import { buildPairingQrPayload, humanSaveLocation } from "../utils/format";

export function ReceiveView() {
  const deviceInfo = useFastDropStore((s) => s.deviceInfo);
  const settings = useFastDropStore((s) => s.settings);
  const gateway = useFastDropStore((s) => s.gateway);
  const diagnostics = useFastDropStore((s) => s.diagnostics);
  const incomingOffer = useFastDropStore((s) => s.incomingOffer);
  const animationsEnabled = useFastDropStore((s) => s.animationsEnabled);
  const updateSettings = useFastDropStore((s) => s.updateSettings);
  const openDownloadFolder = useFastDropStore((s) => s.openDownloadFolder);
  const pushToast = useFastDropStore((s) => s.pushToast);

  const [qrOpen, setQrOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const isDiscoverable = Boolean(
    deviceInfo?.primaryIp && (diagnostics ? diagnostics.transferServerRunning : true)
  );

  const pairingPayload = deviceInfo?.primaryIp
    ? buildPairingQrPayload(
        deviceInfo.primaryIp,
        deviceInfo.transferPort,
        deviceInfo.fingerprint,
        deviceInfo.alias
      )
    : null;

  const saveLabel = humanSaveLocation(deviceInfo?.downloadDir, deviceInfo?.platform);

  const copyGatewayUrl = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      pushToast("info", val);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div>
        <h1 className="text-[28px] font-bold tracking-tight leading-tight text-[var(--text-primary)] md:text-[34px]">
          Receive files
        </h1>
        <p className="mt-1.5 text-[15px] text-[var(--text-secondary)]">
          Keep this screen open so nearby devices can find and send files to you.
        </p>
      </div>

      {/* Calm Primary Availability Section */}
      <section className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface-elevated)]">
              {isDiscoverable && animationsEnabled && (
                <>
                  <span aria-hidden="true" className="fd-receive-wave" />
                  <span aria-hidden="true" className="fd-receive-wave fd-receive-wave--delayed" />
                </>
              )}
              <ArrowDownLeft
                className={`fd-receive-arrow relative z-10 h-6 w-6 text-[var(--text-primary)] ${
                  incomingOffer ? "fd-receive-arrow--incoming" : ""
                }`}
                strokeWidth={1.75}
              />
              {isDiscoverable && (
                <span
                  aria-hidden="true"
                  className="animate-lime-pulse absolute -top-1 -right-1 z-20 h-3 w-3 rounded-full border-2 border-[var(--surface)] bg-[var(--accent)]"
                />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[18px] font-semibold text-[var(--text-primary)]">
                  {isDiscoverable ? "Ready to receive" : "Unavailable offline"}
                </span>
                <StatusBadge tone={isDiscoverable ? "accent" : "neutral"}>
                  {isDiscoverable ? "Discoverable" : "No network"}
                </StatusBadge>
              </div>
              <p className="mt-1 truncate text-[14px] text-[var(--text-secondary)]">
                Visible as <strong className="text-[var(--text-primary)]">{deviceInfo?.alias ?? "This device"}</strong>
              </p>
            </div>
          </div>

          <div className="flex w-full flex-wrap gap-2.5 sm:w-auto">
            <Button
              variant="primary"
              size="md"
              disabled={!pairingPayload}
              onClick={() => setQrOpen(true)}
            >
              <ScanLine className="h-4 w-4" strokeWidth={1.75} />
              <span>Pairing QR</span>
            </Button>
            <Button variant="secondary" size="md" onClick={() => void openDownloadFolder()}>
              <FolderOpen className="h-4 w-4" strokeWidth={1.75} />
              <span>Downloads</span>
            </Button>
          </div>
        </div>

        {/* Clean Flat Details Divider Rows */}
        <div className="mt-6 divide-y divide-[var(--border)] border-t border-[var(--border)] text-[14px]">
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="text-[var(--text-secondary)]">Save location</span>
            <span className="font-medium text-[var(--text-primary)]">{saveLabel}</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="flex items-center gap-2 text-[var(--text-secondary)]">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
              <span>Incoming approval</span>
            </span>
            <span className="font-medium text-[var(--text-primary)]">
              {settings?.requiresApproval ? "Ask before saving" : "Auto-accept enabled"}
            </span>
          </div>
        </div>
      </section>

      {/* Optional Browser Sharing Entry Point */}
      <section className="border-t border-[var(--border)] pt-6">
        <div className="flex items-center gap-2 text-[18px] font-semibold text-[var(--text-primary)]">
          <Globe className="h-5 w-5" strokeWidth={1.75} />
          <h2>Browser sharing</h2>
        </div>
        <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
          Share or receive files with any device that does not have fastdrop installed.
        </p>

        {settings && (
          <div className="mt-3">
            <ToggleSwitch
              id="receive-browser-portal-toggle"
              checked={settings.browserGatewayEnabled}
              onChange={(checked) =>
                void updateSettings({ ...settings, browserGatewayEnabled: checked })
              }
              label="Enable local web portal"
              description="Protected with a temporary single-session access token."
            />
          </div>
        )}

        {settings?.browserGatewayEnabled && gateway && (
          <div className="fd-session-card-enter mt-4 flex w-full min-w-0 flex-col items-start justify-between gap-4 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center">
            <div className="w-full min-w-0 flex-1 space-y-2 text-[13px]">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
                  {gateway.url && animationsEnabled && (
                    <span aria-hidden="true" className="fd-portal-pulse" />
                  )}
                  <span
                    className={`relative h-2 w-2 rounded-full ${
                      gateway.url ? "bg-[var(--accent)]" : "bg-[var(--text-muted)]"
                    }`}
                  />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                  {gateway.url ? "Session active" : "Waiting for network"}
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  · Local HTTP
                </span>
              </div>
              <div className="text-[var(--text-secondary)]">Portal address</div>
              <div className="flex w-full min-w-0 items-start gap-2 font-medium text-[var(--text-primary)]">
                <span className="min-w-0 flex-1 break-all [overflow-wrap:anywhere]">
                  {gateway.url ?? "Connect to Wi-Fi to generate portal link"}
                </span>
                {gateway.url && (
                  <button
                    type="button"
                    aria-label="Copy browser portal URL"
                    onClick={() => void copyGatewayUrl(gateway.url ?? "")}
                    className="shrink-0 rounded-[6px] p-1 text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                  >
                    {copied ? (
                      <Check className="h-4 w-4 text-[var(--accent)]" strokeWidth={2} />
                    ) : (
                      <Copy className="h-4 w-4" strokeWidth={1.75} />
                    )}
                  </button>
                )}
              </div>
              <div className="text-[var(--text-secondary)]">
                Access code:{" "}
                <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                  {gateway.token}
                </span>
              </div>
            </div>

            {gateway.url && (
              <QrCodeCanvas value={gateway.url} size={112} label="Browser sharing QR code" />
            )}
          </div>
        )}
      </section>

      <SheetOrDialog
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        title="Pairing QR"
        subtitle="Scan from another fastdrop device to connect instantly."
      >
        <div className="flex flex-col items-center space-y-4 text-center">
          {pairingPayload ? (
            <>
              <QrCodeCanvas value={pairingPayload} size={200} label="Device pairing QR code" />
              <div className="text-[14px] text-[var(--text-secondary)]">
                Device: <strong className="text-[var(--text-primary)]">{deviceInfo?.alias}</strong>
              </div>
            </>
          ) : (
            <p className="py-6 text-[14px] text-[var(--text-secondary)]">
              Connect to Wi-Fi or turn on a hotspot first.
            </p>
          )}
        </div>
      </SheetOrDialog>
    </div>
  );
}
