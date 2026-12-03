import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import type { FastDropBackendAdapter } from "../services/tauriBridge";
import { useFastDropStore } from "../store/useFastDropStore";
import type { AppSettingsRecord, PeerInfo, UiTransferEvent } from "../types/fastdrop";
import {
  buildPairingQrPayload,
  formatBytes,
  humanSaveLocation,
  parsePairingQrPayload,
} from "../utils/format";

function createTestAdapter(): {
  adapter: FastDropBackendAdapter;
  emitTransfer: (ev: UiTransferEvent) => void;
  sendToPeerSpy: ReturnType<typeof vi.fn>;
  acceptOfferSpy: ReturnType<typeof vi.fn>;
  deleteHistorySpy: ReturnType<typeof vi.fn>;
} {
  let transferListener: ((ev: UiTransferEvent) => void) | null = null;
  let peers: PeerInfo[] = [];
  let selectedFiles = [
    {
      relativeName: "report.pdf",
      absolutePath: "C:/docs/report.pdf",
      sizeBytes: 2048,
    },
  ];
  let currentSettings: AppSettingsRecord = {
    alias: "Alice Workstation",
    downloadDir: "/data/user/0/com.fastdrop.app/files/Received",
    theme: "dark",
    transferPort: 53317,
    discoveryPort: 53318,
    requiresApproval: true,
    duplicatePolicy: "keep_both",
    browserGatewayEnabled: false,
  };

  const sendToPeerSpy = vi.fn(async () => "tx-1");
  const acceptOfferSpy = vi.fn(async () => {});
  const deleteHistorySpy = vi.fn(async () => {});

  const adapter: FastDropBackendAdapter = {
    isNativeRuntime: () => true,
    getDeviceInfo: async () => ({
      deviceId: "dev-alice",
      alias: currentSettings.alias,
      platform: "android",
      fingerprint: "sha256:abcdef1234567890abcdef1234567890",
      transferPort: 53317,
      discoveryPort: 53318,
      downloadDir: currentSettings.downloadDir,
      primaryIp: "192.168.1.25",
      isHotspot: false,
      hotspotType: null,
    }),
    getSettings: async () => currentSettings,
    updateSettings: async (next) => {
      currentSettings = next;
      return next;
    },
    pickFiles: async () => selectedFiles,
    pickFolder: async () => selectedFiles,
    pickDownloadFolder: async () => null,
    addPathsToQueue: async () => selectedFiles,
    removeSelectedFile: async (idx) => {
      selectedFiles = selectedFiles.filter((_, i) => i !== idx);
    },
    clearSelectedFiles: async () => {
      selectedFiles = [];
    },
    getSelectedFiles: async () => selectedFiles,
    startDiscovery: async () => {},
    refreshDiscovery: async () => {},
    stopDiscovery: async () => {},
    getDiscoveredPeers: async () => peers,
    probeManualPeer: async (ipOrAddr) => {
      const [ip, portStr] = ipOrAddr.split(":");
      const peer: PeerInfo = {
        deviceId: "dev-bob",
        alias: "Bob Pixel",
        platform: "android",
        port: portStr ? Number(portStr) : 53317,
        fingerprint: "sha256:112233445566",
        primaryIp: ip,
        addresses: [`${ip}:${portStr ?? "53317"}`],
        capabilities: { tls: true, resume: true, folders: true },
        lastSeenEpochMs: Date.now(),
      };
      peers = [peer];
      return peer;
    },
    acceptOffer: acceptOfferSpy,
    rejectOffer: async () => {},
    sendToPeer: sendToPeerSpy,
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
    listTransferHistory: async () => [
      {
        transferId: "tx-hist-1",
        direction: "received",
        peerId: "dev-bob",
        peerName: "Bob Pixel",
        status: "COMPLETED",
        totalBytes: 4096,
        transferredBytes: 4096,
        fileCount: 2,
        summaryName: "vacation_photos.zip",
        startedAtEpochMs: Date.now(),
        finishedAtEpochMs: Date.now(),
        errorMessage: null,
        savedPath: "C:/Downloads/vacation_photos.zip",
      },
    ],
    clearTransferHistory: async () => {},
    deleteHistoryEntry: deleteHistorySpy,
    openFilePath: async () => {},
    openContainingFolder: async () => {},
    getDiagnostics: async () => ({
      appVersion: "2.0.0",
      protocolVersion: "1.0",
      deviceId: "dev-alice",
      alias: currentSettings.alias,
      platform: "android",
      fingerprint: "sha256:abcdef1234567890",
      transferServerRunning: true,
      transferPort: 53317,
      transferServerError: null,
      discovery: {
        running: true,
        discoveryPort: 53318,
        multicastJoined: true,
        lastError: null,
        activeInterfaces: [
          {
            name: "wlan0",
            ip: "192.168.1.25",
            netmask: "255.255.255.0",
            broadcast: "192.168.1.255",
            isVirtual: false,
            isHotspot: false,
            hotspotType: null,
            priority: 100,
          },
        ],
        packetsSent: 5,
        packetsReceived: 3,
      },
      primaryIp: "192.168.1.25",
      downloadDir: currentSettings.downloadDir,
      availableStorageBytes: 50_000_000_000,
      storageError: null,
      troubleshootingHints: [],
      recentLogs: [],
    }),
    getGatewayStatus: async () => ({
      enabled: currentSettings.browserGatewayEnabled,
      running: currentSettings.browserGatewayEnabled,
      port: 53319,
      token: "abc123def456",
      url: currentSettings.browserGatewayEnabled
        ? "http://192.168.1.25:53319/?token=abc123def456"
        : null,
      lastError: null,
    }),
    getActiveInterfaces: async () => [],
    openDownloadFolder: async () => {},
    openWifiSettings: async () => {},
    subscribeTransferEvents: async (cb) => {
      transferListener = cb;
      return () => {
        transferListener = null;
      };
    },
    subscribePeerUpdates: async () => () => {},
    subscribeFileDrop: async () => () => {},
  };

  return {
    adapter,
    emitTransfer: (ev) => transferListener?.(ev),
    sendToPeerSpy,
    acceptOfferSpy,
    deleteHistorySpy,
  };
}

