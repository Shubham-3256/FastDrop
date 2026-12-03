import { create } from "zustand";
import { backend } from "../services/tauriBridge";
import type {
  AppSettingsRecord,
  BrowserGatewayStatus,
  LocalDeviceSummary,
  NetworkDiagnosticsReport,
  PeerInfo,
  SelectedFileDto,
  TransferFileItem,
  TransferFileStatus,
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
  animationsEnabled: boolean;
  notificationsEnabled: boolean;
  deviceInfo: LocalDeviceSummary | null;
  settings: AppSettingsRecord | null;
  selectedFiles: SelectedFileDto[];
  peers: PeerInfo[];
  isRefreshingPeers: boolean;
  transfer: TransferProgressSnapshot;
  transferExpanded: boolean;
  sessionTransfers: TransferProgressSnapshot[];
  lastTargetPeer: PeerInfo | null;
  incomingOffer: IncomingOfferPrompt | null;
  trustedDevices: TrustedDeviceRecord[];
  history: TransferHistoryRecord[];
  diagnostics: NetworkDiagnosticsReport | null;
  gateway: BrowserGatewayStatus | null;
  toasts: ToastNotice[];
  manualIpInput: string;
  isAddingPeer: boolean;

  setActiveTab: (tab: NavTab) => void;
  setTransferExpanded: (expanded: boolean) => void;
  setManualIpInput: (val: string) => void;
  setAnimationsEnabled: (enabled: boolean) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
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
  retryLastTransfer: () => Promise<void>;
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
  deleteHistoryEntry: (transferId: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  openFilePath: (path: string) => Promise<void>;
  openContainingFolder: (path: string) => Promise<void>;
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

function readBoolPref(key: string, fallback: boolean): boolean {
  if (typeof window === "undefined" || !window.localStorage) return fallback;
  const v = window.localStorage.getItem(key);
  if (v === null) return fallback;
  return v === "true";
}

function writeBoolPref(key: string, val: boolean) {
  try {
    window.localStorage.setItem(key, val ? "true" : "false");
  } catch {
    // ignore storage restriction
  }
}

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

function upsertSessionTransfer(
  list: TransferProgressSnapshot[],
  item: TransferProgressSnapshot
): TransferProgressSnapshot[] {
  if (!item.transferId || item.state === "IDLE" || item.state === "DISCOVERING") {
    return list;
  }
  const idx = list.findIndex((t) => t.transferId === item.transferId);
  if (idx >= 0) {
    const next = [...list];
    next[idx] = item;
    return next;
  }
  return [item, ...list].slice(0, 8);
}

function updateFilesOnProgress(
  files: TransferFileItem[] | undefined,
  currentFile: string | null | undefined,
  fileIndex: number | null | undefined,
  batchBytesTransferred: number
): TransferFileItem[] | undefined {
  if (!files || files.length === 0) return files;
  const activeIdx = files.findIndex(
    (f, idx) =>
      (currentFile && (f.relativePath === currentFile || f.filename === currentFile)) ||
      (fileIndex != null && idx === fileIndex)
  );
  if (activeIdx < 0) return files;

  const priorCompletedBytes = files.reduce(
    (sum, f, idx) => (idx < activeIdx ? sum + f.totalBytes : sum),
    0
  );

  return files.map((f, idx) => {
    if (idx < activeIdx) {
      return f.status === "COMPLETED"
        ? f
        : { ...f, status: "COMPLETED", transferredBytes: f.totalBytes };
    }
    if (idx === activeIdx) {
      const fileBytes = Math.max(
        0,
        Math.min(f.totalBytes, batchBytesTransferred - priorCompletedBytes)
      );
      return {
        ...f,
        status: "TRANSFERRING",
        transferredBytes: fileBytes,
      };
    }
    return f;
  });
}

function updateFilesOnCompleted(
  files: TransferFileItem[] | undefined,
  currentFile: string | null | undefined
): TransferFileItem[] | undefined {
  if (!files || files.length === 0 || !currentFile) return files;
  return files.map((f) =>
    f.relativePath === currentFile || f.filename === currentFile
      ? { ...f, status: "COMPLETED", transferredBytes: f.totalBytes }
      : f
  );
}

function updateFilesOnStateChange(
  files: TransferFileItem[] | undefined,
  nextState: string
): TransferFileItem[] | undefined {
  if (!files || files.length === 0) return files;
  if (nextState === "COMPLETED") {
    return files.map((f) => ({
      ...f,
      status: "COMPLETED" as TransferFileStatus,
      transferredBytes: f.totalBytes,
    }));
  }
  if (nextState === "PAUSED") {
    return files.map((f) =>
      f.status === "TRANSFERRING" ? { ...f, status: "PAUSED" as TransferFileStatus } : f
    );
  }
  if (nextState === "FAILED" || nextState === "CANCELLED" || nextState === "INTERRUPTED") {
    const mapped = nextState as TransferFileStatus;
    return files.map((f) =>
      f.status === "TRANSFERRING" || f.status === "PAUSED" ? { ...f, status: mapped } : f
    );
  }
  return files;
}

export const useFastDropStore = create<FastDropStore>((set, get) => ({
  activeTab: "send",
  initialized: false,
  isNative: true,
  resolvedTheme: "dark",
  animationsEnabled: readBoolPref("fastdrop.animations", true),
  notificationsEnabled: readBoolPref("fastdrop.notifications", true),
  deviceInfo: null,
  settings: null,
  selectedFiles: [],
  peers: [],
  isRefreshingPeers: false,
  transfer: DEFAULT_TRANSFER,
  transferExpanded: false,
  sessionTransfers: [],
  lastTargetPeer: null,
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

  setTransferExpanded: (expanded) => set({ transferExpanded: expanded }),
  setManualIpInput: (val) => set({ manualIpInput: val }),

  setAnimationsEnabled: (enabled) => {
    writeBoolPref("fastdrop.animations", enabled);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("reduce-motion", !enabled);
    }
    set({ animationsEnabled: enabled });
  },

  setNotificationsEnabled: (enabled) => {
    writeBoolPref("fastdrop.notifications", enabled);
    set({ notificationsEnabled: enabled });
  },

  pushToast: (kind, message) => {
    if (!get().notificationsEnabled && kind !== "error") return;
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
    window.FastDropAndroid?.setThemeBars?.(resolved === "dark");
    set({ resolvedTheme: resolved });
  },

  initialize: async () => {
    const api = backend();
    const isNative = api.isNativeRuntime();
    set({ isNative });

    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("reduce-motion", !get().animationsEnabled);
    }

    try {
      const [
        deviceInfo,
        settings,
        selectedFiles,
        peers,
        transfer,
        trustedDevices,
        history,
        diagnostics,
        gateway,
      ] = await Promise.all([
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
        const nextTransfer: TransferProgressSnapshot = {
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
        };
        set((s) => ({
          incomingOffer: {
            transferId: ev.transferId,
            senderDeviceId: ev.senderDeviceId,
            senderAlias: ev.peerName ?? "Nearby Device",
            senderFingerprint: ev.senderFingerprint,
            firstFile: ev.currentFile ?? "Incoming transfer",
            totalFiles: ev.totalFiles ?? 1,
            totalBytes: ev.totalBytes ?? 0,
          },
          transfer: nextTransfer,
          sessionTransfers: upsertSessionTransfer(s.sessionTransfers, nextTransfer),
        }));
      } else if (ev.kind === "progress") {
        set((s) => {
          const sameTerminal =
            s.transfer.transferId === ev.transferId && isTerminalState(s.transfer.state);
          if (sameTerminal) return s;

          const nextBytesTransferred = ev.bytesTransferred ?? s.transfer.bytesTransferred;
          const nextTransfer: TransferProgressSnapshot = {
            ...s.transfer,
            transferId: ev.transferId,
            isSender: ev.isSender,
            state: "TRANSFERRING",
            currentFile: ev.currentFile ?? s.transfer.currentFile,
            fileIndex: ev.fileIndex ?? s.transfer.fileIndex,
            totalFiles: ev.totalFiles ?? s.transfer.totalFiles,
            bytesTransferred: nextBytesTransferred,
            totalBytes: ev.totalBytes ?? s.transfer.totalBytes,
            speedMbps: ev.speedMbps ?? s.transfer.speedMbps,
            etaSeconds: ev.etaSeconds ?? s.transfer.etaSeconds,
            files: updateFilesOnProgress(
              s.transfer.files,
              ev.currentFile,
              ev.fileIndex,
              nextBytesTransferred
            ),
          };
          return {
            transfer: nextTransfer,
            sessionTransfers: upsertSessionTransfer(s.sessionTransfers, nextTransfer),
          };
        });
      } else if (ev.kind === "state_changed") {
        const nextState = ev.state ?? get().transfer.state;
        set((s) => {
          const nextTransfer: TransferProgressSnapshot = {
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
            errorMessage:
              ev.error ?? (nextState === "TRANSFERRING" ? null : s.transfer.errorMessage),
            files: updateFilesOnStateChange(s.transfer.files, nextState),
          };
          return {
            incomingOffer:
              nextState === "AWAITING_ACCEPTANCE" ? s.incomingOffer : null,
            transfer: nextTransfer,
            sessionTransfers: upsertSessionTransfer(s.sessionTransfers, nextTransfer),
          };
        });

        if (nextState === "TRANSFERRING") {
          window.FastDropAndroid?.startForegroundSync(
            ev.peerName ? `Transferring with ${ev.peerName}` : "Transfer in progress"
          );
        }
        if (nextState === "COMPLETED") {
          get().pushToast(
            "success",
            ev.isSender ? "All done. Files verified." : "All done. Saved to Downloads."
          );
        } else if (nextState === "FAILED" && ev.error) {
          get().pushToast("error", ev.error);
        } else if (nextState === "REJECTED") {
          get().pushToast("info", "Transfer was declined.");
        }
        if (isTerminalState(nextState)) {
          window.FastDropAndroid?.stopForegroundSync();
          void get().refreshHistory();
        }
      } else if (ev.kind === "file_completed") {
        set((s) => ({
          transfer: {
            ...s.transfer,
            files: updateFilesOnCompleted(s.transfer.files, ev.currentFile),
          },
        }));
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
      get().pushToast("error", "Enter an IP address or pairing code.");
      return null;
    }
    set({ isAddingPeer: true });
    try {
      const peer = await backend().probeManualPeer(clean);
      const peers = await backend().getDiscoveredPeers();
      set({ peers, manualIpInput: "" });
      get().pushToast("success", `Connected to ${peer.alias}`);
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
      get().pushToast("error", "Pick files or a folder before sending.");
      return;
    }
    const targetAddr = `${peer.primaryIp}:${peer.port}`;
    set({
      lastTargetPeer: peer,
      transferExpanded: false,
      transfer: {
        ...DEFAULT_TRANSFER,
        isSender: true,
        state: "CONNECTING",
        remotePeerName: peer.alias,
        totalFiles: get().selectedFiles.length,
        totalBytes: get().selectedFiles.reduce((acc, f) => acc + f.sizeBytes, 0),
        currentFile: get().selectedFiles[0]?.relativeName ?? "",
        files: get().selectedFiles.map((f, idx) => ({
          fileId: `${f.relativeName}-${idx}`,
          filename: f.relativeName.split(/[\\/]/).pop() || f.relativeName,
          relativePath: f.relativeName,
          totalBytes: f.sizeBytes,
          transferredBytes: 0,
          status: "WAITING" as const,
        })),
      },
    });
    try {
      await backend().sendToPeer(targetAddr, peer.fingerprint || null, peer.alias);
    } catch (err) {
      get().pushToast("error", String(err));
    }
  },

  retryLastTransfer: async () => {
    const peer = get().lastTargetPeer;
    if (!peer || get().selectedFiles.length === 0) {
      get().pushToast("error", "Select files and a target device to retry.");
      return;
    }
    await get().sendToPeer(peer);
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
    set({ transfer: DEFAULT_TRANSFER, transferExpanded: false });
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
      get().pushToast("success", "Preferences saved.");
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
      // ignore in preview
    }
  },

  deleteHistoryEntry: async (transferId) => {
    try {
      await backend().deleteHistoryEntry(transferId);
      set((s) => ({
        history: s.history.filter((h) => h.transferId !== transferId),
      }));
    } catch (err) {
      get().pushToast("error", String(err));
    }
  },

  clearHistory: async () => {
    await backend().clearTransferHistory();
    set({ history: [] });
    get().pushToast("info", "Transfer history cleared.");
  },

  openFilePath: async (path) => {
    try {
      await backend().openFilePath(path);
    } catch (err) {
      get().pushToast("error", String(err));
    }
  },

  openContainingFolder: async (path) => {
    try {
      await backend().openContainingFolder(path);
    } catch (err) {
      get().pushToast("error", String(err));
    }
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
