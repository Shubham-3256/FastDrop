export type DeviceType =
  | "windows"
  | "android"
  | "linux"
  | "macos"
  | "ios"
  | "webbrowser"
  | "unknown";

export type DuplicatePolicy = "keep_both" | "replace" | "skip";

export type TransferState =
  | "IDLE"
  | "DISCOVERING"
  | "CONNECTING"
  | "AUTHENTICATING"
  | "AWAITING_ACCEPTANCE"
  | "TRANSFERRING"
  | "PAUSED"
  | "VERIFYING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED"
  | "REJECTED";

export interface LocalDeviceSummary {
  deviceId: string;
  alias: string;
  platform: DeviceType;
  fingerprint: string;
  transferPort: number;
  discoveryPort: number;
  downloadDir: string;
  primaryIp: string | null;
  isHotspot: boolean;
  hotspotType: string | null;
}

export interface AppSettingsRecord {
  alias: string;
  downloadDir: string;
  theme: "dark" | "light" | "system" | string;
  transferPort: number;
  discoveryPort: number;
  requiresApproval: boolean;
  duplicatePolicy: DuplicatePolicy;
  browserGatewayEnabled: boolean;
  transferProtocol?: "auto" | "parallel_tcp" | "quic";
}

export interface SelectedFileDto {
  relativeName: string;
  absolutePath: string;
  sizeBytes: number;
}

export interface DiscoveryCapabilities {
  tls: boolean;
  resume: boolean;
  folders: boolean;
}

export interface PeerInfo {
  deviceId: string;
  alias: string;
  platform: DeviceType;
  port: number;
  fingerprint: string;
  primaryIp: string;
  addresses: string[];
  capabilities: DiscoveryCapabilities;
  lastSeenEpochMs: number;
}

export type TransferFileStatus =
  | "WAITING"
  | "TRANSFERRING"
  | "PAUSED"
  | "INTERRUPTED"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export interface TransferFileItem {
  fileId: string;
  filename: string;
  relativePath: string;
  totalBytes: number;
  transferredBytes: number;
  status: TransferFileStatus;
  error?: string | null;
}

export interface TransferProgressSnapshot {
  transferId: string | null;
  isSender: boolean;
  state: TransferState;
  bytesTransferred: number;
  totalBytes: number;
  currentFile: string;
  fileIndex: number;
  totalFiles: number;
  speedMbps: number;
  etaSeconds: number;
  sasCode: string | null;
  remotePeerName: string | null;
  errorMessage: string | null;
  files?: TransferFileItem[];
}

export interface UiTransferEvent {
  kind: "state_changed" | "incoming_offer" | "progress" | "file_completed";
  transferId: string;
  isSender: boolean;
  state: TransferState | null;
  peerName: string | null;
  sasCode: string | null;
  error: string | null;
  currentFile: string | null;
  fileIndex: number | null;
  totalFiles: number | null;
  bytesTransferred: number | null;
  totalBytes: number | null;
  speedMbps: number | null;
  etaSeconds: number | null;
  senderDeviceId: string | null;
  senderFingerprint: string | null;
  savedPath?: string | null;
}

export interface TrustedDeviceRecord {
  deviceId: string;
  alias: string;
  platform: DeviceType;
  fingerprint: string;
  trustedAtEpochMs: number;
}

export interface TransferHistoryRecord {
  transferId: string;
  direction: "sent" | "received" | string;
  peerId: string;
  peerName: string;
  status: string;
  totalBytes: number;
  transferredBytes: number;
  fileCount: number;
  summaryName: string;
  startedAtEpochMs: number;
  finishedAtEpochMs: number | null;
  errorMessage: string | null;
  savedPath?: string | null;
}

export interface NetworkInterfaceInfo {
  name: string;
  ip: string;
  netmask: string | null;
  broadcast: string | null;
  isVirtual: boolean;
  isHotspot: boolean;
  hotspotType: string | null;
  priority: number;
}

export interface DiscoveryDiagnostics {
  running: boolean;
  discoveryPort: number;
  multicastJoined: boolean;
  lastError: string | null;
  activeInterfaces: NetworkInterfaceInfo[];
  packetsSent: number;
  packetsReceived: number;
}

export interface LogEntry {
  timestampEpochMs: number;
  level: string;
  category: string;
  message: string;
}

export interface NetworkDiagnosticsReport {
  appVersion: string;
  protocolVersion: string;
  deviceId: string;
  alias: string;
  platform: DeviceType;
  fingerprint: string;
  transferServerRunning: boolean;
  transferPort: number;
  transferServerError: string | null;
  discovery: DiscoveryDiagnostics;
  primaryIp: string | null;
  downloadDir: string;
  availableStorageBytes: number | null;
  storageError: string | null;
  troubleshootingHints: string[];
  recentLogs: LogEntry[];
}

export interface BrowserGatewayStatus {
  enabled: boolean;
  running: boolean;
  port: number;
  token: string;
  url: string | null;
  lastError: string | null;
}

