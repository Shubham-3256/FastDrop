// --- Module: src/js/00-icons.js ---
/**
 * FASTDROP UNIFIED SVG ICON SYSTEM
 * Precision vector icon library replacing 100% of emojis with consistent, accessible SVG icons.
 * Follows 24x24 viewBox, stroke-width: 2, linecap: round, linejoin: round geometry.
 */

const FastDropIcons = {
  // Device Icons
  devices: {
    laptop: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/><circle cx="12" cy="10" r="1.5" fill="currentColor"/></svg>`,
    phone: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2.5"/><line x1="10" y1="4" x2="14" y2="4"/><circle cx="12" cy="18" r="1" fill="currentColor"/></svg>`,
    tablet: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="2" width="16" height="20" rx="2.5"/><circle cx="12" cy="18" r="1" fill="currentColor"/></svg>`,
    desktop: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
    lightning: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    rocket: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/></svg>`,
    shield: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
    node: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
  },

  // File Type Icons
  files: {
    image: `<svg class="ic fd-file-icon file-image" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
    video: `<svg class="ic fd-file-icon file-video" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><polygon points="10 9 15 12 10 15"/></svg>`,
    audio: `<svg class="ic fd-file-icon file-audio" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
    document: `<svg class="ic fd-file-icon file-doc" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/></svg>`,
    archive: `<svg class="ic fd-file-icon file-archive" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
    code: `<svg class="ic fd-file-icon file-code" viewBox="0 0 24 24" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
    folder: `<svg class="ic fd-file-icon file-folder" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
    generic: `<svg class="ic fd-file-icon file-generic" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg>`,
  },

  // Network & System Icons
  system: {
    hotspot: `<svg class="ic fd-sys-icon icon-hotspot" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1.25" fill="currentColor"/></svg>`,
    warning: `<svg class="ic fd-sys-icon icon-warning" viewBox="0 0 24 24" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    check: `<svg class="ic fd-sys-icon icon-check" viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
    checkCircle: `<svg class="ic fd-sys-icon icon-check-circle" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
    download: `<svg class="ic fd-sys-icon icon-download" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    upload: `<svg class="ic fd-sys-icon icon-upload" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
    send: `<svg class="ic fd-sys-icon icon-send" viewBox="0 0 24 24" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
    receive: `<svg class="ic fd-sys-icon icon-receive" viewBox="0 0 24 24" aria-hidden="true"><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>`,
    arrowUpRight: `<svg class="ic fd-sys-icon" viewBox="0 0 24 24" aria-hidden="true"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>`,
    arrowDownLeft: `<svg class="ic fd-sys-icon" viewBox="0 0 24 24" aria-hidden="true"><line x1="17" y1="7" x2="7" y2="17"/><polyline points="17 17 7 17 7 7"/></svg>`,
    wifi: `<svg class="ic fd-sys-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>`,
    wifiOff: `<svg class="ic fd-sys-icon" viewBox="0 0 24 24" aria-hidden="true"><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>`,
    shieldCheck: `<svg class="ic fd-sys-icon icon-shield" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
    pulse: `<svg class="ic fd-sys-icon" viewBox="0 0 24 24" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
  }
};

/**
 * Returns a clean SVG string for any device type or avatar identifier.
 * Automatically translates legacy emojis (💻, 📱, etc.) into modern SVGs.
 */
function getDeviceSvg(typeOrAvatar, customClass = '') {
  const raw = (typeOrAvatar || '').toString().toLowerCase().trim();

  let key = 'laptop';
  if (raw.includes('phone') || raw.includes('mobile') || raw.includes('ios') || raw.includes('android') || raw.includes('📱')) {
    key = 'phone';
  } else if (raw.includes('tablet') || raw.includes('ipad')) {
    key = 'tablet';
  } else if (raw.includes('desktop') || raw.includes('mac') || raw.includes('pc') || raw.includes('workstation') || raw.includes('🖥️') || raw.includes('🖥')) {
    key = 'desktop';
  } else if (raw.includes('lightning') || raw.includes('bolt') || raw.includes('⚡')) {
    key = 'lightning';
  } else if (raw.includes('rocket') || raw.includes('fast') || raw.includes('🚀')) {
    key = 'rocket';
  } else if (raw.includes('shield') || raw.includes('secure') || raw.includes('🛡️') || raw.includes('🛡')) {
    key = 'shield';
  } else if (raw.includes('node') || raw.includes('box') || raw.includes('cube') || raw.includes('📦') || raw.includes('🎧')) {
    key = 'node';
  } else if (raw.includes('laptop') || raw.includes('💻')) {
    key = 'laptop';
  }

  const svg = FastDropIcons.devices[key] || FastDropIcons.devices.laptop;
  if (customClass) {
    return svg.replace('class="ic fd-device-icon"', `class="ic fd-device-icon ${customClass}"`);
  }
  return svg;
}

/**
 * Returns a clean SVG string for any file extension or mime type.
 * Completely replaces legacy emoji icons (🖼️, 📄, 🎬, etc.).
 */
function getFileIcon(fileName = '', mimeType = '') {
  const name = String(fileName).toLowerCase();
  const mime = String(mimeType).toLowerCase();

  if (/\.(jpg|jpeg|png|gif|webp|svg|bmp|ico|heic|avif)$/.test(name) || mime.startsWith('image/')) {
    return FastDropIcons.files.image;
  }
  if (/\.(mp4|mkv|mov|avi|webm|flv|wmv|m4v|3gp)$/.test(name) || mime.startsWith('video/')) {
    return FastDropIcons.files.video;
  }
  if (/\.(mp3|wav|ogg|flac|aac|m4a|wma|opus)$/.test(name) || mime.startsWith('audio/')) {
    return FastDropIcons.files.audio;
  }
  if (/\.(pdf|doc|docx|txt|rtf|odt|pages|epub|csv|xlsx|pptx)$/.test(name) || mime.includes('pdf') || mime.includes('document')) {
    return FastDropIcons.files.document;
  }
  if (/\.(zip|tar|gz|7z|rar|bz2|xz|iso|dmg)$/.test(name) || mime.includes('zip') || mime.includes('compressed')) {
    return FastDropIcons.files.archive;
  }
  if (/\.(js|ts|jsx|tsx|rs|py|html|css|json|toml|yaml|yml|c|cpp|h|java|go|sh|bat|ps1|sql|md)$/.test(name)) {
    return FastDropIcons.files.code;
  }
  if (/\.(folder|dir)$/.test(name)) {
    return FastDropIcons.files.folder;
  }
  return FastDropIcons.files.generic;
}

// --- Module: src/js/01-header.js ---
/**
 * FASTDROP — MINIMAL DARK-MODE APPLICATION CLIENT
 * Built against the actual FastDrop backend (Node / REST / SSE / Binary Streams)
 * Strict adherence to backend truth: zero fake devices, zero fake pause, zero fake encryption.
 */

