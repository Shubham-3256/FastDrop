import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import type {
  AppSettingsRecord,
  BrowserGatewayStatus,
  DeviceType,
  LocalDeviceSummary,
  NetworkDiagnosticsReport,
  NetworkInterfaceInfo,
  PeerInfo,
  SelectedFileDto,
  TransferHistoryRecord,
  TransferProgressSnapshot,
  TrustedDeviceRecord,
  UiTransferEvent,
} from "../types/fastdrop";

export interface FastDropBackendAdapter {
  isNativeRuntime: () => boolean;
  getDeviceInfo: () => Promise<LocalDeviceSummary>;
  getSettings: () => Promise<AppSettingsRecord>;
  updateSettings: (settings: AppSettingsRecord) => Promise<AppSettingsRecord>;
  pickFiles: () => Promise<SelectedFileDto[]>;
  pickFolder: () => Promise<SelectedFileDto[]>;
  pickDownloadFolder: () => Promise<string | null>;
  addPathsToQueue: (paths: string[]) => Promise<SelectedFileDto[]>;
  removeSelectedFile: (index: number) => Promise<void>;
  clearSelectedFiles: () => Promise<void>;
  getSelectedFiles: () => Promise<SelectedFileDto[]>;
  startDiscovery: () => Promise<void>;
  refreshDiscovery: () => Promise<void>;
  stopDiscovery: () => Promise<void>;
  getDiscoveredPeers: () => Promise<PeerInfo[]>;
  probeManualPeer: (ipOrAddr: string) => Promise<PeerInfo>;
  acceptOffer: (transferId: string) => Promise<void>;
  rejectOffer: (transferId: string) => Promise<void>;
  sendToPeer: (
    targetAddr: string,
    expectedFingerprint: string | null,
    peerName: string | null
  ) => Promise<string>;
  pauseTransfer: () => Promise<void>;
  resumeTransfer: () => Promise<void>;
  cancelTransfer: (transferId: string | null) => Promise<void>;
  dismissTransfer: () => Promise<void>;
  getTransferStatus: () => Promise<TransferProgressSnapshot>;
  listTrustedDevices: () => Promise<TrustedDeviceRecord[]>;
  trustDevice: (
    deviceId: string,
    alias: string,
    platform: DeviceType,
    fingerprint: string
  ) => Promise<void>;
  revokeTrustedDevice: (deviceId: string) => Promise<void>;
  listTransferHistory: () => Promise<TransferHistoryRecord[]>;
  clearTransferHistory: () => Promise<void>;
  deleteHistoryEntry: (transferId: string) => Promise<void>;
  openFilePath: (path: string) => Promise<void>;
  openContainingFolder: (path: string) => Promise<void>;
  getDiagnostics: () => Promise<NetworkDiagnosticsReport>;
  getGatewayStatus: () => Promise<BrowserGatewayStatus>;
  getActiveInterfaces: () => Promise<NetworkInterfaceInfo[]>;
  openDownloadFolder: () => Promise<void>;
  openWifiSettings: () => Promise<void>;
  subscribeTransferEvents: (cb: (ev: UiTransferEvent) => void) => Promise<UnlistenFn>;
  subscribePeerUpdates: (cb: (peers: PeerInfo[]) => void) => Promise<UnlistenFn>;
  subscribeFileDrop: (cb: (paths: string[]) => void) => Promise<UnlistenFn>;
}

declare global {
  interface AndroidNativeBridge {
    openSafFilePicker: () => void;
    openSafFolderPicker: () => void;
    openWifiSettings: () => void;
    openDownloadFolder: () => void;
    saveToDownloads: (sourcePath: string, relativeName: string) => void;
    setThemeBars: (isDark: boolean) => void;
    startForegroundSync: (title: string) => void;
    stopForegroundSync: () => void;
  }

  interface Window {
    __TAURI_INTERNALS__?: unknown;
    __FASTDROP_TEST_ADAPTER__?: FastDropBackendAdapter;
    FastDropAndroid?: AndroidNativeBridge;
    __fastdropOnAndroidFilesStaged?: (paths: string[]) => void;
  }
}

function androidPickViaSaf(kind: "file" | "folder"): Promise<SelectedFileDto[]> {
  return new Promise((resolve, reject) => {
    const bridge = window.FastDropAndroid;
    if (!bridge) {
      reject(new Error("Android bridge unavailable"));
      return;
    }
    window.__fastdropOnAndroidFilesStaged = async (paths: string[]) => {
      delete window.__fastdropOnAndroidFilesStaged;
      try {
        if (!paths || paths.length === 0) {
          resolve([]);
          return;
        }
        const added = await invoke<SelectedFileDto[]>("add_paths_to_queue", { paths });
        resolve(added);
      } catch (err) {
        reject(err);
      }
    };
    if (kind === "folder") {
      bridge.openSafFolderPicker();
    } else {
      bridge.openSafFilePicker();
    }
  });
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
}

