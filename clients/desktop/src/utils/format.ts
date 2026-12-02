import type { DeviceType } from "../types/fastdrop";

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes) || bytes < 0) {
    return "0 B";
  }
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** idx;
  return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function formatEta(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0 || !Number.isFinite(seconds)) return "--";
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (mins < 60) return `${mins}m ${secs}s`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

export function formatTimestamp(epochMs: number): string {
  if (!epochMs) return "--";
  return new Date(epochMs).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function shortFingerprint(fp: string): string {
  if (!fp) return "unverified";
  const clean = fp.replace(/^sha256:/i, "");
  if (clean.length <= 12) return clean;
  return `${clean.slice(0, 6)}...${clean.slice(-6)}`;
}

export function deviceTypeLabel(platform: DeviceType): string {
  switch (platform) {
    case "windows":
      return "Windows";
    case "android":
      return "Android";
    case "macos":
      return "macOS";
    case "linux":
      return "Linux";
    case "ios":
      return "iOS";
    case "webbrowser":
      return "Browser";
    default:
      return "Device";
  }
}

export function buildPairingQrPayload(
  ip: string,
  port: number,
  fingerprint: string,
  alias: string
): string {
  const params = new URLSearchParams({
    ip,
    port: String(port),
    fp: fingerprint,
    alias,
  });
  return `fastdrop://pair?${params.toString()}`;
}

export interface ParsedPairingQr {
  ip: string;
  port: number;
  fingerprint?: string;
  alias?: string;
}

export function parsePairingQrPayload(raw: string): ParsedPairingQr | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("fastdrop://")) {
    try {
      const normalized = trimmed.replace("fastdrop://pair", "http://fastdrop.local/pair");
      const url = new URL(normalized);
      const ip = url.searchParams.get("ip");
      const portRaw = url.searchParams.get("port");
      const fp = url.searchParams.get("fp") || undefined;
      const alias = url.searchParams.get("alias") || undefined;
      if (ip && portRaw) {
        const port = Number(portRaw);
        if (Number.isInteger(port) && port > 0 && port <= 65535) {
          return { ip, port, fingerprint: fp, alias };
        }
      }
    } catch {
      return null;
    }
  }

  // Fallback for bare IP:PORT or IPv4 strings
  const ipPortMatch = trimmed.match(/^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?$/);
  if (ipPortMatch) {
    const port = ipPortMatch[2] ? Number(ipPortMatch[2]) : 53317;
    if (port > 0 && port <= 65535) {
      return { ip: ipPortMatch[1], port };
    }
  }

  return null;
}