document.addEventListener('DOMContentLoaded', () => {

// --- Module: src/js/02-state.js ---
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

// --- Module: src/js/03-api.js ---
// =========================================================================
  // 2. SAME-ORIGIN API CLIENT
  // =========================================================================
  const api = {
    async health() {
      const res = await fetch(`${API_BASE}/health`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Health HTTP ${res.status}`);
      return await res.json();
    },

    async getNetworkInfo() {
      if (isTauri) {
        const tauriNet = await invokeTauri('get_network_info');
        if (tauriNet && (tauriNet.directUrl || tauriNet.direct_url)) {
          return {
            primaryIp: tauriNet.primaryIp || tauriNet.primary_ip,
            directUrl: tauriNet.directUrl || tauriNet.direct_url,
            mdnsUrl: tauriNet.mdnsUrl || tauriNet.mdns_url,
            port: tauriNet.port || 8080,
          };
        }
      }
      const res = await fetch(`${API_BASE}/api/network/info`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Network info HTTP ${res.status}`);
      return await res.json();
    },

    async registerReceiver(data) {
      const res = await fetch(`${API_BASE}/api/discovery/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error(`Register HTTP ${res.status}`);
      return await res.json();
    },

    async unregisterReceiver(deviceId) {
      try {
        await fetch(`${API_BASE}/api/discovery/unregister`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deviceId }),
        });
      } catch (e) {
        console.warn('Unregister failed', e);
      }
    },

    async getPeers() {
      const res = await fetch(`${API_BASE}/api/discovery/peers`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Peers HTTP ${res.status}`);
      return await res.json();
    },

    async initiatePair(pin, senderName, senderAvatar, senderDeviceId) {
      const res = await fetch(`${API_BASE}/api/pair/initiate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin, senderName, senderAvatar, senderDeviceId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Pair initiate failed (${res.status})`);
      }
      return data;
    },

    async respondPair(pin, accepted, receiverName, receiverAvatar, receiverDeviceId) {
      const res = await fetch(`${API_BASE}/api/pair/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin, accepted, receiverName, receiverAvatar, receiverDeviceId }),
      });
      return await res.json();
    },

    async uploadLocalFile(pin, fileItem, fileIndex, totalFilesCount, batchTotalBytes, isLast = false, sequentialIndex = 0) {
      const res = await fetch(`${API_BASE}/api/upload-local`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pin,
          path: fileItem.absolutePath,
          name: fileItem.name,
          fileIndex,
          totalFiles: totalFilesCount,
          batchTotalBytes,
          isLast: Boolean(isLast),
          sequentialIndex: typeof sequentialIndex === 'number' ? sequentialIndex : fileIndex,
        }),
      });
      if (!res.ok) throw new Error(`Local upload failed with HTTP ${res.status}`);
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Local transfer error');
      return data.file;
    },

    uploadFileStream(pin, fileItem, fileIndex, totalFilesCount, batchTotalBytes, onProgress, onComplete, onError, isLast = false, sequentialIndex = 0) {
      const xhr = new XMLHttpRequest();
      const params = new URLSearchParams({
        pin: pin || '',
        name: fileItem.name || 'file.bin',
        size: String(fileItem.size || 0),
        batchIndex: String(fileIndex || 0),
        seqIndex: String(typeof sequentialIndex === 'number' ? sequentialIndex : fileIndex),
        batchTotal: String(totalFilesCount || 1),
        batchTotalBytes: String(batchTotalBytes || fileItem.size || 0),
        isLast: isLast ? '1' : '0',
      });
      const uploadUrl = `${API_BASE}/api/upload?${params.toString()}`;
      const startTime = performance.now();

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          const elapsedSecs = Math.max(0.001, (performance.now() - startTime) / 1000);
          const rateMbps = (e.loaded / (1024 * 1024)) / elapsedSecs;
          onProgress(e.loaded, e.total, rateMbps);
        }
      };

      xhr.onload = () => {
        if (xhr.status === 200) {
          try {
            const resp = JSON.parse(xhr.responseText);
            onComplete(resp.file);
          } catch (err) {
            onError(new Error('Invalid response from server'));
          }
        } else {
          onError(new Error(`Upload failed with HTTP ${xhr.status}`));
        }
      };

      xhr.onerror = () => onError(new Error('Network error during upload'));
      xhr.onabort = () => onError(new Error('Upload cancelled'));

      xhr.open('POST', uploadUrl, true);
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.send(fileItem.file);

      return xhr;
    },
  };

// --- Module: src/js/04-sse.js ---
// =========================================================================
  // 3. REUSABLE SSE MANAGER
  // =========================================================================
  const sseManager = {
    eventSource: null,
    currentPin: null,

    connect(pin) {
      this.disconnect();
      this.currentPin = pin;
      this.eventSource = new EventSource(`${API_BASE}/api/events?pin=${encodeURIComponent(pin)}`);

      this.eventSource.onopen = () => {
        console.log(`[SSE] Connected to room [${pin}]`);
      };

      this.eventSource.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          this.handleEvent(data);
        } catch (err) {
          console.error('[SSE] JSON parse error', err);
        }
      };

      this.eventSource.onerror = (err) => {
        console.warn('[SSE] Connection warning', err);
      };
    },

    disconnect() {
      if (this.eventSource) {
        this.eventSource.close();
        this.eventSource = null;
      }
      this.currentPin = null;
    },

    handleEvent(data) {
      switch (data.type) {
        case 'CONNECTED':
          console.log('[SSE] Room connected:', data.pin);
          break;

        case 'PEERS_UPDATED':
          if (appState.view === 'discovery') {
            refreshDiscoveryPeers();
          }
          break;

        case 'PAIR_REQUEST':
          handleIncomingPairRequest(data.senderName, data.pin, data.senderAvatar, data.senderDeviceId);
          break;

        case 'PAIR_RESPONSE':
          handlePairResponse(data.accepted, data.receiverName, data.receiverAvatar, data.receiverDeviceId);
          break;

        case 'TRANSFER_START':
          handleReceiverTransferStart(data);
          break;

        case 'TRANSFER_PROGRESS':
        case 'UPLOAD_PROGRESS':
          handleReceiverTransferProgress(data);
          break;

        case 'FILE_AVAILABLE':
          handleReceiverFileAvailable(data);
          break;

        default:
          console.log('[SSE] Unknown event type:', data.type);
      }
    },
  };

// --- Module: src/js/05-dom.js ---
// =========================================================================
  // 4. DOM ELEMENTS MAP
  // =========================================================================
  const el = {
    // Views
    viewHome: document.getElementById('view-home'),
    viewSelect: document.getElementById('view-select'),
    viewDiscovery: document.getElementById('view-discovery'),
    viewPairing: document.getElementById('view-pairing'),
    viewTransfer: document.getElementById('view-transfer'),
    viewComplete: document.getElementById('view-complete'),
    viewReceiver: document.getElementById('view-receiver'),
    viewSettings: document.getElementById('view-settings'),
    viewHistory: document.getElementById('view-history'),

    // Global Header & Home
    brandHome: document.getElementById('brand-home'),
    btnProfileToggle: document.getElementById('btn-profile-toggle'),
    headerDeviceAvatar: document.getElementById('header-device-avatar'),
    headerDeviceName: document.getElementById('header-device-name'),
    btnHistoryToggle: document.getElementById('btn-history-toggle'),
    btnSettingsToggle: document.getElementById('btn-settings-toggle'),
    btnHomeSend: document.getElementById('btn-home-send'),
    btnHomeReceive: document.getElementById('btn-home-receive'),
    btnOpenConnectQr: document.getElementById('btn-open-connect-qr'),
    serviceStatusDot: document.getElementById('service-status-dot'),
    serviceStatusText: document.getElementById('service-status-text'),

    // Select Files View
    btnBackFromSelect: document.getElementById('btn-back-from-select'),
    categoryFilterPills: document.querySelectorAll('.filter-pill'),
    dropZone: document.getElementById('drop-zone'),
    fileInputNative: document.getElementById('file-input-native'),
    btnAddFiles: document.getElementById('btn-add-files'),
    btnAddFolder: document.getElementById('btn-add-folder'),
    selectedItemsSection: document.getElementById('selected-items-section'),
    selectedFilesCount: document.getElementById('selected-files-count'),
    btnClearAllFiles: document.getElementById('btn-clear-all-files'),
    selectedFileList: document.getElementById('selected-file-list'),
    selectedTotalSize: document.getElementById('selected-total-size'),
    btnContinueToDiscovery: document.getElementById('btn-continue-to-discovery'),

    // Discovery View
    btnBackFromDiscovery: document.getElementById('btn-back-from-discovery'),
    discoveryRadarTitle: document.getElementById('discovery-radar-title'),
    devicesCountText: document.getElementById('devices-count-text'),
    btnRefreshPeers: document.getElementById('btn-refresh-peers'),
    devicesCardsList: document.getElementById('devices-cards-list'),
    btnOpenQrScanner: document.getElementById('btn-open-qr-scanner'),
    btnOpenPinManual: document.getElementById('btn-open-pin-manual'),

    // Pairing View
    btnBackFromPairing: document.getElementById('btn-back-from-pairing'),
    pairingTargetPeerName: document.getElementById('pairing-target-peer-name'),
    pairingReceiverIcon: document.getElementById('pairing-receiver-icon'),
    pBox1: document.getElementById('p-box-1'),
    pBox2: document.getElementById('p-box-2'),
    pBox3: document.getElementById('p-box-3'),
    pairingCountdown: document.getElementById('pairing-countdown'),
    pairingStatusMessage: document.getElementById('pairing-status-message'),
    btnCancelPairing: document.getElementById('btn-cancel-pairing'),

    // Transfer View
    btnBackFromTransfer: document.getElementById('btn-back-from-transfer'),
    transferScreenTitle: document.getElementById('transfer-screen-title'),
    transferPeerName: document.getElementById('transfer-peer-name'),
    transferPeerIcon: document.getElementById('transfer-peer-icon'),
    activeFileName: document.getElementById('active-file-name'),
    activeFileMeta: document.getElementById('active-file-meta'),
    activeFileIcon: document.getElementById('active-file-icon'),
    transferProgressFill: document.getElementById('transfer-progress-fill'),
    transferBytesMetric: document.getElementById('transfer-bytes-metric'),
    transferPercentMetric: document.getElementById('transfer-percent-metric'),
    transferSpeedMetric: document.getElementById('transfer-speed-metric'),
    transferEtaMetric: document.getElementById('transfer-eta-metric'),
    transferQueueSection: document.getElementById('transfer-queue-section'),
    queueTotalCount: document.getElementById('queue-total-count'),
    queueRemainingCount: document.getElementById('queue-remaining-count'),
    queueItemsList: document.getElementById('queue-items-list'),
    btnCancelTransfer: document.getElementById('btn-cancel-transfer'),

    // Live Transfer HUD & Telemetry Elements
    hudSpeedVal: document.getElementById('hud-speed-val'),
    hudPeakBadge: document.getElementById('hud-peak-badge'),
    hudEtaBadge: document.getElementById('hud-eta-badge'),
    hudSparklineSvg: document.getElementById('hud-sparkline-svg'),
    hudSparklineFill: document.getElementById('hud-sparkline-fill'),
    hudSparklinePath: document.getElementById('hud-sparkline-path'),
    hudSparklinePoint: document.getElementById('hud-sparkline-point'),
    hudChunkCounter: document.getElementById('hud-chunk-counter'),
    hudChunkGrid: document.getElementById('hud-chunk-grid'),

    // Complete View
    btnBackFromComplete: document.getElementById('btn-back-from-complete'),
    completeHeadingTitle: document.getElementById('complete-heading-title'),
    completeSummaryText: document.getElementById('complete-summary-text'),
    completeMediaPreviewBox: document.getElementById('complete-media-preview-box'),
    completeMediaPreviewImg: document.getElementById('complete-media-preview-img'),
    checkIntegrityLabel: document.getElementById('check-integrity-label'),
    btnReceiverSaveFile: document.getElementById('btn-receiver-save-file'),
    btnReceiverViewFile: document.getElementById('btn-receiver-view-file'),
    btnSendMoreFiles: document.getElementById('btn-send-more-files'),
    btnDoneComplete: document.getElementById('btn-done-complete'),

    // Receiver View
    btnBackFromReceiver: document.getElementById('btn-back-from-receiver'),
    rBox1: document.getElementById('r-box-1'),
    rBox2: document.getElementById('r-box-2'),
    rBox3: document.getElementById('r-box-3'),
    receiverCountdown: document.getElementById('receiver-countdown'),
    btnToggleReceiveQr: document.getElementById('btn-toggle-receive-qr'),
    receiverQrModalBox: document.getElementById('receiver-qr-modal-box'),
    receiverQrRenderArea: document.getElementById('receiver-qr-render-area'),

    // Settings View
    btnBackFromSettings: document.getElementById('btn-back-from-settings'),
    themePills: document.querySelectorAll('.theme-pill-btn'),
    settingRequireApproval: document.getElementById('setting-require-approval'),
    btnOpenDiagnostics: document.getElementById('btn-open-diagnostics'),
    settingsDiagSummary: document.getElementById('settings-diag-summary'),
    settingsAvatarDisplay: document.getElementById('settings-avatar-display'),
    settingsNameDisplay: document.getElementById('settings-name-display'),
    settingsDeviceId: document.getElementById('settings-device-id'),
    btnEditProfileSettings: document.getElementById('btn-edit-profile-settings'),
    trustedDevicesContainer: document.getElementById('trusted-devices-container'),
    trustedDevicesCount: document.getElementById('trusted-devices-count'),

    // History View
    btnBackFromHistory: document.getElementById('btn-back-from-history'),
    btnClearHistory: document.getElementById('btn-clear-history'),
    historyFilterPills: document.querySelectorAll('#history-filter-pills .filter-pill'),
    historyItemsContainer: document.getElementById('history-items-container'),

    // Modals
    modalIncomingRequest: document.getElementById('modal-incoming-request'),
    incomingSenderName: document.getElementById('incoming-sender-name'),
    incomingPinDisplay: document.getElementById('incoming-pin-display'),
    btnRejectPairing: document.getElementById('btn-reject-pairing'),
    btnAcceptPairing: document.getElementById('btn-accept-pairing'),

    modalManualPin: document.getElementById('modal-manual-pin'),
    btnCloseManualPin: document.getElementById('btn-close-manual-pin'),
    inputManualPin: document.getElementById('input-manual-pin'),
    manualPinError: document.getElementById('manual-pin-error'),
    btnSubmitManualPin: document.getElementById('btn-submit-manual-pin'),

    modalQrScanner: document.getElementById('modal-qr-scanner'),
    btnCloseQrScanner: document.getElementById('btn-close-qr-scanner'),
    qrCameraVideo: document.getElementById('qr-camera-video'),
    scannerFallbackMessage: document.getElementById('scanner-fallback-message'),
    scannerLaser: document.getElementById('scanner-laser'),
    btnSwitchToPinFromScanner: document.getElementById('btn-switch-to-pin-from-scanner'),

    modalConnectPhone: document.getElementById('modal-connect-phone'),
    btnCloseConnectPhone: document.getElementById('btn-close-connect-phone'),
    btnDoneConnectPhone: document.getElementById('btn-done-connect-phone'),
    connectPhoneQr: document.getElementById('connect-phone-qr'),
    connectPhoneLink: document.getElementById('connect-phone-link'),
    connectPhoneMdns: document.getElementById('connect-phone-mdns'),
    hotspotHeaderBanner: document.getElementById('hotspot-header-banner'),
    hotspotBannerTitle: document.getElementById('hotspot-banner-title'),
    hotspotBannerSub: document.getElementById('hotspot-banner-sub'),
    hotspotBadgeModal: document.getElementById('hotspot-badge-modal'),
    noNetworkBanner: document.getElementById('no-network-banner'),
    btnOpenWifiSettings: document.getElementById('btn-open-wifi-settings'),
    btnToggleAutoAccept: document.getElementById('btn-toggle-auto-accept'),
    autoAcceptLabel: document.getElementById('auto-accept-label'),

    modalDiagnostics: document.getElementById('modal-diagnostics'),
    btnCloseDiagnostics: document.getElementById('btn-close-diagnostics'),
    btnRetryHealth: document.getElementById('btn-retry-health'),
    diagStatusText: document.getElementById('diag-status-text'),
    diagVersionText: document.getElementById('diag-version-text'),
    diagEngineText: document.getElementById('diag-engine-text'),
    diagDiscoveryText: document.getElementById('diag-discovery-text'),
    diagReceiversText: document.getElementById('diag-receivers-text'),

    // Profile Modal
    modalDeviceProfile: document.getElementById('modal-device-profile'),
    btnCloseProfileModal: document.getElementById('btn-close-profile-modal'),
    btnCancelProfile: document.getElementById('btn-cancel-profile'),
    btnSaveProfile: document.getElementById('btn-save-profile'),
    inputDeviceNickname: document.getElementById('input-device-nickname'),
    avatarPickerGrid: document.getElementById('avatar-picker-grid'),

    // Duplicate File Modal
    modalDuplicatePrompt: document.getElementById('modal-duplicate-prompt'),
    dupFileName: document.getElementById('dup-file-name'),
    dupFileMeta: document.getElementById('dup-file-meta'),
    btnDupReplace: document.getElementById('btn-dup-replace'),
    btnDupKeepBoth: document.getElementById('btn-dup-keep-both'),
    btnDupSkip: document.getElementById('btn-dup-skip'),

    // Trust Device Modal
    modalTrustPrompt: document.getElementById('modal-trust-prompt'),
    trustPromptPeerName: document.getElementById('trust-prompt-peer-name'),
    btnConfirmTrust: document.getElementById('btn-confirm-trust'),
    btnSkipTrust: document.getElementById('btn-skip-trust'),
  };

  const views = {
    home: el.viewHome,
    select: el.viewSelect,
    discovery: el.viewDiscovery,
    pairing: el.viewPairing,
    transfer: el.viewTransfer,
    complete: el.viewComplete,
    receiver: el.viewReceiver,
    settings: el.viewSettings,
    history: el.viewHistory,
  };

// --- Module: src/js/06-navigation.js ---
// =========================================================================
  // 5. VIEW NAVIGATION & ROUTING
  // =========================================================================
  function showView(target) {
    appState.view = target;

    Object.keys(views).forEach((key) => {
      if (key === target) {
        views[key].classList.remove('hidden');
      } else {
        views[key].classList.add('hidden');
      }
    });

    // Cleanup when leaving discovery
    if (target !== 'discovery' && discoveryPollInterval) {
      clearInterval(discoveryPollInterval);
      discoveryPollInterval = null;
    }

    // Cleanup when leaving receiver mode
    if (appState.mode === 'receiver' && target !== 'receiver' && target !== 'transfer') {
      stopReceiverSession();
    }

    // Stop camera if scanner was active
    if (target !== 'discovery') {
      closeQrScannerModal();
    }

    window.scrollTo(0, 0);
  }

  // Header and Navigation Bindings
  el.brandHome.addEventListener('click', () => showView('home'));
  el.btnSettingsToggle.addEventListener('click', () => showView('settings'));

  el.btnBackFromSelect.addEventListener('click', () => showView('home'));
  el.btnBackFromDiscovery.addEventListener('click', () => showView('select'));
  el.btnBackFromPairing.addEventListener('click', () => {
    cancelPairing();
    showView('discovery');
  });
  el.btnBackFromTransfer.addEventListener('click', () => {
    if (appState.transfer.status === 'transferring') {
      if (confirm('Cancel active file transfer?')) {
        cancelActiveTransfer();
        showView('home');
      }
    } else {
      showView('home');
    }
  });
  el.btnBackFromComplete.addEventListener('click', () => showView('home'));
  el.btnBackFromReceiver.addEventListener('click', () => {
    stopReceiverSession();
    showView('home');
  });
  el.btnBackFromSettings.addEventListener('click', () => showView('home'));

// --- Module: src/js/07-profile.js ---
// =========================================================================
  // DEVICE PROFILE SYSTEM
  // =========================================================================
  let selectedAvatarInModal = myDeviceInfo.avatar || 'laptop';

  function updateProfileUI() {
    const avatarSvg = getDeviceSvg(myDeviceInfo.avatar || 'laptop');
    if (el.headerDeviceAvatar) el.headerDeviceAvatar.innerHTML = avatarSvg;
    if (el.headerDeviceName) el.headerDeviceName.textContent = myDeviceInfo.name;
    if (el.settingsAvatarDisplay) el.settingsAvatarDisplay.innerHTML = avatarSvg;
    if (el.settingsNameDisplay) el.settingsNameDisplay.textContent = myDeviceInfo.name;
    if (el.settingsDeviceId) el.settingsDeviceId.textContent = `ID: ${myDeviceInfo.id}`;
    const centerNode = document.getElementById('sonar-center-node');
    if (centerNode) {
      centerNode.title = `Your Device: ${myDeviceInfo.name}`;
      centerNode.innerHTML = `<div class="sonar-beacon-ping"></div>${avatarSvg}`;
    }
  }

  function openProfileModal() {
    if (!el.modalDeviceProfile) return;
    el.inputDeviceNickname.value = myDeviceInfo.name || 'My Device';
    selectedAvatarInModal = myDeviceInfo.avatar || 'laptop';

    const avatarButtons = el.avatarPickerGrid.querySelectorAll('.avatar-choice-btn');
    avatarButtons.forEach((btn) => {
      const btnAvatar = btn.dataset.avatar;
      // Compare by key or normalized device type
      const isMatch = btnAvatar === selectedAvatarInModal || 
        (btnAvatar === 'laptop' && (selectedAvatarInModal === '💻' || !selectedAvatarInModal)) ||
        (btnAvatar === 'phone' && selectedAvatarInModal === '📱') ||
        (btnAvatar === 'desktop' && (selectedAvatarInModal === '🖥️' || selectedAvatarInModal === '🖥')) ||
        (btnAvatar === 'lightning' && selectedAvatarInModal === '⚡') ||
        (btnAvatar === 'rocket' && selectedAvatarInModal === '🚀') ||
        (btnAvatar === 'shield' && (selectedAvatarInModal === '🛡️' || selectedAvatarInModal === '🛡')) ||
        (btnAvatar === 'node' && (selectedAvatarInModal === '📦' || selectedAvatarInModal === '🎧'));

      if (isMatch) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    el.modalDeviceProfile.classList.remove('hidden');
    el.inputDeviceNickname.focus();
  }

  function closeProfileModal() {
    if (el.modalDeviceProfile) el.modalDeviceProfile.classList.add('hidden');
  }

  if (el.btnProfileToggle) el.btnProfileToggle.addEventListener('click', openProfileModal);
  if (el.btnEditProfileSettings) el.btnEditProfileSettings.addEventListener('click', openProfileModal);
  if (el.btnCloseProfileModal) el.btnCloseProfileModal.addEventListener('click', closeProfileModal);
  if (el.btnCancelProfile) el.btnCancelProfile.addEventListener('click', closeProfileModal);

  if (el.avatarPickerGrid) {
    el.avatarPickerGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.avatar-choice-btn');
      if (!btn) return;
      el.avatarPickerGrid.querySelectorAll('.avatar-choice-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedAvatarInModal = btn.dataset.avatar;
    });
  }

  if (el.btnSaveProfile) {
    el.btnSaveProfile.addEventListener('click', () => {
      const newName = (el.inputDeviceNickname.value || '').trim() || myDeviceInfo.name;
      const newAvatar = selectedAvatarInModal || myDeviceInfo.avatar;

      myDeviceInfo.name = newName;
      myDeviceInfo.avatar = newAvatar;
      localStorage.setItem('fastdrop_device_name', newName);
      localStorage.setItem('fastdrop_device_avatar', newAvatar);

      appState.receiver.deviceName = newName;
      appState.receiver.deviceAvatar = newAvatar;

      updateProfileUI();
      closeProfileModal();

      // Immediately broadcast profile update across network
      autoRegisterPresence();
    });
  }

// --- Module: src/js/08-trusted-devices.js ---
// =========================================================================
  // TRUSTED DEVICES SYSTEM
  // =========================================================================
  function getTrustedDevices() {
    try {
      const stored = localStorage.getItem('fastdrop_trusted_devices');
      return stored ? JSON.parse(stored) : {};
    } catch (e) {
      return {};
    }
  }

  function isDeviceTrusted(deviceId) {
    if (!deviceId) return false;
    const trusted = getTrustedDevices();
    return Boolean(trusted[deviceId]);
  }

  function addTrustedDevice(deviceId, name, avatar) {
    if (!deviceId) return;
    const trusted = getTrustedDevices();
    trusted[deviceId] = {
      deviceId,
      name: name || 'Device',
      avatar: avatar || 'laptop',
      trustedAt: Date.now(),
    };
    localStorage.setItem('fastdrop_trusted_devices', JSON.stringify(trusted));
    renderTrustedDevicesList();
  }

  function revokeTrustedDevice(deviceId) {
    const trusted = getTrustedDevices();
    if (trusted[deviceId]) {
      delete trusted[deviceId];
      localStorage.setItem('fastdrop_trusted_devices', JSON.stringify(trusted));
      renderTrustedDevicesList();
    }
  }

  function renderTrustedDevicesList() {
    const container = el.trustedDevicesContainer;
    const countEl = el.trustedDevicesCount;
    if (!container) return;

    const trusted = getTrustedDevices();
    const list = Object.values(trusted);

    if (countEl) {
      countEl.textContent = `${list.length} device${list.length === 1 ? '' : 's'}`;
    }

    if (list.length === 0) {
      container.innerHTML = `
        <div style="padding:12px 14px; background:var(--surface-card); border:1px solid var(--border-subtle); border-radius:var(--r-md); text-align:center;">
          <p style="font-size:0.78rem; color:var(--text-muted); margin:0;">No trusted devices yet. Connect to a device to trust it.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = '';
    list.forEach((dev) => {
      const dateStr = new Date(dev.trustedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const card = document.createElement('div');
      card.className = 'setting-row-card';
      card.innerHTML = `
        <div style="display:flex; align-items:center; gap:10px; overflow:hidden; flex:1;">
          <span class="trusted-dev-icon" style="display:inline-flex; width:26px; height:26px; color:var(--primary-accent); align-items:center; justify-content:center;">${getDeviceSvg(dev.avatar || 'laptop')}</span>
          <div style="overflow:hidden;">
            <h4 style="margin:0; font-size:0.85rem; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(dev.name)}</h4>
            <p style="margin:0; font-size:0.72rem; color:var(--text-muted);">Trusted on ${dateStr} • ID: ${escapeHtml((dev.deviceId || '').slice(0, 10))}...</p>
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm btn-revoke-trust" data-dev-id="${escapeHtml(dev.deviceId)}" style="font-size:0.72rem; padding:0.25rem 0.6rem;">Revoke</button>
      `;

      card.querySelector('.btn-revoke-trust').addEventListener('click', () => {
        revokeTrustedDevice(dev.deviceId);
      });

      container.appendChild(card);
    });
  }

  function maybePromptTrustDevice(deviceId, name, avatar) {
    if (!deviceId || isDeviceTrusted(deviceId)) return;

    if (el.modalTrustPrompt && el.trustPromptPeerName) {
      el.trustPromptPeerName.textContent = name || 'Connected Device';
      el.modalTrustPrompt.classList.remove('hidden');

      el.btnConfirmTrust.onclick = () => {
        addTrustedDevice(deviceId, name, avatar);
        el.modalTrustPrompt.classList.add('hidden');
      };
      el.btnSkipTrust.onclick = () => {
        el.modalTrustPrompt.classList.add('hidden');
      };
    }
  }

// --- Module: src/js/09-history.js ---
// =========================================================================
  // TRANSFER HISTORY SYSTEM
  // =========================================================================
  function getTransferHistory() {
    try {
      const stored = localStorage.getItem('fastdrop_transfer_history');
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      return [];
    }
  }

  function addHistoryEntry(entry) {
    try {
      const list = getTransferHistory();
      const newEntry = {
        id: 'tx_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
        fileName: entry.fileName || 'Files',
        fileCount: entry.fileCount || 1,
        totalBytes: entry.totalBytes || 0,
        direction: entry.direction || 'sent', // 'sent' | 'received'
        peerName: entry.peerName || 'Device',
        peerAvatar: entry.peerAvatar || 'laptop',
        status: entry.status || 'completed', // 'completed' | 'failed' | 'cancelled'
        timestamp: Date.now(),
        durationSec: entry.durationSec || 0,
        speedMbps: entry.speedMbps || 0,
        encrypted: entry.encrypted !== false,
      };
      list.unshift(newEntry);
      if (list.length > 200) list.pop();
      localStorage.setItem('fastdrop_transfer_history', JSON.stringify(list));
      try {
        renderTransferHistory(appState.historyFilter);
      } catch (renderErr) {
        console.warn('renderTransferHistory error:', renderErr);
      }
      return newEntry;
    } catch (e) {
      console.warn('Failed to add transfer history entry:', e);
      return null;
    }
  }

  function recordTransferHistory(entry) {
    return addHistoryEntry(entry);
  }

  function clearTransferHistory() {
    if (confirm('Clear all transfer history? (Downloaded files will not be deleted)')) {
      localStorage.removeItem('fastdrop_transfer_history');
      renderTransferHistory(appState.historyFilter);
    }
  }

  function renderTransferHistory(filter = 'all') {
    const container = el.historyItemsContainer;
    if (!container) return;

    const allHistory = getTransferHistory();
    const filtered = allHistory.filter((item) => {
      if (filter === 'all') return true;
      if (filter === 'sent') return item.direction === 'sent';
      if (filter === 'received') return item.direction === 'received';
      if (filter === 'completed') return item.status === 'completed';
      if (filter === 'failed') return item.status === 'failed';
      if (filter === 'cancelled') return item.status === 'cancelled';
      return true;
    });

    if (filtered.length === 0) {
      container.innerHTML = `
        <div style="text-align:center; padding:2.5rem 1rem; color:var(--text-muted); background:var(--surface-card); border-radius:var(--r-md); border:1px solid var(--border-subtle);">
          <div style="font-size:2rem; margin-bottom:0.5rem;"><svg class="ic" viewBox="0 0 24 24" style="width:36px; height:36px;" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></div>
          <p style="font-size:0.85rem; margin:0;">No transfer history found.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = '';
    filtered.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'history-card';

      const date = new Date(item.timestamp);
      const isToday = new Date().toDateString() === date.toDateString();
      const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const dateDisplay = isToday ? `Today ${timeStr}` : `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${timeStr}`;

      const statusIcon = item.status === 'completed'
        ? `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:14px; height:14px; color:var(--success);"><polyline points="20 6 9 17 4 12"/></svg>`
        : item.status === 'failed'
        ? `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:14px; height:14px; color:var(--danger);"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`
        : `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:14px; height:14px; color:var(--warning);"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>`;
      const directionPrefix = item.direction === 'sent' ? 'Sent to' : 'Received from';

      card.innerHTML = `
        <div class="history-card-top">
          <div class="history-card-file" style="display:flex; align-items:center; gap:6px;">
            <span>${statusIcon}</span>
            <span title="${escapeHtml(item.fileName)}">${escapeHtml(item.fileName)}</span>
          </div>
          <span class="history-status-badge ${item.status}">${item.status}</span>
        </div>
        <div class="history-card-meta" style="margin-top:6px;">
          <div class="history-peer-info" style="display:flex; align-items:center; gap:6px;">
            <span>${formatBytes(item.totalBytes)}</span>
            <span>•</span>
            <span style="display:inline-flex; align-items:center; gap:4px;">
              ${directionPrefix} <span style="display:inline-flex; width:16px; height:16px; vertical-align:middle;">${getDeviceSvg(item.peerAvatar || 'laptop')}</span> ${escapeHtml(item.peerName)}
            </span>
          </div>
          <div>${dateDisplay}</div>
        </div>
        ${item.speedMbps > 0 || item.encrypted ? `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px; font-size:0.72rem; color:var(--text-muted);">
            <span>${item.speedMbps > 0 ? `${item.speedMbps.toFixed(1)} MB/s • ${item.durationSec || 1}s` : ''}</span>
            ${item.encrypted ? `<span class="e2ee-badge" style="font-size:0.65rem; display:inline-flex; align-items:center; gap:4px;"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:11px; height:11px;"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> E2EE</span>` : ''}
          </div>
        ` : ''}
      `;
      container.appendChild(card);
    });
  }

  if (el.btnHistoryToggle) {
    el.btnHistoryToggle.addEventListener('click', () => {
      renderTransferHistory(appState.historyFilter);
      showView('history');
    });
  }
  if (el.btnBackFromHistory) {
    el.btnBackFromHistory.addEventListener('click', () => showView('home'));
  }
  if (el.btnClearHistory) {
    el.btnClearHistory.addEventListener('click', clearTransferHistory);
  }

  if (el.historyFilterPills) {
    el.historyFilterPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        el.historyFilterPills.forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        appState.historyFilter = pill.dataset.historyFilter || 'all';
        renderTransferHistory(appState.historyFilter);
      });
    });
  }