function unmountedPreviewError(): Promise<never> {
  return Promise.reject(
    new Error(
      "Native FastDrop Rust core is unavailable in standalone browser preview. Launch the Tauri desktop or Android app."
    )
  );
}

const nativeTauriAdapter: FastDropBackendAdapter = {
  isNativeRuntime: () => true,
  getDeviceInfo: () => invoke<LocalDeviceSummary>("get_device_info"),
  getSettings: () => invoke<AppSettingsRecord>("get_settings"),
  updateSettings: (settings) =>
    invoke<AppSettingsRecord>("update_settings", {
      alias: settings.alias,
      downloadDir: settings.downloadDir,
      theme: settings.theme,
      transferPort: settings.transferPort,
      discoveryPort: settings.discoveryPort,
      requiresApproval: settings.requiresApproval,
      duplicatePolicy: settings.duplicatePolicy,
      browserGatewayEnabled: settings.browserGatewayEnabled,
    }),
  pickFiles: () =>
    typeof window !== "undefined" && window.FastDropAndroid
      ? androidPickViaSaf("file")
      : invoke<SelectedFileDto[]>("pick_files"),
  pickFolder: () =>
    typeof window !== "undefined" && window.FastDropAndroid
      ? androidPickViaSaf("folder")
      : invoke<SelectedFileDto[]>("pick_folder"),
  pickDownloadFolder: () => invoke<string | null>("pick_download_folder"),
  addPathsToQueue: (paths) => invoke<SelectedFileDto[]>("add_paths_to_queue", { paths }),
  removeSelectedFile: (index) => invoke<void>("remove_selected_file", { index }),
  clearSelectedFiles: () => invoke<void>("clear_selected_files"),
  getSelectedFiles: () => invoke<SelectedFileDto[]>("get_selected_files"),
  startDiscovery: () => invoke<void>("start_discovery"),
  refreshDiscovery: () => invoke<void>("refresh_discovery"),
  stopDiscovery: () => invoke<void>("stop_discovery"),
  getDiscoveredPeers: () => invoke<PeerInfo[]>("get_discovered_peers"),
  probeManualPeer: (ipOrAddr) => invoke<PeerInfo>("probe_manual_peer", { ipOrAddr }),
  acceptOffer: (transferId) => invoke<void>("accept_offer", { transferId }),
  rejectOffer: (transferId) => invoke<void>("reject_offer", { transferId }),
  sendToPeer: (targetAddr, expectedFingerprint, peerName) =>
    invoke<string>("send_to_peer", {
      targetAddr,
      expectedFingerprint,
      peerName,
    }),
  pauseTransfer: () => invoke<void>("pause_transfer"),
  resumeTransfer: () => invoke<void>("resume_transfer"),
  cancelTransfer: (transferId) => invoke<void>("cancel_transfer", { transferId }),
  dismissTransfer: () => invoke<void>("dismiss_transfer"),
  getTransferStatus: () => invoke<TransferProgressSnapshot>("get_transfer_status"),
  listTrustedDevices: () => invoke<TrustedDeviceRecord[]>("list_trusted_devices"),
  trustDevice: (deviceId, alias, platform, fingerprint) =>
    invoke<void>("trust_device", { deviceId, alias, platform, fingerprint }),
  revokeTrustedDevice: (deviceId) => invoke<void>("revoke_trusted_device", { deviceId }),
  listTransferHistory: () => invoke<TransferHistoryRecord[]>("list_transfer_history"),
  clearTransferHistory: () => invoke<void>("clear_transfer_history"),
  deleteHistoryEntry: (transferId) => invoke<void>("delete_history_entry", { transferId }),
  openFilePath: (path) => invoke<void>("open_file_path", { path }),
  openContainingFolder: (path) => invoke<void>("open_containing_folder", { path }),
  getDiagnostics: () => invoke<NetworkDiagnosticsReport>("get_diagnostics"),
  getGatewayStatus: () => invoke<BrowserGatewayStatus>("get_gateway_status"),
  getActiveInterfaces: () => invoke<NetworkInterfaceInfo[]>("get_active_interfaces"),
  openDownloadFolder: async () => {
    if (typeof window !== "undefined" && window.FastDropAndroid) {
      window.FastDropAndroid.openDownloadFolder();
      return;
    }
    return invoke<void>("open_download_folder");
  },
  openWifiSettings: async () => {
    if (typeof window !== "undefined" && window.FastDropAndroid) {
      window.FastDropAndroid.openWifiSettings();
      return;
    }
    return invoke<void>("open_wifi_settings");
  },
  subscribeTransferEvents: (cb) =>
    listen<UiTransferEvent>("fastdrop://transfer-event", (event) => cb(event.payload)),
  subscribePeerUpdates: (cb) =>
    listen<PeerInfo[]>("fastdrop://peers-updated", (event) => cb(event.payload)),
  subscribeFileDrop: async (cb) => {
    try {
      return await getCurrentWebview().onDragDropEvent((event) => {
        if (event.payload.type === "drop") {
          cb(event.payload.paths);
        }
      });
    } catch {
      return () => {};
    }
  },
};