describe("fastdrop Redesigned UI & Flows", () => {
  beforeEach(() => {
    useFastDropStore.setState({
      activeTab: "send",
      initialized: false,
      peers: [],
      selectedFiles: [],
      incomingOffer: null,
      transferExpanded: false,
      toasts: [],
    });
  });

  it("formats bytes, human save paths, and QR pairing URIs accurately", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(humanSaveLocation("/data/user/0/com.fastdrop.app/files/Received", "android")).toBe(
      "Downloads / FastDrop"
    );

    const uri = buildPairingQrPayload("192.168.1.44", 53317, "sha256:abcd", "Phone");
    expect(parsePairingQrPayload(uri)).toEqual({
      ip: "192.168.1.44",
      port: 53317,
      fingerprint: "sha256:abcd",
      alias: "Phone",
    });
  });

  it("handles empty state, manual connection, sending, incoming approval, completion, history details, and settings", async () => {
    const harness = createTestAdapter();
    window.__FASTDROP_TEST_ADAPTER__ = harness.adapter;

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("report.pdf")).toBeInTheDocument();
    });
    expect(screen.getByText(/Looking for nearby devices/i)).toBeInTheDocument();

    // Open contextual Connect modal and probe IP
    fireEvent.click(screen.getByRole("button", { name: "Connect via IP or QR" }));
    const manualInput = await screen.findByLabelText("Device IP address or pairing URI");
    fireEvent.change(manualInput, { target: { value: "192.168.1.77:53317" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));

    await waitFor(() => {
      expect(screen.getByText("Bob Pixel")).toBeInTheDocument();
    });
    // Ensure raw IPs/fingerprints are NOT cluttered on device cards
    expect(screen.queryByText("192.168.1.77:53317")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Send to Bob Pixel" }));
    await waitFor(() => {
      expect(harness.sendToPeerSpy).toHaveBeenCalledWith(
        "192.168.1.77:53317",
        "sha256:112233445566",
        "Bob Pixel"
      );
    });

    // Simulate incoming offer -> Accept -> Completion -> Done
    act(() => {
      harness.emitTransfer({
        kind: "incoming_offer",
        transferId: "rx-offer-99",
        isSender: false,
        state: "AWAITING_ACCEPTANCE",
        peerName: "Bob Pixel",
        sasCode: null,
        error: null,
        currentFile: "notes.txt",
        fileIndex: 0,
        totalFiles: 1,
        bytesTransferred: 0,
        totalBytes: 512,
        speedMbps: 0,
        etaSeconds: 0,
        senderDeviceId: "dev-bob",
        senderFingerprint: "sha256:112233445566",
      });
    });

    expect(screen.getByText("Incoming transfer")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    await waitFor(() => {
      expect(harness.acceptOfferSpy).toHaveBeenCalledWith("rx-offer-99");
    });

    act(() => {
      harness.emitTransfer({
        kind: "state_changed",
        transferId: "rx-offer-99",
        isSender: false,
        state: "COMPLETED",
        peerName: "Bob Pixel",
        sasCode: null,
        error: null,
        currentFile: null,
        fileIndex: null,
        totalFiles: null,
        bytesTransferred: null,
        totalBytes: null,
        speedMbps: null,
        etaSeconds: null,
        senderDeviceId: null,
        senderFingerprint: null,
      });
    });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    // Receive view shows human-readable location
    fireEvent.click(screen.getAllByRole("button", { name: "Receive" })[0]);
    await waitFor(() => {
      expect(screen.getByText("Downloads / FastDrop")).toBeInTheDocument();
    });

    // History view opens detail sheet & removes entry
    fireEvent.click(screen.getAllByRole("button", { name: "History" })[0]);
    await waitFor(() => {
      expect(screen.getByText("vacation_photos.zip")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("vacation_photos.zip"));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    await waitFor(() => {
      expect(harness.deleteHistorySpy).toHaveBeenCalledWith("tx-hist-1");
    });

    // Settings & Advanced drawer
    fireEvent.click(screen.getAllByRole("button", { name: "Settings" })[0]);
    await waitFor(() => {
      expect(screen.getByText("Personalization")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Advanced/i }));
    await waitFor(() => {
      expect(screen.getByText("wlan0")).toBeInTheDocument();
    });

    delete window.__FASTDROP_TEST_ADAPTER__;
  });

  it("renders individual file queue items with per-file sizes and statuses instead of batch totals", async () => {
    const { useFastDropStore } = await import("../store/useFastDropStore");
    const { ActiveTransferBanner } = await import("../components/ActiveTransferBanner");

    useFastDropStore.setState({
      transferExpanded: true,
      transfer: {
        transferId: "tx-batch-1",
        isSender: true,
        state: "TRANSFERRING",
        bytesTransferred: 150 * 1024 * 1024,
        totalBytes: 350 * 1024 * 1024,
        currentFile: "clip2.mov",
        fileIndex: 1,
        totalFiles: 3,
        speedMbps: 42.5,
        etaSeconds: 5,
        sasCode: null,
        remotePeerName: "Android Device",
        errorMessage: null,
        files: [
          {
            fileId: "clip1.mov-0",
            filename: "clip1.mov",
            relativePath: "clip1.mov",
            totalBytes: 50 * 1024 * 1024,
            transferredBytes: 50 * 1024 * 1024,
            status: "COMPLETED",
          },
          {
            fileId: "clip2.mov-1",
            filename: "clip2.mov",
            relativePath: "clip2.mov",
            totalBytes: 200 * 1024 * 1024,
            transferredBytes: 100 * 1024 * 1024,
            status: "TRANSFERRING",
          },
          {
            fileId: "clip3.mov-2",
            filename: "clip3.mov",
            relativePath: "clip3.mov",
            totalBytes: 100 * 1024 * 1024,
            transferredBytes: 0,
            status: "WAITING",
          },
        ],
      },
    });

    render(<ActiveTransferBanner />);

    expect(screen.getByText("Transfer queue (3)")).toBeInTheDocument();
    expect(screen.getByText("1/3 done")).toBeInTheDocument();
    expect(screen.getByText("clip1.mov")).toBeInTheDocument();
    expect(screen.getAllByText("clip2.mov").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("clip3.mov")).toBeInTheDocument();
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.getByText("Sending")).toBeInTheDocument();
    expect(screen.getByText("Waiting")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
  });

  it("enhances drop zone drag feedback and selected file list with folder paths", async () => {
    const { useFastDropStore } = await import("../store/useFastDropStore");
    const { SendView } = await import("../views/SendView");

    useFastDropStore.setState({
      selectedFiles: [
        {
          absolutePath: "D:\\media\\vacation\\clip.mov",
          relativeName: "vacation/clip.mov",
          sizeBytes: 120 * 1024 * 1024,
        },
        {
          absolutePath: "D:\\docs\\readme.pdf",
          relativeName: "readme.pdf",
          sizeBytes: 2 * 1024 * 1024,
        },
      ],
    });

    render(<SendView />);

    expect(screen.getByText("Pick or drop your files")).toBeInTheDocument();
    expect(screen.getByText("clip.mov")).toBeInTheDocument();
    expect(screen.getByText("vacation")).toBeInTheDocument();
    expect(screen.getByText("readme.pdf")).toBeInTheDocument();

    const dropText = screen.getByText("Pick or drop your files");
    fireEvent.dragEnter(dropText);
    expect(screen.getByText("Drop to add files.")).toBeInTheDocument();
    fireEvent.dragLeave(screen.getByText("Drop to add files."));
    expect(screen.getByText("Pick or drop your files")).toBeInTheDocument();
  });

  it("renders ReceiveView pulse waves when discoverable and IncomingOfferModal details", async () => {
    const { useFastDropStore } = await import("../store/useFastDropStore");
    const { ReceiveView } = await import("../views/ReceiveView");
    const { IncomingOfferModal } = await import("../components/IncomingOfferModal");

    useFastDropStore.setState({
      animationsEnabled: true,
      deviceInfo: {
        deviceId: "dev-1",
        alias: "Windows Laptop",
        platform: "windows",
        primaryIp: "192.168.1.10",
        discoveryPort: 45871,
        transferPort: 7443,
        fingerprint: "fp-123",
        downloadDir: "C:\\Users\\test\\Downloads\\FastDrop",
        isHotspot: false,
        hotspotType: null,
      },
      diagnostics: null,
      incomingOffer: {
        transferId: "tx-in-1",
        senderDeviceId: "android-1",
        senderAlias: "Android Device",
        senderFingerprint: "fp-android",
        firstFile: "clip1.mov",
        totalFiles: 3,
        totalBytes: 664.5 * 1024 * 1024,
      },
    });

    const { container } = render(
      <>
        <ReceiveView />
        <IncomingOfferModal />
      </>
    );

    expect(screen.getByText("Ready to receive")).toBeInTheDocument();
    expect(container.querySelectorAll(".fd-receive-wave").length).toBe(2);
    expect(screen.getByText("Incoming transfer")).toBeInTheDocument();
    expect(screen.getByText("clip1.mov")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument();
  });
});