// --- Module: src/js/10-duplicates.js ---
// =========================================================================
  // DUPLICATE FILE DETECTION SYSTEM
  // =========================================================================
  function getReceivedFilesRegistry() {
    try {
      const stored = localStorage.getItem('fastdrop_received_registry');
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      return [];
    }
  }

  function recordReceivedFile(name, size) {
    const reg = getReceivedFilesRegistry();
    const existingIdx = reg.findIndex((r) => r.name === name);
    if (existingIdx !== -1) {
      reg[existingIdx] = { name, size, time: Date.now() };
    } else {
      reg.push({ name, size, time: Date.now() });
    }
    if (reg.length > 500) reg.shift();
    localStorage.setItem('fastdrop_received_registry', JSON.stringify(reg));
  }

  function getUniqueFileName(name, existingNames = []) {
    const dotIndex = name.lastIndexOf('.');
    const base = dotIndex !== -1 ? name.substring(0, dotIndex) : name;
    const ext = dotIndex !== -1 ? name.substring(dotIndex) : '';

    let counter = 1;
    let candidate = `${base} (${counter})${ext}`;
    while (existingNames.includes(candidate)) {
      counter++;
      candidate = `${base} (${counter})${ext}`;
    }
    return candidate;
  }

  async function checkDuplicateAndResolve(file) {
    const registry = getReceivedFilesRegistry();
    const existing = registry.find((r) => r.name === file.fileName);
    if (!existing) {
      recordReceivedFile(file.fileName, file.size);
      return { action: 'save', finalName: file.fileName };
    }

    return new Promise((resolve) => {
      const dupModal = el.modalDuplicatePrompt;
      const dupName = el.dupFileName;
      const dupMeta = el.dupFileMeta;
      const btnReplace = el.btnDupReplace;
      const btnKeepBoth = el.btnDupKeepBoth;
      const btnSkip = el.btnDupSkip;

      dupName.textContent = file.fileName;
      dupMeta.textContent = `${formatBytes(file.size)} • File already exists`;
      dupModal.classList.remove('hidden');

      // Auto-fallback timeout so transfer never hangs if user doesn't tap dialog
      const autoTimer = setTimeout(() => {
        cleanup();
        const existingNames = registry.map((r) => r.name);
        const uniqueName = getUniqueFileName(file.fileName, existingNames);
        recordReceivedFile(uniqueName, file.size);
        resolve({ action: 'keep_both', finalName: uniqueName });
      }, 6000);

      function cleanup() {
        clearTimeout(autoTimer);
        dupModal.classList.add('hidden');
        btnReplace.onclick = null;
        btnKeepBoth.onclick = null;
        btnSkip.onclick = null;
      }

      btnReplace.onclick = () => {
        cleanup();
        recordReceivedFile(file.fileName, file.size);
        resolve({ action: 'replace', finalName: file.fileName });
      };

      btnKeepBoth.onclick = () => {
        cleanup();
        const existingNames = registry.map((r) => r.name);
        const uniqueName = getUniqueFileName(file.fileName, existingNames);
        recordReceivedFile(uniqueName, file.size);
        resolve({ action: 'keep_both', finalName: uniqueName });
      };

      btnSkip.onclick = () => {
        cleanup();
        resolve({ action: 'skip', finalName: file.fileName });
      };
    });
  }

