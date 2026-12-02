// =========================================================================
  // 1. FRONTEND STATE ARCHITECTURE
  // =========================================================================
  const appState = {
    view: 'home',
    theme: localStorage.getItem('fastdrop_theme') || 'dark',

    backend: {
      status: 'unknown', // 'ok' | 'unavailable'
      version: null,
      transferEngine: null,
      discovery: null,
      activeReceivers: 0,
    },

    mode: null, // 'sender' | 'receiver'
    devicePin: null, // Stable 6-digit session PIN for this device

    receiver: {
      deviceId: null,
      deviceName: null,
      deviceType: null,
      pin: null,
      expiresAt: null,
    },

    peers: [],

    pairing: {
      status: 'idle', // 'idle' | 'initiating' | 'awaiting_approval' | 'accepted' | 'declined'
      pin: null,
      peer: null,
      peerAvatar: null,
      peerDeviceId: null,
      accepted: null,
      timerInterval: null,
      secondsLeft: 300,
    },

    cryptoSessionKey: null,
    historyFilter: 'all',
    transferStartTime: null,

    queueFiles: [], // Array of real browser File objects: [{ file, name, size, type, category, status: 'pending'|'active'|'done', priority: 'high'|'normal'|'low' }]
    activeCategory: 'all',

    transfer: {
      status: 'idle', // 'idle' | 'transferring' | 'completed' | 'cancelled' | 'failed'
      isSender: true,
      currentFileIndex: 0,
      activeXhr: null,
      currentFile: null,
      totalBytes: 0,
      transferredBytes: 0,
      priorBytes: 0,
      speedMbps: 0,
      peakSpeedMbps: 0,
      etaSeconds: 0,
      speedHistory: [],
      chunkCount: 24,
      chunksVerified: 0,
      startTime: null,
      completedFiles: [],
    },

    receiverBatch: {
      totalFiles: 1,
      totalBytes: 0,
      priorBytes: 0,
      receivedFiles: [],
      filesMap: new Map(),
    },

    settings: {
      requireApproval: localStorage.getItem('fastdrop_require_approval') !== 'false',
    },
  };

  // Same-origin API Base (ensures mobile Safari connecting to http://172.20.10.3:8080 works identically,
  // while Tauri native desktop app connects to the local Node backend on port 8080)
  const isTauri = Boolean(
    window.__TAURI_INTERNALS__ ||
    window.__TAURI__ ||
    window.location.protocol === 'tauri:' ||
    window.location.hostname === 'tauri.localhost' ||
    window.location.origin.includes('tauri')
  );
  const API_BASE = isTauri ? 'http://127.0.0.1:8080' : window.location.origin;

  let cachedNetworkInfo = null;

  async function getExternalBaseUrl() {
    if (cachedNetworkInfo) {
      const dUrl = cachedNetworkInfo.directUrl || cachedNetworkInfo.direct_url;
      if (dUrl && !dUrl.includes('127.0.0.1') && !dUrl.includes('localhost') && !dUrl.includes('tauri.localhost')) {
        return dUrl;
      }
      const pIp = cachedNetworkInfo.primaryIp || cachedNetworkInfo.primary_ip;
      if (pIp && pIp !== '127.0.0.1' && !pIp.startsWith('169.254.')) {
        return `http://${pIp}:8080`;
      }
    }
    try {
      const net = await api.getNetworkInfo();
      if (net) {
        cachedNetworkInfo = net;
        const dUrl = net.directUrl || net.direct_url;
        if (dUrl && !dUrl.includes('127.0.0.1') && !dUrl.includes('localhost') && !dUrl.includes('tauri.localhost')) {
          return dUrl;
        }
        const pIp = net.primaryIp || net.primary_ip;
        if (pIp && pIp !== '127.0.0.1' && !pIp.startsWith('169.254.')) {
          return `http://${pIp}:8080`;
        }
      }
    } catch (e) {
      console.warn('Could not determine external base URL:', e);
    }
    if (!isTauri && window.location.origin && !window.location.origin.includes('localhost') && !window.location.origin.includes('127.0.0.1')) {
      return window.location.origin;
    }
    return 'http://172.20.10.2:8080';
  }

  // Helper to invoke Tauri IPC command safely
  async function invokeTauri(command, args = {}) {
    try {
      if (window.__TAURI__ && window.__TAURI__.core && typeof window.__TAURI__.core.invoke === 'function') {
        return await window.__TAURI__.core.invoke(command, args);
      }
      if (window.__TAURI_INTERNALS__ && typeof window.__TAURI_INTERNALS__.invoke === 'function') {
        return await window.__TAURI_INTERNALS__.invoke(command, args);
      }
    } catch (e) {
      console.warn(`Tauri IPC invoke('${command}') error:`, e);
    }
    return null;
  }

  // Persistent Device Identification
  const myDeviceInfo = getPersistentDeviceInfo();

  // Polling & Timer Handles
  let discoveryPollInterval = null;
  let receiverHeartbeatInterval = null;
  let receiverCountdownInterval = null;
  let qrCameraStream = null;
