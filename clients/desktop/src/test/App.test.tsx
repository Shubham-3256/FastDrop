import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import type { FastDropBackendAdapter } from "../services/tauriBridge";
import { useFastDropStore } from "../store/useFastDropStore";
import type { AppSettingsRecord, PeerInfo, UiTransferEvent } from "../types/fastdrop";
import { buildPairingQrPayload, formatBytes, parsePairingQrPayload } from "../utils/format";

function createTestAdapter(): {
  adapter: FastDropBackendAdapter;
  emitTransfer: (ev: UiTransferEvent) => void;
  setPeers: (peers: PeerInfo[]) => void;
  sendToPeerSpy: ReturnType<typeof vi.fn>;
  acceptOfferSpy: ReturnType<typeof vi.fn>;
} {
  let transferListener: ((ev: UiTransferEvent) => void) | null = null;
  let peersListener: ((peers: PeerInfo[]) => void) | null = null;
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
    downloadDir: "C:/Users/Alice/Downloads/FastDrop",
    theme: "dark",
    transferPort: 53317,
    discoveryPort: 53318,
    requiresApproval: true,
    duplicatePolicy: "keep_both",
    browserGatewayEnabled: false,
  };

  const sendToPeerSpy = vi.fn(async () => "tx-1");
  const acceptOfferSpy = vi.fn(async () => {});

  const adapter: FastDropBackendAdapter = {
    isNativeRuntime: () => true,
    getDeviceInfo: async () => ({
      deviceId: "dev-alice",
      alias: currentSettings.alias,
      platform: "windows",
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
        startedAtEpochMs: 1_733_000_000_000,
        finishedAtEpochMs: 1_733_000_005_000,
        errorMessage: null,
      },
    ],
    clearTransferHistory: async () => {},
    getDiagnostics: async () => ({
      appVersion: "2.0.0",
      protocolVersion: "1.0",
      deviceId: "dev-alice",
      alias: currentSettings.alias,
      platform: "windows",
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
            name: "Wi-Fi",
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
    subscribePeerUpdates: async (cb) => {
      peersListener = cb;
      return () => {
        peersListener = null;
      };
    },
    subscribeFileDrop: async () => () => {},
  };

  return {
    adapter,
    emitTransfer: (ev) => transferListener?.(ev),
    setPeers: (p) => {
      peers = p;
      peersListener?.(p);
    },
    sendToPeerSpy,
    acceptOfferSpy,
  };
}

describe("FastDrop 2.0 Utilities & UI", () => {
  beforeEach(() => {
    useFastDropStore.setState({
      activeTab: "send",
      initialized: false,
      peers: [],
      selectedFiles: [],
      incomingOffer: null,
      toasts: [],
    });
  });

  it("formats byte counts and parses QR payloads accurately", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1.5 KB");

    const uri = buildPairingQrPayload("192.168.1.44", 53317, "sha256:abcd", "Phone");
    expect(parsePairingQrPayload(uri)).toEqual({
      ip: "192.168.1.44",
      port: 53317,
      fingerprint: "sha256:abcd",
      alias: "Phone",
    });
    expect(parsePairingQrPayload("192.168.43.1")).toEqual({
      ip: "192.168.43.1",
      port: 53317,
    });
  });

  it("shows honest empty state, probes manual IP, sends files, and handles incoming offer modal", async () => {
    const harness = createTestAdapter();
    window.__FASTDROP_TEST_ADAPTER__ = harness.adapter;

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("report.pdf")).toBeInTheDocument();
    });
    expect(screen.getByText(/No FastDrop devices discovered yet/i)).toBeInTheDocument();

    // Connect manual IP peer
    const ipInput = screen.getByLabelText("Manual IP address or endpoint");
    fireEvent.change(ipInput, { target: { value: "192.168.1.77:53317" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect IP" }));

    await waitFor(() => {
      expect(screen.getByText("Bob Pixel")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Send to Bob Pixel" }));
    await waitFor(() => {
      expect(harness.sendToPeerSpy).toHaveBeenCalledWith(
        "192.168.1.77:53317",
        "sha256:112233445566",
        "Bob Pixel"
      );
    });

    // Simulate incoming transfer approval prompt from peer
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

    expect(screen.getByText("Incoming Transfer Request")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept Files" }));
    await waitFor(() => {
      expect(harness.acceptOfferSpy).toHaveBeenCalledWith("rx-offer-99");
    });

    // Simulate transfer completion event and verify post-transfer Done dismissal
    act(() => {
      harness.emitTransfer({
        kind: "progress",
        transferId: "rx-offer-99",
        isSender: false,
        state: "TRANSFERRING",
        peerName: "Bob Pixel",
        sasCode: null,
        error: null,
        currentFile: "notes.txt",
        fileIndex: 0,
        totalFiles: 1,
        bytesTransferred: 511,
        totalBytes: 512,
        speedMbps: 12.5,
        etaSeconds: 1,
        senderDeviceId: null,
        senderFingerprint: null,
      });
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
      expect(screen.getByText("Verified (SHA-256)")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Open Downloads" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => {
      expect(screen.queryByText("Verified (SHA-256)")).not.toBeInTheDocument();
    });

    // Switch to Receive, History, Settings tabs
    fireEvent.click(screen.getAllByRole("button", { name: "History" })[0]);
    await waitFor(() => {
      expect(screen.getByText("vacation_photos.zip")).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole("button", { name: "Settings" })[0]);
    await waitFor(() => {
      expect(screen.getByText("Network & Storage Diagnostics")).toBeInTheDocument();
    });

    delete window.__FASTDROP_TEST_ADAPTER__;
  });
});