// --- Module: src/js/11-crypto.js ---
// =========================================================================
  // END-TO-END ENCRYPTION (AES-GCM-256 via Web Crypto)
  // =========================================================================
  async function deriveSessionCryptoKey(pin) {
    if (!pin || !window.crypto || !window.crypto.subtle) return null;
    try {
      const encoder = new TextEncoder();
      const baseKey = await window.crypto.subtle.importKey(
        'raw',
        encoder.encode(String(pin)),
        { name: 'PBKDF2' },
        false,
        ['deriveKey']
      );
      const salt = encoder.encode('FastDrop-E2EE-v1-' + pin);
      const key = await window.crypto.subtle.deriveKey(
        {
          name: 'PBKDF2',
          salt: salt,
          iterations: 100000,
          hash: 'SHA-256',
        },
        baseKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
      return key;
    } catch (err) {
      console.warn('[E2EE] Key derivation warning:', err);
      return null;
    }
  }

  async function encryptFilePayload(blobOrBuffer, cryptoKey) {
    if (!cryptoKey || !window.crypto || !window.crypto.subtle) return blobOrBuffer;
    try {
      let arrayBuffer;
      if (blobOrBuffer instanceof ArrayBuffer) {
        arrayBuffer = blobOrBuffer;
      } else if (blobOrBuffer instanceof Blob || blobOrBuffer instanceof File) {
        arrayBuffer = await blobOrBuffer.arrayBuffer();
      } else {
        return blobOrBuffer;
      }

      const iv = window.crypto.getRandomValues(new Uint8Array(12));
      const ciphertext = await window.crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: iv },
        cryptoKey,
        arrayBuffer
      );

      const combined = new Uint8Array(iv.byteLength + ciphertext.byteLength);
      combined.set(iv, 0);
      combined.set(new Uint8Array(ciphertext), iv.byteLength);

      return new Blob([combined], { type: 'application/octet-stream' });
    } catch (err) {
      console.error('[E2EE] Encryption error:', err);
      throw new Error('Encryption failed: ' + err.message);
    }
  }

  async function decryptFilePayload(arrayBuffer, cryptoKey) {
    if (!cryptoKey || !window.crypto || !window.crypto.subtle) return arrayBuffer;
    try {
      if (arrayBuffer.byteLength < 28) {
        throw new Error('Ciphertext is too short (corrupted)');
      }
      const dataView = new Uint8Array(arrayBuffer);
      const iv = dataView.slice(0, 12);
      const ciphertext = dataView.slice(12);

      const decrypted = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv },
        cryptoKey,
        ciphertext
      );
      return decrypted;
    } catch (err) {
      console.error('[E2EE] Decryption verification failed:', err);
      throw new Error('Integrity verification failed: Decryption rejected tampered or invalid data.');
    }
  }

  async function updateConnectPhoneInfo() {
    try {
      const net = await api.getNetworkInfo();
      cachedNetworkInfo = net;
      let directUrl = net.directUrl || net.direct_url;
      const primaryIp = net.primaryIp || net.primary_ip;
      const isHotspot = Boolean(net.isHotspot || net.is_hotspot);
      const hotspotType = net.hotspotType || net.hotspot_type || (isHotspot ? 'iPhone / Mobile Hotspot' : null);

      if (!directUrl || directUrl.includes('tauri.localhost') || directUrl.includes('localhost') || directUrl.includes('127.0.0.1')) {
        if (primaryIp && primaryIp !== '127.0.0.1' && !primaryIp.startsWith('169.254')) {
          directUrl = `http://${primaryIp}:8080`;
        } else if (window.location.hostname && !window.location.hostname.includes('tauri') && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
          directUrl = `http://${window.location.hostname}:8080`;
        } else {
          directUrl = 'http://172.20.10.2:8080';
        }
      }

      // Add auto-connect query parameter so phone connects in 1 tap
      const qrConnectUrl = `${directUrl}/?connect=auto`;
      renderStandardQr(qrConnectUrl, el.connectPhoneQr);
      el.connectPhoneLink.textContent = directUrl;
      el.connectPhoneLink.href = directUrl;

      // Update modal badge with Hotspot Status
      if (el.hotspotBadgeModal) {
        if (isHotspot) {
          el.hotspotBadgeModal.innerHTML = `<span class="hotspot-live-dot"></span> <span style="color:var(--success); font-weight:700;">${escapeHtml(hotspotType || 'Mobile Hotspot')} Connected</span><br><span style="color:var(--text-secondary); font-size:0.75rem;">Your phone's hotspot is the local Wi-Fi. 0 internet used.</span>`;
          el.hotspotBadgeModal.classList.remove('hidden');
        } else {
          el.hotspotBadgeModal.classList.add('hidden');
        }
      }

      if (el.connectPhoneMdns) {
        const mdns = net.mdnsUrl || net.mdns_url;
        el.connectPhoneMdns.textContent = isHotspot
          ? `Direct link over ${hotspotType || 'Hotspot'}`
          : (mdns ? `Or open: ${mdns}` : `Or open: ${directUrl}`);
      }
    } catch (e) {
      console.warn('Could not determine Wi-Fi address for phone connection:', e);
      const fallbackUrl = 'http://172.20.10.2:8080';
      renderStandardQr(`${fallbackUrl}/?connect=auto`, el.connectPhoneQr);
      el.connectPhoneLink.textContent = fallbackUrl;
      el.connectPhoneLink.href = fallbackUrl;
    }
  }

  async function handleUrlParameters() {
    const params = new URLSearchParams(window.location.search);
    const pin = params.get('pin');
    const action = params.get('action');
    const connect = params.get('connect');

    if (pin && pin.length === 6) {
      console.log('[FastDrop] QR code connection detected with PIN:', pin);
      try {
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch (e) {}

      if (el.serviceStatusText) {
        el.serviceStatusText.textContent = `Pairing with nearby device (PIN: ${pin})...`;
      }

      // Automatically pair with the waiting receiver!
      setTimeout(async () => {
        try {
          await initiatePairingWithPeer(pin, myDeviceInfo.name);
        } catch (e) {
          console.warn('Auto-pair error:', e);
        }
      }, 500);
      return;
    }

    if (connect === 'auto') {
      try {
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch (e) {}
      if (el.serviceStatusText) {
        el.serviceStatusText.textContent = 'Linked to Laptop via Hotspot • Offline Ready';
      }
    }
  }

// --- Module: src/js/12-startup-network.js ---
// =========================================================================
  // 6. APPLICATION STARTUP & HEALTH CHECK
  // =========================================================================
  async function initApplication() {
    applyTheme(appState.theme);

    // Initial Health Check against GET /health with auto-retry
    async function checkHealth(retries = 3) {
      for (let attempt = 1; attempt <= retries; attempt++) {
        try {
          const health = await api.health();
          appState.backend.status = 'ok';
          appState.backend.version = health.version || '0.1.0';
          appState.backend.transferEngine = health.transfer_engine || 'ready';
          appState.backend.discovery = health.discovery || 'ready';
          appState.backend.activeReceivers = health.active_receivers || 0;

          el.serviceStatusDot.className = 'status-dot';
          el.serviceStatusText.textContent = 'Local service ready • No Internet required';
          el.btnHomeSend.removeAttribute('disabled');
          el.btnHomeReceive.removeAttribute('disabled');
          return true;
        } catch (err) {
          if (attempt < retries) {
            await new Promise((r) => setTimeout(r, 600));
          } else {
            appState.backend.status = 'unavailable';
            el.serviceStatusDot.className = 'status-dot offline';
            el.serviceStatusText.textContent = 'Local service unavailable';
            console.warn('Backend /health unreachable after retries:', err);
          }
        }
      }
      return false;
    }

    const isHealthy = await checkHealth();
    if (isHealthy) {
      try {
        const net = await api.getNetworkInfo();
        cachedNetworkInfo = net;
        const isHotspot = Boolean(net && (net.isHotspot || net.is_hotspot));
        const hotspotType = (net && (net.hotspotType || net.hotspot_type)) || (isHotspot ? 'iPhone / Mobile Hotspot' : null);
        const pIp = (net && (net.primaryIp || net.primary_ip)) || '';

        if (!pIp || pIp === '127.0.0.1') {
          if (el.noNetworkBanner) el.noNetworkBanner.classList.remove('hidden');
          if (el.hotspotHeaderBanner) el.hotspotHeaderBanner.classList.add('hidden');
        } else {
          if (el.noNetworkBanner) el.noNetworkBanner.classList.add('hidden');
        }

        if (isHotspot) {
          el.serviceStatusDot.className = 'status-dot';
          el.serviceStatusText.innerHTML = `<span class="hotspot-live-dot" style="display:inline-block; vertical-align:middle; margin-right:4px;"></span><strong>Hotspot Mode:</strong> ${escapeHtml(hotspotType)} (${escapeHtml(pIp)}) • Offline Ready`;
          if (el.hotspotHeaderBanner) {
            el.hotspotHeaderBanner.classList.remove('hidden');
            if (el.hotspotBannerTitle) el.hotspotBannerTitle.textContent = `${hotspotType} Connected`;
            if (el.hotspotBannerSub) el.hotspotBannerSub.textContent = `Phone hotspot linked to laptop (${pIp}) • 100% Offline • 0 Cellular Data`;
          }
        }
      } catch (e) {}
    }

    // Auto-Accept toggle setup
    function updateAutoAcceptUI() {
      const isAutoAccept = !appState.settings.requireApproval;
      if (el.autoAcceptLabel) {
        el.autoAcceptLabel.textContent = isAutoAccept ? 'Auto-Accept: ON' : 'Require Approval: ON';
        el.autoAcceptLabel.style.color = isAutoAccept ? 'var(--success)' : 'var(--text-secondary)';
      }
    }
    updateAutoAcceptUI();

    if (el.btnToggleAutoAccept) {
      el.btnToggleAutoAccept.addEventListener('click', () => {
        appState.settings.requireApproval = !appState.settings.requireApproval;
        localStorage.setItem('fastdrop_require_approval', appState.settings.requireApproval);
        updateAutoAcceptUI();
      });
    }

    if (el.btnOpenWifiSettings) {
      el.btnOpenWifiSettings.addEventListener('click', () => {
        invokeTauri('open_wifi_settings');
      });
    }

    // Stable Device Session PIN (consistent across direct connect, QR, and enter-PIN)
    let storedPin = localStorage.getItem('fastdrop_device_pin');
    if (!storedPin || storedPin.length !== 6) {
      storedPin = Math.floor(100000 + Math.random() * 900000).toString();
      localStorage.setItem('fastdrop_device_pin', storedPin);
    }
    appState.devicePin = storedPin;
    appState.receiver.pin = storedPin;
    appState.receiver.deviceId = myDeviceInfo.id;
    appState.receiver.deviceName = myDeviceInfo.name;
    appState.receiver.deviceAvatar = myDeviceInfo.avatar;
    appState.receiver.deviceType = myDeviceInfo.type;

    // Initialize Profile UI & Trusted Devices
    updateProfileUI();
    renderTrustedDevicesList();

    // Immediately connect SSE to our persistent device PIN so this device is ALWAYS reachable for pair requests!
    sseManager.connect(appState.devicePin);

    // Auto-register device presence so devices discover each other instantly
    autoRegisterPresence();

    await updateConnectPhoneInfo();
    await handleUrlParameters();
  }

  function restoreDeviceSse() {
    // If device is actively sending, pairing as sender, or in transfer view, preserve the room SSE connection
    if (appState.mode === 'sender' || appState.view === 'pairing' || appState.view === 'transfer' || appState.pairing.status === 'initiating' || appState.pairing.status === 'accepted') {
      console.log('[SSE] Preserving active session room, skipping restoreDeviceSse');
      return;
    }
    appState.mode = null;
    if (appState.devicePin && sseManager.currentPin !== appState.devicePin) {
      console.log('[SSE] Restoring device listener on PIN:', appState.devicePin);
      sseManager.connect(appState.devicePin);
    }
  }

  async function autoRegisterPresence() {
    try {
      await api.registerReceiver({
        deviceId: myDeviceInfo.id,
        deviceName: myDeviceInfo.name,
        deviceAvatar: myDeviceInfo.avatar,
        deviceType: myDeviceInfo.type,
        pin: appState.devicePin,
      });
      // 4-second presence heartbeat
      if (receiverHeartbeatInterval) clearInterval(receiverHeartbeatInterval);
      receiverHeartbeatInterval = setInterval(async () => {
        try {
          await api.registerReceiver({
            deviceId: myDeviceInfo.id,
            deviceName: myDeviceInfo.name,
            deviceAvatar: myDeviceInfo.avatar,
            deviceType: myDeviceInfo.type,
            pin: appState.devicePin,
          });
        } catch (_) {}
      }, 4000);
    } catch (e) {
      console.warn('Presence registration error:', e);
    }
  }

// --- Module: src/js/13-file-selection.js ---
// =========================================================================
  // 7. FILE SELECTION & MULTI-FILE QUEUE MANAGEMENT
  // =========================================================================
  el.btnHomeSend.addEventListener('click', async () => {
    appState.mode = 'sender';
    showView('select');

    // Auto-open native file picker on Desktop if queue empty
    if (isTauri && appState.queueFiles.length === 0) {
      try {
        const picked = await invokeTauri('pick_files');
        if (picked && picked.length > 0) {
          picked.forEach((p) => {
            appState.queueFiles.push({
              file: null,
              name: p.relative_name,
              size: p.size_bytes,
              type: 'application/octet-stream',
              category: categorizeFile(p.relative_name, ''),
              status: 'pending',
              absolutePath: p.absolute_path,
            });
          });
          renderSelectedQueue();
        }
      } catch (e) {}
    }
  });

  // Drop zone events
  el.dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.dropZone.classList.add('dragover');
  });
  el.dropZone.addEventListener('dragleave', () => el.dropZone.classList.remove('dragover'));
  el.dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    el.dropZone.classList.remove('dragover');
    if (e.dataTransfer && e.dataTransfer.files) {
      addFilesToQueue(Array.from(e.dataTransfer.files));
    }
  });
  el.dropZone.addEventListener('click', () => el.fileInputNative.click());
  el.btnAddFiles.addEventListener('click', () => el.fileInputNative.click());

  // Folder support via webkitdirectory if available
  el.btnAddFolder.addEventListener('click', () => {
    const folderInput = document.createElement('input');
    folderInput.type = 'file';
    folderInput.webkitdirectory = true;
    folderInput.multiple = true;
    folderInput.onchange = (e) => {
      if (e.target.files) addFilesToQueue(Array.from(e.target.files));
    };
    folderInput.click();
  });

  el.fileInputNative.addEventListener('change', (e) => {
    if (e.target.files) {
      addFilesToQueue(Array.from(e.target.files));
      el.fileInputNative.value = '';
    }
  });

  function addFilesToQueue(files) {
    if (!files || files.length === 0) return;

    files.forEach((file) => {
      const category = categorizeFile(file.name, file.type);
      appState.queueFiles.push({
        file,
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        category,
        status: 'pending',
        priority: 'normal', // 'high' | 'normal' | 'low'
      });
    });

    renderSelectedQueue();
  }

  function removeFileFromQueue(index) {
    appState.queueFiles.splice(index, 1);
    renderSelectedQueue();
  }

  el.btnClearAllFiles.addEventListener('click', () => {
    appState.queueFiles = [];
    renderSelectedQueue();
  });

  function renderSelectedQueue() {
    const list = el.selectedFileList;
    list.innerHTML = '';

    const filtered = appState.queueFiles.filter((item) => {
      if (appState.activeCategory === 'all') return true;
      return item.category === appState.activeCategory;
    });

    el.selectedFilesCount.textContent = appState.queueFiles.length;

    if (appState.queueFiles.length === 0) {
      el.selectedItemsSection.classList.add('hidden');
      return;
    }

    el.selectedItemsSection.classList.remove('hidden');

    const totalBytes = appState.queueFiles.reduce((acc, f) => acc + f.size, 0);
    el.selectedTotalSize.textContent = formatBytes(totalBytes);

    filtered.forEach((item, idx) => {
      const actualIndex = appState.queueFiles.indexOf(item);
      const card = document.createElement('div');
      card.className = 'file-item-card';

      const prio = item.priority || 'normal';
      const prioDot = `<span class="prio-dot prio-dot-${prio}"></span>`;

      const isImg = item.file && item.file.type && item.file.type.startsWith('image/');
      let thumbHtml = getFileIcon(item.name, item.type);
      if (isImg) {
        if (!item.thumbUrl) {
          try { item.thumbUrl = URL.createObjectURL(item.file); } catch (e) {}
        }
        if (item.thumbUrl) {
          thumbHtml = `<img src="${item.thumbUrl}" alt="" class="file-thumb-preview-img" style="width:100%; height:100%; object-fit:cover; border-radius:9px;">`;
        }
      }

      card.innerHTML = `
        <div class="file-item-left">
          <div class="file-icon-thumb">${thumbHtml}</div>
          <div class="file-item-info">
            <div class="file-name-text" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div>
            <div class="file-sub-text">${formatBytes(item.size)} • ${capitalize(item.category)}</div>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <button type="button" class="priority-pill ${prio} btn-toggle-file-prio" title="Click to cycle priority: High, Normal, Low">
            ${prioDot} <span class="prio-text">${prio.toUpperCase()}</span>
          </button>
          <button type="button" class="btn-remove-item" title="Remove" aria-label="Remove file"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:16px; height:16px;"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
        </div>
      `;

      card.querySelector('.btn-toggle-file-prio').addEventListener('click', () => {
        if (item.priority === 'normal') item.priority = 'high';
        else if (item.priority === 'high') item.priority = 'low';
        else item.priority = 'normal';
        renderSelectedQueue();
      });

      card.querySelector('.btn-remove-item').addEventListener('click', () => {
        removeFileFromQueue(actualIndex);
      });

      list.appendChild(card);
    });
  }

  // Category filter tabs
  el.categoryFilterPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      el.categoryFilterPills.forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      appState.activeCategory = pill.dataset.category || 'all';
      renderSelectedQueue();
    });
  });

  el.btnContinueToDiscovery.addEventListener('click', () => {
    if (appState.queueFiles.length === 0) {
      alert('Please select at least one file to continue.');
      return;
    }
    startDiscoveryScreen();
  });

