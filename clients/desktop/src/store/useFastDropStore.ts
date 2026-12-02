import { create } from "zustand";
import { backend } from "../services/tauriBridge";
import type {
  AppSettingsRecord,
  BrowserGatewayStatus,
  LocalDeviceSummary,
  NetworkDiagnosticsReport,
  PeerInfo,
  SelectedFileDto,
  TransferHistoryRecord,
  TransferProgressSnapshot,
  TrustedDeviceRecord,
  UiTransferEvent,
} from "../types/fastdrop";

export type NavTab = "send" | "receive" | "history" | "settings";

export interface IncomingOfferPrompt {
  transferId: string;
  senderDeviceId: string | null;
  senderAlias: string;
  senderFingerprint: string | null;
  firstFile: string;
  totalFiles: number;
  totalBytes: number;
}

export interface ToastNotice {
  id: number;
  kind: "info" | "success" | "error";
  message: string;
}

interface FastDropStore {
  activeTab: NavTab;
  initialized: boolean;
  isNative: boolean;
  resolvedTheme: "dark" | "light";
  deviceInfo: LocalDeviceSummary | null;
  settings: AppSettingsRecord | null;
  selectedFiles: SelectedFileDto[];
  peers: PeerInfo[];
  isRefreshingPeers: boolean;
  transfer: TransferProgressSnapshot;
  incomingOffer: IncomingOfferPrompt | null;
  trustedDevices: TrustedDeviceRecord[];
  history: TransferHistoryRecord[];
  diagnostics: NetworkDiagnosticsReport | null;
  gateway: BrowserGatewayStatus | null;
  toasts: ToastNotice[];
  manualIpInput: string;
  isAddingPeer: boolean;

  setActiveTab: (tab: NavTab) => void;
  setManualIpInput: (val: string) => void;
  pushToast: (kind: ToastNotice["kind"], message: string) => void;
  dismissToast: (id: number) => void;
  applyTheme: (themeSetting: string) => void;

  initialize: () => Promise<() => void>;
  refreshPeers: () => Promise<void>;
  probeManualPeer: (ipOrAddr: string) => Promise<PeerInfo | null>;
  pickFiles: () => Promise<void>;
  pickFolder: () => Promise<void>;
  addPathsToQueue: (paths: string[]) => Promise<void>;
  removeSelectedFile: (index: number) => Promise<void>;
  clearSelectedFiles: () => Promise<void>;
  sendToPeer: (peer: PeerInfo) => Promise<void>;
  acceptIncomingOffer: (trustSender: boolean) => Promise<void>;
  rejectIncomingOffer: () => Promise<void>;
  pauseTransfer: () => Promise<void>;
  resumeTransfer: () => Promise<void>;
  cancelTransfer: () => Promise<void>;
  dismissTransfer: () => Promise<void>;
  updateSettings: (next: AppSettingsRecord) => Promise<void>;
  pickDownloadFolder: () => Promise<string | null>;
  revokeTrustedDevice: (deviceId: string) => Promise<void>;
  refreshHistory: () => Promise<void>;
  clearHistory: () => Promise<void>;
  refreshDiagnostics: () => Promise<void>;
  refreshGateway: () => Promise<void>;
  openDownloadFolder: () => Promise<void>;
  openWifiSettings: () => Promise<void>;
}

const DEFAULT_TRANSFER: TransferProgressSnapshot = {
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
};

let toastSeq = 1;

function resolveThemeName(setting: string): "dark" | "light" {
  if (setting === "light") return "light";
  if (setting === "dark") return "dark";
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return "dark";
}

function isTerminalState(state: string | null): boolean {
  return (
    state === "COMPLETED" ||
    state === "FAILED" ||
    state === "CANCELLED" ||
    state === "REJECTED"
  );
}