const nonTauriPreviewAdapter: FastDropBackendAdapter = {
  isNativeRuntime: () => false,
  getDeviceInfo: async () => ({
    deviceId: "preview-not-native",
    alias: "Web Preview Mode",
    platform: "webbrowser",
    fingerprint: "not-connected-to-rust-core",
    transferPort: 53317,
    discoveryPort: 53318,
    downloadDir: "",
    primaryIp: null,
    isHotspot: false,
    hotspotType: null,
  }),
  getSettings: async () => ({
    alias: "Web Preview Mode",
    downloadDir: "",
    theme: "dark",
    transferPort: 53317,
    discoveryPort: 53318,
    requiresApproval: true,
    duplicatePolicy: "keep_both",
    browserGatewayEnabled: false,
  }),
  updateSettings: async (s) => s,
  pickFiles: () => unmountedPreviewError(),
  pickFolder: () => unmountedPreviewError(),
  pickDownloadFolder: async () => null,
  addPathsToQueue: () => unmountedPreviewError(),
  removeSelectedFile: async () => {},
  clearSelectedFiles: async () => {},
  getSelectedFiles: async () => [],
  startDiscovery: async () => {},
  refreshDiscovery: async () => {},
  stopDiscovery: async () => {},
  getDiscoveredPeers: async () => [],
  probeManualPeer: () => unmountedPreviewError(),
  acceptOffer: () => unmountedPreviewError(),
  rejectOffer: () => unmountedPreviewError(),
  sendToPeer: () => unmountedPreviewError(),
  pauseTransfer: async () => {},
  resumeTransfer: async () => {},
  cancelTransfer: async () => {},
  dismissTransfer: async () => {},
  getTransferStatus: async () => ({
    transferId: null,
    isSender: true,
    state: "IDLE",
    bytesTransferred: 0,
    totalBytes: 0,
    currentFile: "",
    fileIndex: 0,
    totalFiles: 0,
    speedMbps: 0,
    etaSeconds: 0,
    sasCode: null,
    remotePeerName: null,
    errorMessage: null,
  }),
  listTrustedDevices: async () => [],
  trustDevice: async () => {},
  revokeTrustedDevice: async () => {},
  listTransferHistory: async () => [],
  clearTransferHistory: async () => {},
  deleteHistoryEntry: async () => {},
  openFilePath: async () => {},
  openContainingFolder: async () => {},
  getDiagnostics: async () => ({
    appVersion: "2.0.0",
    protocolVersion: "1.0",
    deviceId: "preview-not-native",
    alias: "Web Preview Mode",
    platform: "webbrowser",
    fingerprint: "unavailable",
    transferServerRunning: false,
    transferPort: 53317,
    transferServerError:
      "Browser preview is running outside Tauri; start desktop client for real networking.",
    discovery: {
      running: false,
      discoveryPort: 53318,
      multicastJoined: false,
      lastError: null,
      activeInterfaces: [],
      packetsSent: 0,
      packetsReceived: 0,
    },
    primaryIp: null,
    downloadDir: "",
    availableStorageBytes: null,
    storageError: null,
    troubleshootingHints: [
      "Launch via Tauri (`npm run tauri dev`) to connect to the unified Rust core.",
    ],
    recentLogs: [],
  }),
  getGatewayStatus: async () => ({
    enabled: false,
    running: false,
    port: 53319,
    token: "",
    url: null,
    lastError: null,
  }),
  getActiveInterfaces: async () => [],
  openDownloadFolder: async () => {},
  openWifiSettings: async () => {},
  subscribeTransferEvents: async () => () => {},
  subscribePeerUpdates: async () => () => {},
  subscribeFileDrop: async () => () => {},
};

export function backend(): FastDropBackendAdapter {
  if (typeof window !== "undefined" && window.__FASTDROP_TEST_ADAPTER__) {
    return window.__FASTDROP_TEST_ADAPTER__;
  }
  return isTauriRuntime() ? nativeTauriAdapter : nonTauriPreviewAdapter;
}