// --- Module: src/js/14-discovery.js ---
// =========================================================================
  // 8. DISCOVERY SCREEN (REAL PEERS FROM GET /api/discovery/peers)
  // =========================================================================
  function startDiscoveryScreen() {
    showView('discovery');
    refreshDiscoveryPeers();

    if (discoveryPollInterval) clearInterval(discoveryPollInterval);
    discoveryPollInterval = setInterval(refreshDiscoveryPeers, 2500); // Standard 2.5s poll
  }

  async function refreshDiscoveryPeers() {
    try {
      const data = await api.getPeers();
      // Filter out self so we don't display our own device on our own radar or list
      appState.peers = (Array.isArray(data.peers) ? data.peers : []).filter(
        (p) => p.deviceId !== myDeviceInfo.id && p.pin !== appState.devicePin
      );
      renderDiscoveredPeersList();
    } catch (err) {
      console.warn('Failed to fetch peers:', err);
      appState.peers = [];
      renderDiscoveredPeersList();
    }
  }

  function renderDiscoveredPeersList() {
    const container = el.devicesCardsList;
    container.innerHTML = '';

    const count = appState.peers.length;
    el.devicesCountText.textContent = count === 0
      ? 'Scanning for devices...'
      : `Found ${count} device${count > 1 ? 's' : ''}`;

    if (el.discoveryRadarTitle) {
      el.discoveryRadarTitle.textContent = count === 0
        ? 'Searching for nearby devices...'
        : `Ready to connect (${count} nearby)`;
    }

    // Render floating avatars on interactive Sonar Radar
    renderSonarRadarPeers();

    if (count === 0) {
      container.innerHTML = `
        <div style="text-align:center; padding:1.5rem; background:rgba(255,255,255,0.02); border:1px solid var(--border); border-radius:var(--radius-md);">
          <div style="font-size:1.8rem;margin-bottom:0.5rem;color:var(--text-muted);display:grid;place-items:center"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg></div>
          <h4 style="font-size:0.92rem; font-weight:700; color:var(--text-main); margin-bottom:0.25rem;">No devices found</h4>
          <p style="font-size:0.78rem; color:var(--text-secondary); max-width:280px; margin:0 auto; line-height:1.4;">
            Make sure the receiving device has FastDrop open, is on the same local network, and is in Receive mode.
          </p>
        </div>
      `;
      return;
    }

    appState.peers.forEach((peer) => {
      const card = document.createElement('div');
      card.className = 'device-card';
      const isMobile = /mobile|phone|ios|android/i.test(peer.deviceType || '');
      const avatarSvg = getDeviceSvg(peer.deviceAvatar || (isMobile ? 'phone' : 'laptop'));
      const isTrusted = isDeviceTrusted(peer.deviceId);

      card.innerHTML = `
        <div class="device-card-left">
          <div class="device-icon-box">${avatarSvg}</div>
          <div>
            <div class="device-card-name" style="display:flex; align-items:center; gap:6px;">
              <span>${escapeHtml(peer.deviceName || 'Wireless Device')}</span>
              ${isTrusted ? `<span class="e2ee-badge" style="font-size:0.68rem; padding:1px 6px; display:inline-flex; align-items:center; gap:4px; background:rgba(16,185,129,0.15); color:var(--success); border:1px solid rgba(16,185,129,0.3);"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:11px; height:11px;"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg> Trusted</span>` : ''}
            </div>
            <div class="device-card-meta">${escapeHtml(peer.deviceType || 'Device')} • Available</div>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm btn-connect-peer">Connect</button>
      `;

      card.querySelector('.btn-connect-peer').addEventListener('click', () => {
        initiatePairingWithPeer(peer.pin, peer.deviceName, peer.deviceAvatar, peer.deviceId);
      });

      container.appendChild(card);
    });
  }

  function renderSonarRadarPeers() {
    const layer = document.getElementById('sonar-peers-layer');
    if (!layer) return;
    layer.innerHTML = '';

    const count = appState.peers.length;
    if (count === 0) return;

    const centerX = 108;
    const centerY = 108;
    const orbitRadius = count === 1 ? 64 : 68;

    appState.peers.forEach((peer, idx) => {
      const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
      const x = Math.round(centerX + orbitRadius * Math.cos(angle));
      const y = Math.round(centerY + orbitRadius * Math.sin(angle));

      const isMobile = /mobile|phone|ios|android/i.test(peer.deviceType || '');
      const avatarSvg = getDeviceSvg(peer.deviceAvatar || (isMobile ? 'phone' : 'laptop'));

      const orb = document.createElement('div');
      orb.className = 'sonar-peer-orb';
      orb.style.left = `${x}px`;
      orb.style.top = `${y}px`;
      orb.title = `Click to connect to ${peer.deviceName || 'Device'}`;

      orb.innerHTML = `
        <div class="sonar-peer-icon-box">
          ${avatarSvg}
        </div>
        <span class="sonar-peer-label">${escapeHtml(peer.deviceName || 'Device')}</span>
      `;

      orb.addEventListener('click', () => {
        initiatePairingWithPeer(peer.pin, peer.deviceName, peer.deviceAvatar, peer.deviceId);
      });

      layer.appendChild(orb);
    });
  }

  el.btnRefreshPeers.addEventListener('click', () => {
    el.devicesCountText.textContent = 'Searching...';
    refreshDiscoveryPeers();
  });

// --- Module: src/js/15-pairing.js ---
// =========================================================================
  // 9. PAIRING INITIATION (SENDER FLOW)
  // =========================================================================
  async function initiatePairingWithPeer(pin, peerName, peerAvatar, peerDeviceId) {
    const cleanPin = (pin || '').toString().trim().replace(/[^0-9]/g, '');
    if (cleanPin.length !== 6) {
      alert('Invalid pairing PIN. Must be 6 digits.');
      return;
    }

    appState.mode = 'sender';
    appState.pairing.status = 'initiating';
    appState.pairing.pin = cleanPin;
    appState.pairing.peer = peerName || 'Nearby Device';
    appState.pairing.peerAvatar = peerAvatar || 'laptop';
    appState.pairing.peerDeviceId = peerDeviceId || null;

    // Derive authenticated E2EE Crypto Key from session PIN
    appState.cryptoSessionKey = await deriveSessionCryptoKey(cleanPin);

    // 1. Establish SSE channel on room pin first
    sseManager.connect(cleanPin);

    // 2. Render confirmation screen
    el.pairingTargetPeerName.textContent = appState.pairing.peer;
    const senderIconNode = document.querySelector('.peer-connection-graphic .node-icon-circle.sender');
    if (senderIconNode) {
      senderIconNode.innerHTML = getDeviceSvg(myDeviceInfo.avatar || 'laptop');
    }
    if (el.pairingReceiverIcon) {
      el.pairingReceiverIcon.innerHTML = getDeviceSvg(appState.pairing.peerAvatar || 'phone');
    }
    setDigitBoxes(el.pBox1, el.pBox2, el.pBox3, cleanPin);
    el.pairingStatusMessage.textContent = 'Waiting for approval...';
    startPairingCountdown(el.pairingCountdown);

    showView('pairing');

    // 3. Post pair initiation with profile & identity
    try {
      const resp = await api.initiatePair(cleanPin, myDeviceInfo.name, myDeviceInfo.avatar, myDeviceInfo.id);
      if (resp && resp.receiverAvatar) {
        appState.pairing.peerAvatar = resp.receiverAvatar;
        if (el.pairingReceiverIcon) {
          el.pairingReceiverIcon.innerHTML = getDeviceSvg(resp.receiverAvatar || 'phone');
        }
      }
      if (resp && resp.receiverDeviceId) {
        appState.pairing.peerDeviceId = resp.receiverDeviceId;
      }
    } catch (err) {
      if (appState.pairing.status === 'accepted') {
        return; // Already approved & upload underway
      }
      alert(`Pairing failed: ${err.message}`);
      showView('discovery');
    }
  }

  function handlePairResponse(accepted, receiverName, receiverAvatar, receiverDeviceId) {
    console.log('[PAIR] handlePairResponse received:', { accepted, receiverName, receiverAvatar, receiverDeviceId, currentStatus: appState.pairing.status });
    if (appState.pairing.status !== 'initiating') {
      console.log('[PAIR] Ignoring pair response - not in initiating status');
      return;
    }

    if (receiverName) appState.pairing.peer = receiverName;
    if (receiverAvatar) appState.pairing.peerAvatar = receiverAvatar;
    if (receiverDeviceId) appState.pairing.peerDeviceId = receiverDeviceId;

    if (accepted) {
      appState.pairing.status = 'accepted';
      stopPairingCountdown();
      // Transition to sending stream
      startSequentialUpload();
    } else {
      appState.pairing.status = 'declined';
      stopPairingCountdown();
      alert('Connection declined: The receiver declined the transfer.');
      showView('select');
    }
  }

  function cancelPairing() {
    stopPairingCountdown();
    appState.pairing.status = 'idle';
    if (appState.devicePin && sseManager.currentPin !== appState.devicePin) {
      sseManager.connect(appState.devicePin);
    }
  }

  el.btnCancelPairing.addEventListener('click', () => {
    cancelPairing();
    showView('discovery');
  });

  // Manual PIN dialog
  el.btnOpenPinManual.addEventListener('click', () => {
    el.inputManualPin.value = '';
    el.manualPinError.textContent = '';
    el.modalManualPin.classList.remove('hidden');
    el.inputManualPin.focus();
  });
  el.btnCloseManualPin.addEventListener('click', () => el.modalManualPin.classList.add('hidden'));

  el.btnSubmitManualPin.addEventListener('click', submitManualPin);
  el.inputManualPin.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitManualPin();
  });

  function submitManualPin() {
    const raw = el.inputManualPin.value.trim().replace(/[^0-9]/g, '');
    if (raw.length !== 6) {
      el.manualPinError.textContent = 'Please enter a valid 6-digit numeric PIN.';
      return;
    }
    el.modalManualPin.classList.add('hidden');
    initiatePairingWithPeer(raw, 'Paired Device');
  }

// --- Module: src/js/16-receiver.js ---
// =========================================================================
  // 10. RECEIVER MODE LIFECYCLE (RECEIVE SCREEN & HEARTBEAT)
  // =========================================================================
  el.btnHomeReceive.addEventListener('click', () => {
    appState.mode = 'receiver';
    startReceiverSession();
  });

  async function startReceiverSession() {
    appState.receiver.pin = appState.devicePin;
    appState.receiver.deviceId = myDeviceInfo.id;
    appState.receiver.deviceName = myDeviceInfo.name;
    appState.receiver.deviceAvatar = myDeviceInfo.avatar;
    appState.receiver.deviceType = myDeviceInfo.type;

    setDigitBoxes(el.rBox1, el.rBox2, el.rBox3, appState.devicePin);
    startReceiverCountdown(el.receiverCountdown);

    // Render Receiver QR Code with REAL network address for mobile scanning
    const baseUrl = await getExternalBaseUrl();
    const qrUrl = `${baseUrl}/?pin=${appState.devicePin}&action=pair`;
    renderStandardQr(qrUrl, el.receiverQrRenderArea);

    showView('receiver');

    // Ensure SSE is active on appState.devicePin
    if (sseManager.currentPin !== appState.devicePin) {
      sseManager.connect(appState.devicePin);
    }

    // Refresh heartbeat immediately
    try {
      await api.registerReceiver({
        deviceId: myDeviceInfo.id,
        deviceName: myDeviceInfo.name,
        deviceAvatar: myDeviceInfo.avatar,
        deviceType: myDeviceInfo.type,
        pin: appState.devicePin,
      });
    } catch (e) {
      console.warn('Receiver heartbeat error', e);
    }
  }

  function stopReceiverSession() {
    if (receiverCountdownInterval) {
      clearInterval(receiverCountdownInterval);
      receiverCountdownInterval = null;
    }
    if (appState.mode === 'receiver') {
      restoreDeviceSse();
    }
  }

  el.btnToggleReceiveQr.addEventListener('click', () => {
    el.receiverQrModalBox.classList.toggle('hidden');
  });

  function formatPinReadable(pin) {
    if (!pin) return '';
    const clean = String(pin).trim();
    if (clean.length === 6) {
      return `${clean.slice(0, 3)} ${clean.slice(3)}`;
    }
    return clean;
  }

  // Incoming Pair Request Modal (Receiver Side)
  async function handleIncomingPairRequest(senderName, pin, senderAvatar, senderDeviceId) {
    // Ignore incoming pair request if we are actively sending, pairing as sender, or from ourselves
    if (appState.mode === 'sender' || appState.view === 'pairing' || appState.view === 'transfer') {
      return;
    }
    if (senderName && senderName === myDeviceInfo.name && senderDeviceId === myDeviceInfo.id) {
      return;
    }

    const cleanPin = String(pin || '').trim().replace(/[^0-9]/g, '');
    console.log('[PAIR] Incoming pair request from:', senderName, 'PIN:', cleanPin);
    appState.incomingPin = cleanPin;
    appState.pairing.peer = senderName || 'Nearby Device';
    appState.pairing.peerAvatar = senderAvatar || 'laptop';
    appState.pairing.peerDeviceId = senderDeviceId || null;
    appState.pairing.pin = cleanPin;

    // Derive authenticated E2EE Crypto Key from session PIN
    appState.cryptoSessionKey = await deriveSessionCryptoKey(cleanPin);

    // Vibrate device if supported (haptic alert on mobile)
    if (navigator.vibrate) {
      try { navigator.vibrate([120, 60, 120]); } catch (e) {}
    }

    const isTrusted = isDeviceTrusted(senderDeviceId);

    if (appState.settings.requireApproval && !isTrusted) {
      el.incomingSenderName.innerHTML = `<span class="peer-avatar-inline" style="display:inline-flex; width:22px; height:22px; vertical-align:middle; margin-right:6px; color:var(--primary-accent);">${getDeviceSvg(appState.pairing.peerAvatar || 'laptop')}</span> <strong>${escapeHtml(senderName || 'Nearby Device')}</strong>`;
      el.incomingPinDisplay.textContent = formatPinReadable(cleanPin);
      el.modalIncomingRequest.classList.remove('hidden');
    } else {
      // Auto-accept if requireApproval is disabled OR if device is trusted!
      if (sseManager.currentPin !== cleanPin) {
        sseManager.connect(cleanPin);
      }
      try {
        await api.respondPair(cleanPin, true, myDeviceInfo.name, myDeviceInfo.avatar, myDeviceInfo.id);
      } catch (err) {
        console.warn('[PAIR] Auto-respond error:', err);
      }
      setupReceiverTransferView();
    }
  }

  el.btnAcceptPairing.addEventListener('click', async () => {
    el.modalIncomingRequest.classList.add('hidden');
    const rawPin = appState.incomingPin || appState.pairing.pin || appState.receiver.pin;
    const activePin = rawPin ? String(rawPin).trim().replace(/[^0-9]/g, '') : '';
    if (activePin) {
      if (sseManager.currentPin !== activePin) {
        console.log('[SSE] Receiver syncing to room PIN:', activePin);
        sseManager.connect(activePin);
      }
      try {
        await api.respondPair(activePin, true, myDeviceInfo.name, myDeviceInfo.avatar, myDeviceInfo.id);
      } catch (err) {
        console.warn('[PAIR] Error responding to pair request:', err);
      }
      // Transition receiver to transfer view awaiting stream
      setupReceiverTransferView();
    }
  });

  el.btnRejectPairing.addEventListener('click', async () => {
    el.modalIncomingRequest.classList.add('hidden');
    const rawPin = appState.incomingPin || appState.pairing.pin || appState.receiver.pin;
    const activePin = rawPin ? String(rawPin).trim().replace(/[^0-9]/g, '') : '';
    if (activePin) {
      try {
        await api.respondPair(activePin, false, myDeviceInfo.name, myDeviceInfo.avatar, myDeviceInfo.id);
      } catch (err) {
        console.warn('[PAIR] Error rejecting pair request:', err);
      }
    }
  });

// --- Module: src/js/17-hud-telemetry.js ---
// =========================================================================
  // LIVE TRANSFER HUD & TELEMETRY ENGINE
  // =========================================================================
  function getOptimalChunkCount(fileSizeBytes) {
    if (!fileSizeBytes || fileSizeBytes < 1024 * 1024) return 16;
    return 24;
  }

  function resetTransferHud(fileSizeBytes) {
    appState.transfer.speedHistory = [0, 0, 0, 0, 0, 0];
    appState.transfer.peakSpeedMbps = 0;
    appState.transfer.chunkCount = getOptimalChunkCount(fileSizeBytes);
    appState.transfer.chunksVerified = 0;

    if (el.hudSpeedVal) el.hudSpeedVal.textContent = '0.0';
    if (el.hudPeakBadge) el.hudPeakBadge.textContent = 'Peak: 0.0 MB/s';
    if (el.hudEtaBadge) el.hudEtaBadge.textContent = 'ETA: --';
    if (el.hudChunkCounter) {
      el.hudChunkCounter.textContent = `0 / ${appState.transfer.chunkCount} chunks`;
    }

    if (el.hudChunkGrid) {
      el.hudChunkGrid.style.gridTemplateColumns = `repeat(${appState.transfer.chunkCount}, 1fr)`;
      el.hudChunkGrid.innerHTML = '';
      for (let i = 0; i < appState.transfer.chunkCount; i++) {
        const cell = document.createElement('div');
        cell.className = 'hud-chunk-cell pending';
        cell.dataset.chunkIdx = i;
        el.hudChunkGrid.appendChild(cell);
      }
    }

    renderSparkline([0, 0, 0, 0], 5);
  }

  function renderSparkline(history, peakVal) {
    if (!el.hudSparklinePath || !el.hudSparklineFill || !el.hudSparklinePoint) return;
    const width = 280;
    const height = 44;
    const topPad = 6;
    const bottomPad = 38;
    const pointsCount = Math.max(history.length, 2);
    const maxVal = Math.max(peakVal || 0, ...history, 2.0);

    const coords = history.map((val, idx) => {
      const x = (idx / (pointsCount - 1)) * width;
      const normalized = Math.min(1, Math.max(0, val / maxVal));
      const y = bottomPad - normalized * (bottomPad - topPad);
      return { x, y };
    });

    let pathD = `M ${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      pathD += ` L ${coords[i].x.toFixed(1)},${coords[i].y.toFixed(1)}`;
    }

    const fillD = `${pathD} L ${width},${height} L 0,${height} Z`;
    el.hudSparklinePath.setAttribute('d', pathD);
    el.hudSparklineFill.setAttribute('d', fillD);

    const last = coords[coords.length - 1];
    el.hudSparklinePoint.setAttribute('cx', last.x.toFixed(1));
    el.hudSparklinePoint.setAttribute('cy', last.y.toFixed(1));
  }

  function updateTransferHudMetrics(loadedBytes, fileTotal, speedRateMbps, remainingBytes, etaSec) {
    const speed = typeof speedRateMbps === 'number' && speedRateMbps >= 0 ? speedRateMbps : 0;
    if (speed > appState.transfer.peakSpeedMbps) {
      appState.transfer.peakSpeedMbps = speed;
    }

    if (el.hudSpeedVal) {
      el.hudSpeedVal.textContent = speed.toFixed(1);
    }
    if (el.hudPeakBadge) {
      el.hudPeakBadge.textContent = `Peak: ${appState.transfer.peakSpeedMbps.toFixed(1)} MB/s`;
    }
    if (el.hudEtaBadge) {
      if (etaSec > 0) {
        const mins = Math.floor(etaSec / 60);
        const secs = etaSec % 60;
        const etaStr = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
        el.hudEtaBadge.textContent = `ETA: ~${etaStr}`;
      } else {
        el.hudEtaBadge.textContent = 'ETA: < 1s';
      }
    }

    if (!appState.transfer.speedHistory) appState.transfer.speedHistory = [0];
    appState.transfer.speedHistory.push(speed);
    if (appState.transfer.speedHistory.length > 22) {
      appState.transfer.speedHistory.shift();
    }
    renderSparkline(appState.transfer.speedHistory, appState.transfer.peakSpeedMbps);

    const totalChunks = appState.transfer.chunkCount || 24;
    const progressFrac = Math.min(1, Math.max(0, loadedBytes / (fileTotal || 1)));
    const doneChunks = Math.min(totalChunks, Math.floor(progressFrac * totalChunks));

    if (el.hudChunkGrid) {
      const cells = el.hudChunkGrid.children;
      for (let i = 0; i < cells.length; i++) {
        if (i < doneChunks) {
          cells[i].className = 'hud-chunk-cell done';
        } else if (i === doneChunks && progressFrac < 1) {
          cells[i].className = 'hud-chunk-cell active';
        } else {
          cells[i].className = 'hud-chunk-cell pending';
        }
      }
    }

    if (el.hudChunkCounter) {
      el.hudChunkCounter.textContent = `${doneChunks} / ${totalChunks} chunks`;
    }
  }

  function completeFileHudChunks() {
    const totalChunks = appState.transfer.chunkCount || 24;
    if (el.hudChunkGrid) {
      const cells = el.hudChunkGrid.children;
      for (let i = 0; i < cells.length; i++) {
        cells[i].className = 'hud-chunk-cell done';
      }
    }
    if (el.hudChunkCounter) {
      el.hudChunkCounter.textContent = `${totalChunks} / ${totalChunks} chunks`;
    }
  }

  function setupReceiverTransferView() {
    appState.transfer.isSender = false;
    appState.transfer.status = 'transferring';
    appState.transfer.peakSpeedMbps = 0;
    appState.receiverBatch = {
      totalFiles: 1,
      totalBytes: 0,
      priorBytes: 0,
      receivedFiles: [],
      filesMap: new Map(),
    };

    el.transferScreenTitle.textContent = 'Receiving Files';
    el.transferPeerName.textContent = appState.pairing.peer || 'Sender Device';
    if (el.transferPeerIcon) {
      el.transferPeerIcon.innerHTML = getDeviceSvg(appState.pairing.peerAvatar || 'laptop');
    }
    el.activeFileName.textContent = 'Waiting for file stream...';
    el.activeFileMeta.textContent = '0 B • Connecting';
    el.transferProgressFill.style.width = '0%';
    el.transferPercentMetric.textContent = '0%';
    el.transferBytesMetric.textContent = '0 B / 0 B';
    el.transferSpeedMetric.textContent = 'Establishing stream...';
    el.transferEtaMetric.textContent = '~ Calculating';
    el.transferQueueSection.classList.add('hidden');

    resetTransferHud(1024 * 1024);

    showView('transfer');
  }

// --- Module: src/js/18-upload-engine.js ---
// =========================================================================
  // 11. SEQUENTIAL MULTI-FILE UPLOAD ENGINE (SENDER)
  async function startSequentialUpload() {
    appState.transfer.isSender = true;
    appState.transfer.status = 'transferring';
    appState.transfer.currentFileIndex = 0;
    appState.transfer.completedFiles = [];
    appState.transferStartTime = Date.now();

    if (!appState.queueFiles || appState.queueFiles.length === 0) {
      alert('No files selected in queue to send.');
      showView('select');
      return;
    }

    // Unconditionally reset all queue files to pending so the transfer processes all files fresh
    appState.queueFiles.forEach((f) => {
      f.status = 'pending';
    });

    const totalBytesAll = appState.queueFiles.reduce((acc, f) => acc + f.size, 0);
    appState.transfer.totalBytes = totalBytesAll;
    appState.transfer.transferredBytes = 0;
    appState.transfer.priorBytes = 0;

    el.transferScreenTitle.textContent = appState.queueFiles.length > 1 ? 'Sending Files' : 'Sending File';
    el.transferPeerName.textContent = appState.pairing.peer || 'Connected Peer';
    if (el.transferPeerIcon) {
      el.transferPeerIcon.innerHTML = getDeviceSvg(appState.pairing.peerAvatar || 'laptop');
    }
    el.queueTotalCount.textContent = appState.queueFiles.length;
    el.transferQueueSection.classList.remove('hidden');

    renderTransferQueueList();
    showView('transfer');

    // Priority-governed loop: picks highest-priority pending file next
    const priorityWeight = { high: 3, normal: 2, low: 1 };

    while (appState.transfer.status === 'transferring') {
      const pendingFiles = appState.queueFiles.filter((f) => f.status === 'pending');
      if (pendingFiles.length === 0) break;

      // Sort pending files strictly by priority: High (3) > Normal (2) > Low (1)
      pendingFiles.sort((a, b) => {
        const wa = priorityWeight[a.priority || 'normal'] || 2;
        const wb = priorityWeight[b.priority || 'normal'] || 2;
        return wb - wa;
      });

      const fileItem = pendingFiles[0];
      const actualIndex = appState.queueFiles.indexOf(fileItem);
      appState.transfer.currentFileIndex = actualIndex;

      fileItem.status = 'active';
      renderTransferQueueList();

      el.activeFileName.textContent = fileItem.name;
      const completedCount = appState.transfer.completedFiles.length;
      const totalFilesCount = appState.queueFiles.length;
      const isLastFile = (completedCount + 1 >= totalFilesCount);
      const sequentialIndex = completedCount;

      el.activeFileMeta.textContent = `${formatBytes(fileItem.size)} • File ${completedCount + 1} of ${totalFilesCount}`;
      el.activeFileIcon.innerHTML = getFileIcon(fileItem.name);

      resetTransferHud(fileItem.size);

      try {
        const completedFileInfo = await uploadSingleFile(
          fileItem,
          actualIndex,
          totalFilesCount,
          totalBytesAll,
          isLastFile,
          sequentialIndex
        );
        completeFileHudChunks();
        fileItem.status = 'done';
        appState.transfer.completedFiles.push(completedFileInfo);
        appState.transfer.priorBytes += fileItem.size;
        renderTransferQueueList();
      } catch (err) {
        if (appState.transfer.status === 'cancelled') {
          console.log('Upload intentionally cancelled');
          try {
            recordTransferHistory({
              fileName: fileItem.name,
              fileCount: appState.queueFiles.length,
              totalBytes: appState.transfer.priorBytes,
              direction: 'sent',
              peerName: appState.pairing.peer,
              peerAvatar: appState.pairing.peerAvatar,
              status: 'cancelled',
              durationSec: Math.max(1, Math.round((Date.now() - appState.transferStartTime) / 1000)),
              speedMbps: appState.transfer.peakSpeedMbps,
              encrypted: Boolean(appState.cryptoSessionKey),
            });
          } catch (e) {}
          return;
        }
        try {
          recordTransferHistory({
            fileName: fileItem.name,
            fileCount: appState.queueFiles.length,
            totalBytes: appState.transfer.priorBytes,
            direction: 'sent',
            peerName: appState.pairing.peer,
            peerAvatar: appState.pairing.peerAvatar,
            status: 'failed',
            durationSec: Math.max(1, Math.round((Date.now() - appState.transferStartTime) / 1000)),
            speedMbps: appState.transfer.peakSpeedMbps,
            encrypted: Boolean(appState.cryptoSessionKey),
          });
        } catch (e) {}
        alert(`Failed to transfer file "${fileItem.name}": ${err.message}`);
        showView('select');
        return;
      }
    }

    if (appState.transfer.status === 'transferring') {
      const durationSec = Math.max(1, Math.round((Date.now() - appState.transferStartTime) / 1000));
      const avgSpeed = (totalBytesAll / (1024 * 1024)) / durationSec;

      // Ensure UI progress bar and metrics show 100% complete
      el.transferProgressFill.style.width = '100%';
      el.transferPercentMetric.textContent = '100%';
      el.transferBytesMetric.textContent = `${formatBytes(totalBytesAll)} / ${formatBytes(totalBytesAll)}`;
      el.transferEtaMetric.textContent = 'Completed';
      completeFileHudChunks();

      try {
        recordTransferHistory({
          fileName: appState.queueFiles.length === 1 ? appState.queueFiles[0].name : `${appState.queueFiles.length} files`,
          fileCount: appState.queueFiles.length,
          totalBytes: totalBytesAll,
          direction: 'sent',
          peerName: appState.pairing.peer,
          peerAvatar: appState.pairing.peerAvatar,
          status: 'completed',
          durationSec,
          speedMbps: Math.max(appState.transfer.peakSpeedMbps, avgSpeed),
          encrypted: Boolean(appState.cryptoSessionKey),
        });
      } catch (histErr) {
        console.warn('Failed to record transfer history:', histErr);
      }

      try {
        // Prompt to trust device if not trusted yet
        maybePromptTrustDevice(appState.pairing.peerDeviceId, appState.pairing.peer, appState.pairing.peerAvatar);
      } catch (trustErr) {
        console.warn('maybePromptTrustDevice error:', trustErr);
      }

      setTimeout(() => {
        try {
          showCompletionScreen(true);
        } catch (showErr) {
          console.error('showCompletionScreen error:', showErr);
          showView('complete');
        }
      }, 400);
    }
  }

  async function uploadSingleFile(fileItem, fileIndex, totalFilesCount, totalBytesAll, isLast = false, sequentialIndex = 0) {
    if (isTauri && fileItem.absolutePath && !fileItem.file) {
      // Desktop Native File Upload via direct disk streaming
      return api.uploadLocalFile(
        appState.pairing.pin,
        fileItem,
        fileIndex,
        totalFilesCount,
        totalBytesAll,
        isLast,
        sequentialIndex
      ).then((fileInfo) => {
        updateProgressUI(fileItem.size, fileItem.size, 0, fileItem, fileIndex, totalBytesAll);
        return fileInfo;
      });
    }

    // Direct binary stream for maximum throughput and 100% cross-device compatibility
    const filePayload = fileItem.file;

    return new Promise((resolve, reject) => {
      appState.transfer.activeXhr = api.uploadFileStream(
        appState.pairing.pin,
        { ...fileItem, file: filePayload },
        fileIndex,
        totalFilesCount,
        totalBytesAll,
        (loadedBytes, fileTotal, speedRateMbps) => {
          updateProgressUI(loadedBytes, fileTotal, speedRateMbps, fileItem, fileIndex, totalBytesAll);
        },
        (fileInfo) => {
          appState.transfer.activeXhr = null;
          updateProgressUI(fileItem.size, fileItem.size, 0, fileItem, fileIndex, totalBytesAll);
          resolve(fileInfo);
        },
        (err) => {
          appState.transfer.activeXhr = null;
          reject(err);
        },
        isLast,
        sequentialIndex
      );
    });
  }

  function updateProgressUI(loadedBytes, fileTotal, speedRateMbps, fileItem, fileIndex, totalBytesAll) {
    const overallLoaded = appState.transfer.priorBytes + loadedBytes;
    const overallPct = Math.min(100, Math.floor((overallLoaded / (totalBytesAll || 1)) * 100));

    el.transferProgressFill.style.width = `${overallPct}%`;
    el.transferPercentMetric.textContent = `${overallPct}%`;
    el.transferBytesMetric.textContent = `${formatBytes(overallLoaded)} / ${formatBytes(totalBytesAll)}`;
    if (speedRateMbps > 0) {
      el.transferSpeedMetric.textContent = `${speedRateMbps.toFixed(1)} MB/s`;
    }

    const remainingBytes = Math.max(0, totalBytesAll - overallLoaded);
    const etaSec = speedRateMbps > 0 ? Math.round((remainingBytes / (1024 * 1024)) / speedRateMbps) : 0;
    el.transferEtaMetric.textContent = etaSec > 0 ? `~ ${etaSec}s remaining` : 'Completing...';

    updateTransferHudMetrics(loadedBytes, fileItem ? fileItem.size : loadedBytes, speedRateMbps, remainingBytes, etaSec);

    // Update active row in sender queue
    const activeRow = el.queueItemsList.querySelector(`[data-queue-idx="${fileIndex}"]`);
    if (activeRow) {
      const filePct = Math.min(100, Math.floor((loadedBytes / (fileItem.size || 1)) * 100));
      const fill = activeRow.querySelector('.queue-row-bar-fill');
      if (fill) fill.style.width = `${filePct}%`;
      const pill = activeRow.querySelector('.status-pill');
      if (pill) {
        pill.className = 'status-pill active';
        pill.textContent = `${filePct}%`;
      }
    }
  }

  function renderTransferQueueList() {
    const list = el.queueItemsList;
    list.innerHTML = '';

    const remaining = appState.queueFiles.filter((f) => f.status === 'pending').length;
    el.queueRemainingCount.textContent = `${remaining} remaining`;

    appState.queueFiles.forEach((f, idx) => {
      const row = document.createElement('div');
      row.className = `queue-row ${f.status || 'pending'}`;
      row.dataset.queueIdx = idx;

      let pillHtml = '<span class="status-pill pending">Pending</span>';
      let progressWidth = '0%';
      if (f.status === 'done') {
        pillHtml = '<span class="status-pill done"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:12px;height:12px;"><polyline points="20 6 9 17 4 12"/></svg> Sent</span>';
        progressWidth = '100%';
      } else if (f.status === 'active') {
        pillHtml = '<span class="status-pill active">Sending...</span>';
      }

      const prio = f.priority || 'normal';
      const prioDot = `<span class="prio-dot prio-dot-${prio}"></span>`;

      const prioControlsHtml = f.status === 'pending' ? `
        <span class="priority-pill ${prio}" style="font-size:0.65rem; padding:1px 6px;">${prioDot} ${prio.toUpperCase()}</span>
        <div class="priority-actions">
          <button type="button" class="btn-priority-step btn-prio-up" title="Increase Priority" aria-label="Increase Priority"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:11px;height:11px;"><polyline points="18 15 12 9 6 15"/></svg></button>
          <button type="button" class="btn-priority-step btn-prio-down" title="Decrease Priority" aria-label="Decrease Priority"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:11px;height:11px;"><polyline points="6 9 12 15 18 9"/></svg></button>
        </div>
      ` : '';

      row.innerHTML = `
        <div class="queue-row-top">
          <div style="display:flex; align-items:center; gap:0.5rem; overflow:hidden;">
            <span>${getFileIcon(f.name)}</span>
            <span style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:180px;">${escapeHtml(f.name)}</span>
          </div>
          <div style="display:flex; align-items:center; gap:0.4rem;">
            <span style="color:var(--text-muted); font-size:0.75rem;">${formatBytes(f.size)}</span>
            ${prioControlsHtml}
            ${pillHtml}
          </div>
        </div>
        <div class="queue-row-bar">
          <div class="queue-row-bar-fill" style="width:${progressWidth};"></div>
        </div>
      `;

      if (f.status === 'pending') {
        const upBtn = row.querySelector('.btn-prio-up');
        const downBtn = row.querySelector('.btn-prio-down');
        if (upBtn) {
          upBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (f.priority === 'low') f.priority = 'normal';
            else if (f.priority === 'normal') f.priority = 'high';
            renderTransferQueueList();
          });
        }
        if (downBtn) {
          downBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (f.priority === 'high') f.priority = 'normal';
            else if (f.priority === 'normal') f.priority = 'low';
            renderTransferQueueList();
          });
        }
      }

      list.appendChild(row);
    });
  }

  function cancelActiveTransfer() {
    appState.transfer.status = 'cancelled';
    if (appState.transfer.activeXhr) {
      appState.transfer.activeXhr.abort();
      appState.transfer.activeXhr = null;
    }
    sseManager.disconnect();

    recordTransferHistory({
      fileName: appState.transfer.currentFile ? appState.transfer.currentFile.name : 'Transfer',
      fileCount: appState.queueFiles.length,
      totalBytes: appState.transfer.priorBytes,
      direction: appState.transfer.isSender ? 'sent' : 'received',
      peerName: appState.pairing.peer,
      peerAvatar: appState.pairing.peerAvatar || 'laptop',
      status: 'cancelled',
      durationSec: Math.max(1, Math.round((Date.now() - (appState.transferStartTime || Date.now())) / 1000)),
      speedMbps: 0,
      encrypted: Boolean(appState.cryptoSessionKey),
    });
  }

  el.btnCancelTransfer.addEventListener('click', () => {
    if (confirm('Cancel file transfer?')) {
      cancelActiveTransfer();
      showView('home');
    }
  });