export const useFastDropStore = create<FastDropStore>((set, get) => ({
  activeTab: "send",
  initialized: false,
  isNative: true,
  resolvedTheme: "dark",
  deviceInfo: null,
  settings: null,
  selectedFiles: [],
  peers: [],
  isRefreshingPeers: false,
  transfer: DEFAULT_TRANSFER,
  incomingOffer: null,
  trustedDevices: [],
  history: [],
  diagnostics: null,
  gateway: null,
  toasts: [],
  manualIpInput: "",
  isAddingPeer: false,

  setActiveTab: (tab) => {
    set({ activeTab: tab });
    if (tab === "history") {
      void get().refreshHistory();
    } else if (tab === "settings") {
      void get().refreshDiagnostics();
    } else if (tab === "receive") {
      void get().refreshGateway();
    }
  },

  setManualIpInput: (val) => set({ manualIpInput: val }),

  pushToast: (kind, message) => {
    const id = toastSeq++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, message }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4500);
  },

  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  applyTheme: (themeSetting) => {
    const resolved = resolveThemeName(themeSetting);
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-theme", resolved);
    }
    set({ resolvedTheme: resolved });
  },

  initialize: async () => {
    const api = backend();
    const isNative = api.isNativeRuntime();
    set({ isNative });

    try {
      const [deviceInfo, settings, selectedFiles, peers, transfer, trustedDevices, history, diagnostics, gateway] =
        await Promise.all([
          api.getDeviceInfo(),
          api.getSettings(),
          api.getSelectedFiles(),
          api.getDiscoveredPeers(),
          api.getTransferStatus(),
          api.listTrustedDevices(),
          api.listTransferHistory(),
          api.getDiagnostics(),
          api.getGatewayStatus(),
        ]);

      get().applyTheme(settings.theme);

      set({
        initialized: true,
        deviceInfo,
        settings,
        selectedFiles,
        peers,
        transfer,
        trustedDevices,
        history,
        diagnostics,
        gateway,
      });
    } catch (err) {
      set({ initialized: true });
      get().pushToast("error", err instanceof Error ? err.message : String(err));
    }

    const unlistenTransfer = await api.subscribeTransferEvents((ev: UiTransferEvent) => {
      if (ev.kind === "incoming_offer") {
        set({
          incomingOffer: {
            transferId: ev.transferId,
            senderDeviceId: ev.senderDeviceId,
            senderAlias: ev.peerName ?? "Unknown Device",
            senderFingerprint: ev.senderFingerprint,
            firstFile: ev.currentFile ?? "Incoming transfer",
            totalFiles: ev.totalFiles ?? 1,
            totalBytes: ev.totalBytes ?? 0,
          },
          transfer: {
            ...get().transfer,
            transferId: ev.transferId,
            isSender: false,
            state: "AWAITING_ACCEPTANCE",
            remotePeerName: ev.peerName,
            totalFiles: ev.totalFiles ?? 1,
            totalBytes: ev.totalBytes ?? 0,
            bytesTransferred: 0,
            currentFile: ev.currentFile ?? "",
            errorMessage: null,
          },
        });
      } else if (ev.kind === "progress") {
        set((s) => ({
          transfer: {
            ...s.transfer,
            transferId: ev.transferId,
            isSender: ev.isSender,
            state: "TRANSFERRING",
            currentFile: ev.currentFile ?? s.transfer.currentFile,
            fileIndex: ev.fileIndex ?? s.transfer.fileIndex,
            totalFiles: ev.totalFiles ?? s.transfer.totalFiles,
            bytesTransferred: ev.bytesTransferred ?? s.transfer.bytesTransferred,
            totalBytes: ev.totalBytes ?? s.transfer.totalBytes,
            speedMbps: ev.speedMbps ?? s.transfer.speedMbps,
            etaSeconds: ev.etaSeconds ?? s.transfer.etaSeconds,
          },
        }));
      } else if (ev.kind === "state_changed") {
        const nextState = ev.state ?? get().transfer.state;
        set((s) => ({
          incomingOffer:
            nextState === "AWAITING_ACCEPTANCE" ? s.incomingOffer : null,
          transfer: {
            ...s.transfer,
            transferId: ev.transferId,
            isSender: ev.isSender,
            state: nextState,
            remotePeerName: ev.peerName ?? s.transfer.remotePeerName,
            sasCode: ev.sasCode ?? s.transfer.sasCode,
            bytesTransferred:
              nextState === "COMPLETED" && s.transfer.totalBytes > 0
                ? s.transfer.totalBytes
                : s.transfer.bytesTransferred,
            etaSeconds: nextState === "COMPLETED" ? 0 : s.transfer.etaSeconds,
            errorMessage: ev.error ?? (nextState === "TRANSFERRING" ? null : s.transfer.errorMessage),
          },
        }));
        if (nextState === "TRANSFERRING") {
          window.FastDropAndroid?.startForegroundSync(
            ev.peerName ? `Transferring with ${ev.peerName}` : "Transfer in progress"
          );
        }
        if (nextState === "COMPLETED") {
          get().pushToast(
            "success",
            ev.isSender
              ? "Transfer delivered and SHA-256 verified."
              : "File received, verified, and saved to Downloads."
          );
        } else if (nextState === "FAILED" && ev.error) {
          get().pushToast("error", ev.error);
        }
        if (isTerminalState(nextState)) {
          window.FastDropAndroid?.stopForegroundSync();
          void get().refreshHistory();
        }
      } else if (ev.kind === "file_completed") {
        if (!ev.isSender && ev.savedPath && ev.currentFile) {
          window.FastDropAndroid?.saveToDownloads(ev.savedPath, ev.currentFile);
        }
      }
    });

    const unlistenPeers = await api.subscribePeerUpdates((peers) => {
      set({ peers });
    });

    const unlistenDrop = await api.subscribeFileDrop((paths) => {
      if (paths.length > 0) {
        void get().addPathsToQueue(paths);
      }
    });

    const peerPollTimer = window.setInterval(() => {
      void api.getDiscoveredPeers().then((peers) => set({ peers })).catch(() => {});
    }, 3500);

    return () => {
      window.clearInterval(peerPollTimer);
      unlistenTransfer();
      unlistenPeers();
      unlistenDrop();
    };
  },

  refreshPeers: async () => {
    set({ isRefreshingPeers: true });
    try {
      await backend().refreshDiscovery();
      const peers = await backend().getDiscoveredPeers();
      set({ peers });
    } catch (err) {
      get().pushToast("error", err instanceof Error ? err.message : String(err));
    } finally {
      setTimeout(() => set({ isRefreshingPeers: false }), 350);
    }
  },

  probeManualPeer: async (ipOrAddr) => {
    const clean = ipOrAddr.trim();
    if (!clean) {
      get().pushToast("error", "Enter an IP address or IP:port endpoint.");
      return null;
    }
    set({ isAddingPeer: true });
    try {
      const peer = await backend().probeManualPeer(clean);
      const peers = await backend().getDiscoveredPeers();
      set({ peers, manualIpInput: "" });
      get().pushToast("success", `Connected to ${peer.alias} (${peer.primaryIp})`);
      return peer;
    } catch (err) {
      get().pushToast("error", String(err));
      return null;
    } finally {
      set({ isAddingPeer: false });
    }
  },

  pickFiles: async () => {
    try {
      await backend().pickFiles();
      const selectedFiles = await backend().getSelectedFiles();
      set({ selectedFiles });
    } catch (err) {
      get().pushToast("error", err instanceof Error ? err.message : String(err));
    }
  },

  pickFolder: async () => {
    try {
      await backend().pickFolder();
      const selectedFiles = await backend().getSelectedFiles();
      set({ selectedFiles });
    } catch (err) {
      get().pushToast("error", err instanceof Error ? err.message : String(err));
    }
  },

  addPathsToQueue: async (paths) => {
    try {
      await backend().addPathsToQueue(paths);
      const selectedFiles = await backend().getSelectedFiles();
      set({ selectedFiles });
    } catch (err) {
      get().pushToast("error", err instanceof Error ? err.message : String(err));
    }
  },

  removeSelectedFile: async (index) => {
    await backend().removeSelectedFile(index);
    const selectedFiles = await backend().getSelectedFiles();
    set({ selectedFiles });
  },

  clearSelectedFiles: async () => {
    await backend().clearSelectedFiles();
    set({ selectedFiles: [] });
  },

  sendToPeer: async (peer) => {
    if (get().selectedFiles.length === 0) {
      get().pushToast("error", "Select at least one file or folder before sending.");
      return;
    }
    const targetAddr = `${peer.primaryIp}:${peer.port}`;
    try {
      set({
        transfer: {
          ...DEFAULT_TRANSFER,
          isSender: true,
          state: "CONNECTING",
          remotePeerName: peer.alias,
          totalFiles: get().selectedFiles.length,
          totalBytes: get().selectedFiles.reduce((acc, f) => acc + f.sizeBytes, 0),
        },
      });
      await backend().sendToPeer(targetAddr, peer.fingerprint || null, peer.alias);
    } catch (err) {
      get().pushToast("error", String(err));
    }
  },

  acceptIncomingOffer: async (trustSender) => {
    const offer = get().incomingOffer;
    if (!offer) return;
    try {
      if (trustSender && offer.senderDeviceId && offer.senderFingerprint) {
        await backend().trustDevice(
          offer.senderDeviceId,
          offer.senderAlias,
          "unknown",
          offer.senderFingerprint
        );
        const trustedDevices = await backend().listTrustedDevices();
        set({ trustedDevices });
      }
      await backend().acceptOffer(offer.transferId);
      set({ incomingOffer: null });
    } catch (err) {
      get().pushToast("error", String(err));
    }
  },

  rejectIncomingOffer: async () => {
    const offer = get().incomingOffer;
    if (!offer) return;
    try {
      await backend().rejectOffer(offer.transferId);
      set({ incomingOffer: null });
    } catch (err) {
      get().pushToast("error", String(err));
    }
  },

  pauseTransfer: async () => {
    await backend().pauseTransfer();
    set((s) => ({ transfer: { ...s.transfer, state: "PAUSED" } }));
  },

  resumeTransfer: async () => {
    await backend().resumeTransfer();
    set((s) => ({ transfer: { ...s.transfer, state: "TRANSFERRING" } }));
  },

  cancelTransfer: async () => {
    const tid = get().transfer.transferId;
    await backend().cancelTransfer(tid);
    set((s) => ({ transfer: { ...s.transfer, state: "CANCELLED" } }));
  },

  dismissTransfer: async () => {
    await backend().dismissTransfer();
    set({ transfer: DEFAULT_TRANSFER });
  },

  updateSettings: async (next) => {
    try {
      const saved = await backend().updateSettings(next);
      get().applyTheme(saved.theme);
      const [deviceInfo, gateway, diagnostics] = await Promise.all([
        backend().getDeviceInfo(),
        backend().getGatewayStatus(),
        backend().getDiagnostics(),
      ]);
      set({ settings: saved, deviceInfo, gateway, diagnostics });
      get().pushToast("success", "Settings saved.");
    } catch (err) {
      get().pushToast("error", String(err));
    }
  },

  pickDownloadFolder: async () => {
    return backend().pickDownloadFolder();
  },

  revokeTrustedDevice: async (deviceId) => {
    await backend().revokeTrustedDevice(deviceId);
    const trustedDevices = await backend().listTrustedDevices();
    set({ trustedDevices });
    get().pushToast("info", "Trusted device removed.");
  },

  refreshHistory: async () => {
    try {
      const history = await backend().listTransferHistory();
      set({ history });
    } catch {
      // ignore read failure in preview
    }
  },

  clearHistory: async () => {
    await backend().clearTransferHistory();
    set({ history: [] });
    get().pushToast("info", "Transfer history cleared.");
  },

  refreshDiagnostics: async () => {
    try {
      const [diagnostics, trustedDevices, deviceInfo] = await Promise.all([
        backend().getDiagnostics(),
        backend().listTrustedDevices(),
        backend().getDeviceInfo(),
      ]);
      set({ diagnostics, trustedDevices, deviceInfo });
    } catch {
      // ignore in preview
    }
  },

  refreshGateway: async () => {
    try {
      const [gateway, deviceInfo] = await Promise.all([
        backend().getGatewayStatus(),
        backend().getDeviceInfo(),
      ]);
      set({ gateway, deviceInfo });
    } catch {
      // ignore in preview
    }
  },

  openDownloadFolder: async () => {
    await backend().openDownloadFolder();
  },

  openWifiSettings: async () => {
    await backend().openWifiSettings();
  },
}));