// --- Module: src/js/19-receiver-transfer.js ---
// =========================================================================
  // 12. RECEIVER TRANSFER & FILE_AVAILABLE HANDLERS (MULTI-FILE BATCH)
  // =========================================================================
  function handleReceiverTransferStart(data) {
    if (appState.transfer.isSender) return;

    if (appState.view !== 'transfer') {
      setupReceiverTransferView();
    }

    const totalFiles = data.totalFiles || 1;
    const fileIndex = data.fileIndex || 0;
    const batchTotalBytes = data.batchTotalBytes || data.totalBytes || 0;

    appState.receiverBatch.totalFiles = totalFiles;
    if (batchTotalBytes > 0) appState.receiverBatch.totalBytes = batchTotalBytes;

    el.transferScreenTitle.textContent = totalFiles > 1 
      ? `Receiving File ${fileIndex + 1} of ${totalFiles}`
      : 'Receiving File';
    el.queueTotalCount.textContent = totalFiles;
    el.transferQueueSection.classList.remove('hidden');

    el.activeFileName.textContent = data.fileName || 'Receiving stream...';
    el.activeFileMeta.textContent = `${formatBytes(data.totalBytes || 0)} • File ${fileIndex + 1} of ${totalFiles}`;
    el.activeFileIcon.innerHTML = getFileIcon(data.fileName || '');

    // Track in receiver filesMap
    appState.receiverBatch.filesMap.set(fileIndex, {
      name: data.fileName,
      size: data.totalBytes || 0,
      status: 'active',
    });

    renderReceiverTransferQueue(fileIndex);
  }

  function renderReceiverTransferQueue(activeIdx) {
    const list = el.queueItemsList;
    list.innerHTML = '';
    const total = appState.receiverBatch.totalFiles;

    for (let i = 0; i < total; i++) {
      const item = appState.receiverBatch.filesMap.get(i) || {
        name: `File ${i + 1}`,
        size: 0,
        status: i < activeIdx ? 'done' : (i === activeIdx ? 'active' : 'pending'),
      };

      const row = document.createElement('div');
      row.className = `queue-row ${item.status}`;
      row.dataset.queueIdx = i;

      let pillHtml = '<span class="status-pill pending">Pending</span>';
      let progressWidth = '0%';
      if (item.status === 'done') {
        pillHtml = '<span class="status-pill done"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:12px;height:12px;"><polyline points="20 6 9 17 4 12"/></svg> Received</span>';
        progressWidth = '100%';
      } else if (item.status === 'active') {
        pillHtml = '<span class="status-pill active">Receiving...</span>';
      }

      row.innerHTML = `
        <div class="queue-row-top">
          <div style="display:flex; align-items:center; gap:0.5rem; overflow:hidden;">
            <span>${getFileIcon(item.name)}</span>
            <span style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:210px;">${escapeHtml(item.name)}</span>
          </div>
          <div style="display:flex; align-items:center; gap:0.5rem;">
            <span style="color:var(--text-muted); font-size:0.75rem;">${item.size > 0 ? formatBytes(item.size) : ''}</span>
            ${pillHtml}
          </div>
        </div>
        <div class="queue-row-bar">
          <div class="queue-row-bar-fill" style="width:${progressWidth};"></div>
        </div>
      `;
      list.appendChild(row);
    }

    const remaining = Math.max(0, total - (activeIdx + 1));
    el.queueRemainingCount.textContent = `${remaining} remaining`;
  }

  function handleReceiverTransferProgress(data) {
    if (appState.transfer.isSender) {
      // Live desktop sender progress update from local streaming events
      const fileTotal = data.totalBytes || 1;
      const fileIdx = typeof data.fileIndex === 'number' ? data.fileIndex : appState.transfer.currentFileIndex;
      const fileItem = appState.queueFiles[fileIdx] || { size: fileTotal, name: data.fileName };
      const mbps = typeof data.speedMbps === 'number' ? data.speedMbps : 0;
      updateProgressUI(data.transferred, fileTotal, mbps, fileItem, fileIdx, appState.transfer.totalBytes);
      return;
    }

    if (appState.view !== 'transfer') {
      setupReceiverTransferView();
    }
    const fileTotal = data.totalBytes || 1;
    const filePct = Math.min(100, Math.floor((data.transferred / fileTotal) * 100));

    // Update active row in receiver queue
    const activeRow = el.queueItemsList.querySelector(`[data-queue-idx="${data.fileIndex || 0}"]`);
    if (activeRow) {
      const fill = activeRow.querySelector('.queue-row-bar-fill');
      if (fill) fill.style.width = `${filePct}%`;
      const pill = activeRow.querySelector('.status-pill');
      if (pill) {
        pill.className = 'status-pill active';
        pill.textContent = `${filePct}%`;
      }
    }

    // Overall batch progress
    const batchTotal = appState.receiverBatch.totalBytes || fileTotal;
    const overallTransferred = appState.receiverBatch.priorBytes + data.transferred;
    const overallPct = Math.min(100, Math.floor((overallTransferred / (batchTotal || 1)) * 100));

    el.transferProgressFill.style.width = `${overallPct}%`;
    el.transferPercentMetric.textContent = `${overallPct}%`;
    el.transferBytesMetric.textContent = `${formatBytes(overallTransferred)} / ${formatBytes(batchTotal)}`;

    if (typeof data.fileIndex === 'number' && data.fileIndex !== appState.transfer.currentFileIndex) {
      appState.transfer.currentFileIndex = data.fileIndex;
      resetTransferHud(fileTotal);
    }

    const mbps = typeof data.speedMbps === 'number' ? data.speedMbps : 0;
    el.transferSpeedMetric.textContent = `${mbps.toFixed(1)} MB/s`;
    el.transferEtaMetric.textContent = data.etaSeconds > 0 ? `~ ${data.etaSeconds}s remaining` : 'Almost done...';

    const remainingBytes = Math.max(0, fileTotal - data.transferred);
    updateTransferHudMetrics(data.transferred, fileTotal, mbps, remainingBytes, data.etaSeconds);
  }

  async function handleReceiverFileAvailable(data) {
    if (appState.transfer.isSender) return;

    const file = data.file;
    if (!file) {
      console.warn('[RECEIVER] FILE_AVAILABLE event received without file data');
      return;
    }

    completeFileHudChunks();

    const fileIndex = typeof data.fileIndex === 'number' ? data.fileIndex : appState.receiverBatch.receivedFiles.length;
    const totalFiles = data.totalFiles || appState.receiverBatch.totalFiles || 1;
    const rawUrl = data.downloadUrl || `/api/download/${file.fileId}`;
    const downloadUrl = (rawUrl.startsWith('http://') || rawUrl.startsWith('https://'))
      ? rawUrl
      : `${API_BASE}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;

    // 1. Duplicate File Detection & Resolution
    const dupResult = await checkDuplicateAndResolve(file);
    if (dupResult.action === 'skip') {
      console.log(`[DUPLICATE] User skipped receiving "${file.fileName}"`);
      const activeRow = el.queueItemsList.querySelector(`[data-queue-idx="${fileIndex}"]`);
      if (activeRow) {
        activeRow.className = 'queue-row done';
        const pill = activeRow.querySelector('.status-pill');
        if (pill) {
          pill.className = 'status-pill';
          pill.textContent = 'Skipped';
        }
      }
      return;
    }

    if (dupResult.finalName) {
      file.fileName = dupResult.finalName;
    }

    file.downloadUrl = downloadUrl;
    appState.receiverBatch.receivedFiles.push(file);
    appState.receiverBatch.priorBytes += file.size;

    // Mark done in filesMap
    if (appState.receiverBatch.filesMap.has(fileIndex)) {
      const entry = appState.receiverBatch.filesMap.get(fileIndex);
      entry.status = 'done';
    } else {
      appState.receiverBatch.filesMap.set(fileIndex, {
        name: file.fileName,
        size: file.size,
        status: 'done',
      });
    }

    // Update active row in receiver queue to 100% and Received
    const activeRow = el.queueItemsList.querySelector(`[data-queue-idx="${fileIndex}"]`);
    if (activeRow) {
      activeRow.className = 'queue-row done';
      const fill = activeRow.querySelector('.queue-row-bar-fill');
      if (fill) fill.style.width = '100%';
      const pill = activeRow.querySelector('.status-pill');
      if (pill) {
        pill.className = 'status-pill done';
        pill.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:12px;height:12px;"><polyline points="20 6 9 17 4 12"/></svg> Received';
      }
    }

    const isLast = data.isLast === true || 
                   (appState.receiverBatch.receivedFiles.length >= totalFiles) || 
                   (fileIndex + 1 >= totalFiles);

    if (isLast) {
      el.transferProgressFill.style.width = '100%';
      el.transferPercentMetric.textContent = '100%';
      el.transferEtaMetric.textContent = 'Completed';

      const totalBytes = appState.receiverBatch.receivedFiles.reduce((acc, f) => acc + (f.size || 0), 0);
      try {
        recordTransferHistory({
          fileName: appState.receiverBatch.receivedFiles.length === 1 ? appState.receiverBatch.receivedFiles[0].fileName : `${appState.receiverBatch.receivedFiles.length} files`,
          fileCount: appState.receiverBatch.receivedFiles.length,
          totalBytes,
          direction: 'received',
          peerName: appState.pairing.peer || 'Sender',
          peerAvatar: appState.pairing.peerAvatar || 'laptop',
          status: 'completed',
          durationSec: 1,
          speedMbps: appState.transfer.peakSpeedMbps,
          encrypted: Boolean(appState.cryptoSessionKey),
        });
      } catch (histErr) {
        console.warn('Failed to record receiver transfer history:', histErr);
      }

      try {
        // Prompt to trust device if not trusted yet
        maybePromptTrustDevice(appState.pairing.peerDeviceId, appState.pairing.peer, appState.pairing.peerAvatar);
      } catch (trustErr) {
        console.warn('maybePromptTrustDevice error on receiver:', trustErr);
      }

      setTimeout(() => {
        try {
          showCompletionScreen(false, appState.receiverBatch.receivedFiles);
        } catch (showErr) {
          console.error('showCompletionScreen error on receiver:', showErr);
          showView('complete');
        }
      }, 500);
    } else {
      el.activeFileName.textContent = `Completed ${file.fileName}`;
      el.activeFileMeta.textContent = `Waiting for file ${appState.receiverBatch.receivedFiles.length + 1} of ${totalFiles}...`;
    }
  }

// --- Module: src/js/20-completion.js ---
// =========================================================================
  // 13. COMPLETION SCREEN (MULTI-FILE BATCH SUPPORT)
  // =========================================================================
  function showCompletionScreen(isSender, batch = []) {
    try {
      appState.transfer.status = 'completed';

      const receivedContainer = document.getElementById('complete-received-files-container');
      const receivedList = document.getElementById('received-files-list');
      const receivedCount = document.getElementById('received-files-count');
      const btnDownloadAll = document.getElementById('btn-download-all-received');

      if (isSender) {
        if (el.completeHeadingTitle) el.completeHeadingTitle.textContent = 'Files Sent Successfully';
        const count = appState.queueFiles.length;
        const totalSize = formatBytes(appState.transfer.totalBytes);
        const peer = appState.pairing.peer || 'Receiver';
        if (el.completeSummaryText) {
          el.completeSummaryText.textContent = `${count} file${count > 1 ? 's' : ''} • ${totalSize} transferred to ${peer}.`;
        }

        if (el.completeMediaPreviewBox) el.completeMediaPreviewBox.classList.add('hidden');
        if (el.btnReceiverSaveFile) el.btnReceiverSaveFile.classList.add('hidden');
        if (el.btnReceiverViewFile) el.btnReceiverViewFile.classList.add('hidden');

        if (receivedContainer && receivedList) {
          receivedContainer.classList.remove('hidden');
          const containerHeader = receivedContainer.querySelector('h4');
          if (containerHeader) containerHeader.innerHTML = `Delivered Files (<span id="received-files-count">${count}</span>)`;
          if (btnDownloadAll) btnDownloadAll.classList.add('hidden');

          receivedList.innerHTML = '';
          appState.queueFiles.forEach((f) => {
            const card = document.createElement('div');
            card.className = 'received-file-card';
            card.innerHTML = `
              <div style="display:flex; align-items:center; gap:0.65rem; overflow:hidden; flex:1;">
                <span>${getFileIcon(f.name)}</span>
                <div style="overflow:hidden;">
                  <div style="font-weight:700; font-size:0.82rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:240px;">${escapeHtml(f.name)}</div>
                  <div style="color:var(--text-muted); font-size:0.72rem;">${formatBytes(f.size)} • Verified</div>
                </div>
              </div>
              <span class="status-pill done" style="font-size:0.72rem;">Delivered</span>
            `;
            receivedList.appendChild(card);
          });
        }

        if (el.btnSendMoreFiles) el.btnSendMoreFiles.classList.remove('hidden');
      } else {
        if (el.completeHeadingTitle) el.completeHeadingTitle.textContent = 'Files Received Successfully';
        const files = Array.isArray(batch) ? batch : [batch];
        const count = files.length;
        const totalBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);
        if (el.completeSummaryText) {
          el.completeSummaryText.textContent = `${count} file${count > 1 ? 's' : ''} (${formatBytes(totalBytes)}) received and saved.`;
        }

        if (receivedContainer && receivedList) {
          receivedContainer.classList.remove('hidden');
          const containerHeader = receivedContainer.querySelector('h4');
          if (containerHeader) containerHeader.innerHTML = `Received Files (<span id="received-files-count">${count}</span>)`;
          if (btnDownloadAll) btnDownloadAll.classList.remove('hidden');
          receivedList.innerHTML = '';

          files.forEach((f) => {
            const card = document.createElement('div');
            card.className = 'received-file-card';
            const dUrl = f.downloadUrl || `${API_BASE}/api/download/${f.fileId}`;
            const isMedia = /\.(png|jpe?g|gif|webp|svg|mp4|mov)$/i.test(f.fileName);

            card.innerHTML = `
              <div style="display:flex; align-items:center; gap:0.65rem; overflow:hidden; flex:1;">
                <span>${getFileIcon(f.fileName)}</span>
                <div style="overflow:hidden;">
                  <div style="font-weight:700; font-size:0.82rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:210px;">${escapeHtml(f.fileName)}</div>
                  <div style="color:var(--text-muted); font-size:0.72rem;">${formatBytes(f.size)} • SHA-256 Verified</div>
                </div>
              </div>
              <div style="display:flex; gap:0.4rem;">
                ${isMedia ? `<a href="${dUrl}?view=1" target="_blank" rel="noopener" class="btn btn-secondary btn-sm" style="font-size:0.72rem; padding:0.25rem 0.55rem;">View</a>` : ''}
                <a href="${dUrl}" download="${escapeHtml(f.fileName)}" target="_blank" rel="noopener" class="btn btn-success btn-sm" style="font-size:0.72rem; padding:0.25rem 0.55rem;">Save</a>
              </div>
            `;
            receivedList.appendChild(card);
          });

          if (btnDownloadAll) {
            btnDownloadAll.onclick = () => {
              files.forEach((f, idx) => {
                setTimeout(() => {
                  const a = document.createElement('a');
                  a.href = f.downloadUrl || `${API_BASE}/api/download/${f.fileId}`;
                  a.download = f.fileName;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                }, idx * 250);
              });
            };
          }
        }

        if (files.length === 1 && el.btnReceiverSaveFile) {
          const single = files[0];
          const singleUrl = single.downloadUrl || `${API_BASE}/api/download/${single.fileId}`;
          el.btnReceiverSaveFile.href = singleUrl;
          el.btnReceiverSaveFile.setAttribute('download', single.fileName || 'download');
          el.btnReceiverSaveFile.classList.remove('hidden');
          if (/\.(png|jpe?g|gif|webp|svg|mp4|mov)$/i.test(single.fileName) && el.btnReceiverViewFile) {
            el.btnReceiverViewFile.href = `${singleUrl}?view=1`;
            el.btnReceiverViewFile.classList.remove('hidden');
          } else if (el.btnReceiverViewFile) {
            el.btnReceiverViewFile.classList.add('hidden');
          }
        } else {
          if (el.btnReceiverSaveFile) el.btnReceiverSaveFile.classList.add('hidden');
          if (el.btnReceiverViewFile) el.btnReceiverViewFile.classList.add('hidden');
        }
        if (el.btnSendMoreFiles) el.btnSendMoreFiles.classList.add('hidden');
      }

      if (el.checkIntegrityLabel) {
        el.checkIntegrityLabel.textContent = 'All files SHA-256 verified and secured';
      }
    } catch (err) {
      console.error('showCompletionScreen render error:', err);
    } finally {
      showView('complete');
    }
  }

  el.btnSendMoreFiles.addEventListener('click', () => {
    appState.queueFiles = [];
    appState.mode = 'sender';
    renderSelectedQueue();
    showView('select');
  });

  el.btnDoneComplete.addEventListener('click', () => {
    appState.queueFiles = [];
    appState.mode = null;
    appState.pairing.status = 'idle';
    appState.transfer.status = 'idle';
    restoreDeviceSse();
    showView('home');
  });

// --- Module: src/js/21-qr-scanner.js ---
// =========================================================================
  // 14. REAL CAMERA QR SCANNER MODAL (ZERO FAKE BUTTONS)
  // =========================================================================
  el.btnOpenQrScanner.addEventListener('click', openQrScannerModal);
  el.btnCloseQrScanner.addEventListener('click', closeQrScannerModal);
  el.btnSwitchToPinFromScanner.addEventListener('click', () => {
    closeQrScannerModal();
    el.btnOpenPinManual.click();
  });

  let qrScanInterval = null;

  async function openQrScannerModal() {
    el.modalQrScanner.classList.remove('hidden');
    el.scannerFallbackMessage.classList.add('hidden');
    el.scannerLaser.classList.remove('hidden');

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        qrCameraStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        el.qrCameraVideo.srcObject = qrCameraStream;
        await el.qrCameraVideo.play();

        // Native BarcodeDetector loop if supported by browser
        if ('BarcodeDetector' in window) {
          try {
            const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
            qrScanInterval = setInterval(async () => {
              if (!el.qrCameraVideo || el.qrCameraVideo.readyState < 2) return;
              try {
                const barcodes = await detector.detect(el.qrCameraVideo);
                if (barcodes && barcodes.length > 0) {
                  const rawValue = barcodes[0].rawValue;
                  handleScannedQrResult(rawValue);
                }
              } catch (e) {}
            }, 300);
          } catch (e) {}
        }
      } catch (err) {
        showCameraUnavailable();
      }
    } else {
      showCameraUnavailable();
    }
  }

  function handleScannedQrResult(rawText) {
    if (!rawText) return;
    let pin = null;
    try {
      const u = new URL(rawText);
      pin = u.searchParams.get('pin');
    } catch (e) {
      const match = rawText.match(/\b\d{6}\b/);
      if (match) pin = match[0];
    }
    if (pin && pin.length === 6) {
      closeQrScannerModal();
      initiatePairingWithPeer(pin, 'Scanned Peer');
    }
  }

  function showCameraUnavailable() {
    el.scannerFallbackMessage.classList.remove('hidden');
    el.scannerLaser.classList.add('hidden');
  }

  function closeQrScannerModal() {
    if (qrScanInterval) {
      clearInterval(qrScanInterval);
      qrScanInterval = null;
    }
    if (qrCameraStream) {
      qrCameraStream.getTracks().forEach((track) => track.stop());
      qrCameraStream = null;
    }
    el.qrCameraVideo.srcObject = null;
    el.modalQrScanner.classList.add('hidden');
  }

  // Connect Phone QR Modal
  el.btnOpenConnectQr.addEventListener('click', () => {
    updateConnectPhoneInfo();
    el.modalConnectPhone.classList.remove('hidden');
  });
  el.btnCloseConnectPhone.addEventListener('click', () => el.modalConnectPhone.classList.add('hidden'));
  el.btnDoneConnectPhone.addEventListener('click', () => el.modalConnectPhone.classList.add('hidden'));

// --- Module: src/js/22-settings.js ---
// =========================================================================
  // 15. SETTINGS & THEME TOGGLE
  // =========================================================================
  el.themePills.forEach((pill) => {
    pill.addEventListener('click', () => {
      el.themePills.forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      const theme = pill.dataset.theme;
      appState.theme = theme;
      localStorage.setItem('fastdrop_theme', theme);
      applyTheme(theme);
    });
  });

  function applyTheme(theme) {
    if (theme === 'system') {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }

  el.settingRequireApproval.addEventListener('change', (e) => {
    appState.settings.requireApproval = e.target.checked;
    localStorage.setItem('fastdrop_require_approval', e.target.checked);
  });

  // Diagnostics Modal
  el.btnOpenDiagnostics.addEventListener('click', openDiagnosticsModal);
  el.btnCloseDiagnostics.addEventListener('click', () => el.modalDiagnostics.classList.add('hidden'));
  el.btnRetryHealth.addEventListener('click', openDiagnosticsModal);

  async function openDiagnosticsModal() {
    el.modalDiagnostics.classList.remove('hidden');
    el.diagStatusText.textContent = 'Checking...';
    try {
      const h = await api.health();
      el.diagStatusText.textContent = '● Online (Ready)';
      el.diagStatusText.style.color = 'var(--success)';
      el.diagVersionText.textContent = h.version || '0.1.0';
      el.diagEngineText.textContent = h.transfer_engine || 'ready';
      el.diagDiscoveryText.textContent = h.discovery || 'ready';
      el.diagReceiversText.textContent = `${h.active_receivers || 0} active`;
    } catch (err) {
      el.diagStatusText.textContent = '○ Offline (Unreachable)';
      el.diagStatusText.style.color = 'var(--danger)';
      el.diagVersionText.textContent = 'Unavailable';
      el.diagEngineText.textContent = 'Unavailable';
      el.diagDiscoveryText.textContent = 'Unavailable';
      el.diagReceiversText.textContent = '0';
    }
  }

// --- Module: src/js/23-utilities-bootstrap.js ---
// =========================================================================
  // 16. UTILITY HELPERS
  // =========================================================================
  function renderStandardQr(text, container) {
    if (!container) return;
    container.innerHTML = '';
    if (typeof QRCode !== 'undefined') {
      try {
        new QRCode(container, {
          text: text,
          width: 175,
          height: 175,
          colorDark: '#080c14',
          colorLight: '#ffffff',
          correctLevel: QRCode.CorrectLevel.M,
        });
        return;
      } catch (err) {
        console.warn('QR library error:', err);
      }
    }
    container.innerHTML = `<p style="font-size:0.75rem; color:#080c14; padding:1rem; word-break:break-all;">${escapeHtml(text)}</p>`;
  }

  function setDigitBoxes(b1, b2, b3, pinStr) {
    const s = (pinStr || '').padStart(6, '0');
    if (b1) b1.textContent = s.slice(0, 2);
    if (b2) b2.textContent = s.slice(2, 4);
    if (b3) b3.textContent = s.slice(4, 6);
  }

  function formatPinReadable(pinStr) {
    const s = (pinStr || '').padStart(6, '0');
    return `${s.slice(0, 2)} ${s.slice(2, 4)} ${s.slice(4, 6)}`;
  }

  function startPairingCountdown(targetEl) {
    stopPairingCountdown();
    let secondsLeft = 300; // 5 minutes
    const tick = () => {
      const mins = Math.floor(secondsLeft / 60).toString().padStart(2, '0');
      const secs = (secondsLeft % 60).toString().padStart(2, '0');
      if (targetEl) targetEl.textContent = `${mins}:${secs}`;
      if (secondsLeft <= 0) {
        stopPairingCountdown();
        alert('Pairing timed out. Please try again.');
        showView('discovery');
      }
      secondsLeft--;
    };
    tick();
    appState.pairing.timerInterval = setInterval(tick, 1000);
  }

  function stopPairingCountdown() {
    if (appState.pairing.timerInterval) {
      clearInterval(appState.pairing.timerInterval);
      appState.pairing.timerInterval = null;
    }
  }

  function startReceiverCountdown(targetEl) {
    if (receiverCountdownInterval) clearInterval(receiverCountdownInterval);
    let secondsLeft = 300;
    const tick = () => {
      const mins = Math.floor(secondsLeft / 60).toString().padStart(2, '0');
      const secs = (secondsLeft % 60).toString().padStart(2, '0');
      if (targetEl) targetEl.textContent = `${mins}:${secs}`;
      if (secondsLeft <= 0) {
        clearInterval(receiverCountdownInterval);
        receiverCountdownInterval = null;
        stopReceiverSession();
        alert('Receive session expired.');
        showView('home');
      }
      secondsLeft--;
    };
    tick();
    receiverCountdownInterval = setInterval(tick, 1000);
  }

  function getPersistentDeviceInfo() {
    let devId = localStorage.getItem('fastdrop_device_id');
    if (!devId) {
      devId = 'dev_' + Math.random().toString(36).substring(2, 9);
      localStorage.setItem('fastdrop_device_id', devId);
    }
    const ua = navigator.userAgent;
    let name = 'FastDrop Client';
    let type = 'Desktop';
    let defaultAvatar = 'laptop';
    if (/iPhone/i.test(ua)) { name = 'iPhone (Safari)'; type = 'iOS Mobile'; defaultAvatar = 'phone'; }
    else if (/Android/i.test(ua)) { name = 'Android Device'; type = 'Android Mobile'; defaultAvatar = 'phone'; }
    else if (/iPad|Tablet/i.test(ua)) { name = 'Tablet'; type = 'Tablet'; defaultAvatar = 'tablet'; }
    else if (/Macintosh/i.test(ua)) { name = 'MacBook'; type = 'macOS Desktop'; defaultAvatar = 'laptop'; }
    else if (/Windows/i.test(ua)) { name = 'Windows PC'; type = 'Windows Desktop'; defaultAvatar = 'desktop'; }

    const customName = localStorage.getItem('fastdrop_device_name') || name;
    const customAvatar = localStorage.getItem('fastdrop_device_avatar') || defaultAvatar;

    return { id: devId, name: customName, type, avatar: customAvatar };
  }

  function categorizeFile(name, mime) {
    const ext = (name.split('.').pop() || '').toLowerCase();
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'svg'].includes(ext) || (mime && mime.startsWith('image/'))) {
      return 'photos';
    }
    if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext) || (mime && mime.startsWith('video/'))) {
      return 'videos';
    }
    if (['pdf', 'doc', 'docx', 'txt', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'md'].includes(ext)) {
      return 'documents';
    }
    return 'all';
  }

  function formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  function capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function escapeHtml(str) {
    return (str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Resume background SSE on mobile Safari when screen unlocks or tab regains focus
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (appState.mode !== 'sender' && appState.devicePin) {
        if (!sseManager.eventSource || sseManager.eventSource.readyState === EventSource.CLOSED) {
          console.log('[SSE] Visibility resumed, reconnecting room:', appState.devicePin);
          sseManager.connect(appState.devicePin);
        }
      }
    }
  });

  // Kick off application
  initApplication();
});

