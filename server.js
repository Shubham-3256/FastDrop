const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const PORT = 8080;
const HOST = '0.0.0.0';
const WEB_CLIENT_DIR = path.join(__dirname, 'web-client');
const userHome = process.env.USERPROFILE || process.env.HOME;
let UPLOADS_DIR = path.join(__dirname, 'uploads');
if (userHome) {
  const userDownloadsFastDrop = path.join(userHome, 'Downloads', 'FastDrop');
  try {
    if (!fs.existsSync(userDownloadsFastDrop)) {
      fs.mkdirSync(userDownloadsFastDrop, { recursive: true });
    }
    UPLOADS_DIR = userDownloadsFastDrop;
  } catch (e) {
    UPLOADS_DIR = path.join(__dirname, 'uploads');
  }
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// In-Memory State
const roomSubscribers = new Map(); // pin -> Set of res objects
const fileStore = new Map(); // fileId -> fileInfo
// activeReceivers: deviceId -> { deviceId, deviceName, deviceType, pin, lastSeen }
const activeReceivers = new Map();

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 1e6) { req.destroy(); reject(new Error('Payload too large')); }
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

// Helper timestamp logger
function logWithTime(tag, msg) {
  const ts = new Date().toLocaleTimeString();
  console.log(`[${ts}] ${tag} ${msg}`);
}

// Periodic cleanup of stale receivers (older than 120 seconds without heartbeat)
setInterval(() => {
  const now = Date.now();
  let changed = false;
  for (const [id, dev] of activeReceivers.entries()) {
    if (now - dev.lastSeen > 120000) {
      logWithTime('⏱️ [EXPIRED]', `Receiver "${dev.deviceName}" (PIN: ${dev.pin}) expired after 120s of inactivity.`);
      activeReceivers.delete(id);
      changed = true;
    }
  }
  if (changed) {
    broadcastToRoom('discovery', { type: 'PEERS_UPDATED' });
  }
}, 5000);

function detectNetworkDetails() {
  const ifaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, list] of Object.entries(ifaces)) {
    const isVirtual = /vethernet|virtual|vmware|vbox|docker|pseudo|bluetooth|loopback/i.test(name);
    for (const net of list) {
      if (net.family === 'IPv4' && !net.internal && !net.address.startsWith('169.254.')) {
        let priority = 10;
        // Priority 1: iPhone hotspot subnet (172.20.10.x)
        if (net.address.startsWith('172.20.10.')) priority += 60;
        // Priority 2: Android hotspot subnet (192.168.43.x)
        if (net.address.startsWith('192.168.43.')) priority += 55;
        // Priority 3: Wi-Fi / Wireless adapters
        if (/wi-?fi|wlan|wireless/i.test(name)) priority += 30;
        // Priority 4: Standard Private LANs (192.168.x.x, 10.x.x.x)
        if (/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/.test(net.address)) priority += 10;
        // Penalize virtual adapters
        if (isVirtual) priority -= 40;

        const isHotspot = net.address.startsWith('172.20.10.') || net.address.startsWith('192.168.43.') || /hotspot/i.test(name);
        const hotspotType = net.address.startsWith('172.20.10.')
          ? 'iPhone Personal Hotspot'
          : (net.address.startsWith('192.168.43.') ? 'Android Mobile Hotspot' : (isHotspot ? 'Mobile Hotspot' : null));

        candidates.push({
          iface: name,
          ip: net.address,
          priority,
          isHotspot,
          hotspotType,
        });
      }
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);

  const best = candidates.length > 0
    ? candidates[0]
    : { iface: 'WiFi', ip: '172.20.10.2', isHotspot: true, hotspotType: 'Mobile Hotspot' };
  const hostname = os.hostname().toLowerCase();

  return {
    primaryIp: best.ip,
    ifaceName: best.iface,
    isHotspot: Boolean(best.isHotspot),
    hotspotType: best.hotspotType,
    directUrl: `http://${best.ip}:${PORT}`,
    mdnsUrl: `http://${hostname}.local:${PORT}`,
    hostname,
    port: PORT,
    ips: candidates.map(c => ({ iface: c.iface, ip: c.ip, isHotspot: c.isHotspot, hotspotType: c.hotspotType }))
  };
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;
  const clientIp = req.socket.remoteAddress || 'unknown';

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Room-PIN');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // 0. HEALTH CHECK
  if (pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'ok',
      version: '0.1.0',
      transfer_engine: 'ready',
      discovery: 'ready',
      active_receivers: activeReceivers.size
    }));
    return;
  }

  // 0.1 NETWORK & CONNECTIVITY INFO (Zero-IP Hotspot & Local Network Detection)
  if (pathname === '/api/network/info') {
    const netDetails = detectNetworkDetails();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(netDetails));
    return;
  }

  // 1. REAL DEVICE DISCOVERY API
  if (pathname === '/api/discovery/register' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const deviceId = (body.deviceId || '').toString().trim();
    let pin = (body.pin || '').toString().trim().replace(/[^0-9]/g, '');

    if (!deviceId) {
      logWithTime('⚠️ [REGISTER ERROR]', `Missing deviceId from ${clientIp}`);
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Missing deviceId' }));
      return;
    }

    if (!pin || pin.length !== 6) {
      pin = Math.floor(100000 + Math.random() * 900000).toString();
    }

    const isNew = !activeReceivers.has(deviceId);
    const device = {
      deviceId,
      deviceName: body.deviceName || 'Wireless Device',
      deviceType: body.deviceType || 'Mobile',
      deviceAvatar: body.deviceAvatar || '💻',
      pin,
      lastSeen: Date.now()
    };

    activeReceivers.set(deviceId, device);
    if (isNew) {
      logWithTime('📱 [RECEIVER REGISTERED]', `"${device.deviceName}" (${device.deviceType}) with PIN [${pin}] from ${clientIp}`);
    }
    broadcastToRoom('discovery', { type: 'PEERS_UPDATED' });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, device }));
    return;
  }

  if (pathname === '/api/discovery/peers' && req.method === 'GET') {
    const now = Date.now();
    for (const [id, dev] of activeReceivers.entries()) {
      if (now - dev.lastSeen > 120000) {
        activeReceivers.delete(id);
      }
    }

    const peers = Array.from(activeReceivers.values());
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ peers }));
    return;
  }

  if (pathname === '/api/discovery/unregister' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const deviceId = (body.deviceId || '').toString().trim();
    if (deviceId && activeReceivers.has(deviceId)) {
      const dev = activeReceivers.get(deviceId);
      logWithTime('👋 [RECEIVER UNREGISTERED]', `"${dev.deviceName}" (PIN: ${dev.pin})`);
      activeReceivers.delete(deviceId);
      broadcastToRoom('discovery', { type: 'PEERS_UPDATED' });
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true }));
    return;
  }

  // 2. PAIRING PROTOCOL (Initiate & Respond)
  if (pathname === '/api/pair/initiate' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const pin = (body.pin || '').toString().trim().replace(/[^0-9]/g, '');
    const senderName = body.senderName || 'Sender Device';

    logWithTime('🔑 [PAIR ATTEMPT]', `Sender "${senderName}" (${clientIp}) attempting to pair with PIN [${pin}]`);

    // Find receiver with this pin
    let foundReceiver = null;
    const now = Date.now();
    for (const dev of activeReceivers.values()) {
      if (dev.pin === pin && (now - dev.lastSeen < 120000)) {
        foundReceiver = dev;
        break;
      }
    }

    if (!foundReceiver) {
      const activeList = Array.from(activeReceivers.values()).map(d => `"${d.deviceName}" (PIN: ${d.pin})`);
      const errorMsg = activeList.length > 0
        ? `PIN mismatch: PIN [${pin}] does not match any waiting receiver. Active receivers: ${activeList.join(', ')}`
        : `Receiver with PIN [${pin}] not found. Make sure FastDrop is open on the receiver device and "RECEIVE" is active.`;

      logWithTime('❌ [PAIR FAILED]', `${errorMsg} (Active PINs: [${Array.from(activeReceivers.values()).map(d => d.pin).join(', ') || 'None'}])`);

      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: false,
        error: errorMsg,
        activeReceiversCount: activeReceivers.size
      }));
      return;
    }

    logWithTime('✅ [PAIR MATCHED]', `PIN [${pin}] matched receiver "${foundReceiver.deviceName}". Broadcasting PAIR_REQUEST...`);

    const senderAvatar = body.senderAvatar || '💻';
    const senderDeviceId = body.senderDeviceId || '';

    // Broadcast incoming pair request to receiver's room
    broadcastToRoom(pin, {
      type: 'PAIR_REQUEST',
      senderName,
      senderAvatar,
      senderDeviceId,
      pin
    });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      receiverName: foundReceiver.deviceName,
      receiverAvatar: foundReceiver.deviceAvatar || '💻',
      receiverDeviceId: foundReceiver.deviceId || '',
      pin
    }));
    return;
  }

  if (pathname === '/api/pair/respond' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const pin = (body.pin || '').toString().trim().replace(/[^0-9]/g, '');
    const accepted = Boolean(body.accepted);
    const receiverName = body.receiverName || 'Receiver Device';
    const receiverAvatar = body.receiverAvatar || '💻';
    const receiverDeviceId = body.receiverDeviceId || '';

    logWithTime('🤝 [PAIR RESPONSE]', `PIN [${pin}] receiver responded: ${accepted ? 'ACCEPTED' : 'REJECTED'}`);

    broadcastToRoom(pin, {
      type: 'PAIR_RESPONSE',
      accepted,
      receiverName,
      receiverAvatar,
      receiverDeviceId,
      pin
    });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, accepted }));
    return;
  }

  // 3. REAL-TIME SERVER-SENT EVENTS (SSE) SIGNALING
  if (pathname === '/api/events') {
    const pin = (parsedUrl.searchParams.get('pin') || 'default').replace(/[^0-9a-zA-Z]/g, '');
    
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });

    res.write(`data: ${JSON.stringify({ type: 'CONNECTED', pin })}\n\n`);

    if (!roomSubscribers.has(pin)) {
      roomSubscribers.set(pin, new Set());
    }
    roomSubscribers.get(pin).add(res);

    req.on('close', () => {
      const subs = roomSubscribers.get(pin);
      if (subs) {
        subs.delete(res);
        if (subs.size === 0) roomSubscribers.delete(pin);
      }
    });
    return;
  }

  // 4. REAL FILE UPLOAD (POST /api/upload)
  if (pathname === '/api/upload' && req.method === 'POST') {
    const pin = (parsedUrl.searchParams.get('pin') || 'default').replace(/[^0-9a-zA-Z]/g, '');
    const rawFileName = parsedUrl.searchParams.get('name') || 'received_file.bin';
    const totalFileSize = parseInt(req.headers['content-length'] || parsedUrl.searchParams.get('size') || '0', 10);
    const safeFileName = path.basename(rawFileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const batchIndex = parseInt(parsedUrl.searchParams.get('batchIndex') || '0', 10);
    const seqIndex = parseInt(parsedUrl.searchParams.get('seqIndex') || String(batchIndex), 10);
    const batchTotal = parseInt(parsedUrl.searchParams.get('batchTotal') || '1', 10);
    const batchTotalBytes = parseInt(parsedUrl.searchParams.get('batchTotalBytes') || '0', 10) || totalFileSize;
    const isLastParam = parsedUrl.searchParams.get('isLast') === '1' || parsedUrl.searchParams.get('isLast') === 'true';
    
    const fileId = crypto.randomBytes(8).toString('hex');
    const storagePath = path.join(UPLOADS_DIR, `${fileId}_${safeFileName}`);

    logWithTime('🚀 [TRANSFER START]', `File: "${safeFileName}" (${totalFileSize} bytes, Room PIN: [${pin}]) from ${clientIp}`);

    // Notify receiver that file streaming has started
    broadcastToRoom(pin, {
      type: 'TRANSFER_START',
      fileName: safeFileName,
      totalBytes: totalFileSize,
      fileId,
      fileIndex: batchIndex,
      totalFiles: batchTotal,
      batchTotalBytes,
    });

    const writeStream = fs.createWriteStream(storagePath);
    const hash = crypto.createHash('sha256');
    let totalBytes = 0;
    let lastProgressTime = 0;
    const startTime = Date.now();

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      hash.update(chunk);
      writeStream.write(chunk);

      const now = Date.now();
      if (now - lastProgressTime > 80 || (totalFileSize > 0 && totalBytes >= totalFileSize)) {
        lastProgressTime = now;
        const elapsedSec = Math.max(0.001, (now - startTime) / 1000);
        const speedMbps = (totalBytes / (1024 * 1024)) / elapsedSec;
        const etaSeconds = totalFileSize > totalBytes && speedMbps > 0
          ? Math.max(0, Math.round(((totalFileSize - totalBytes) / (1024 * 1024)) / speedMbps))
          : 0;

        broadcastToRoom(pin, {
          type: 'TRANSFER_PROGRESS',
          fileId,
          fileName: safeFileName,
          transferred: totalBytes,
          totalBytes: totalFileSize || totalBytes,
          fileIndex: batchIndex,
          totalFiles: batchTotal,
          speedMbps: Math.round(speedMbps * 10) / 10,
          etaSeconds,
        });
      }
    });

    req.on('end', () => {
      writeStream.end(() => {
        const sha256 = hash.digest('hex');
        const fileInfo = {
          fileId,
          fileName: safeFileName,
          size: totalBytes,
          filePath: storagePath,
          sha256,
          mimeType: getMimeType(safeFileName),
        };

        fileStore.set(fileId, fileInfo);

        logWithTime('🎉 [TRANSFER COMPLETE]', `File: "${safeFileName}" (${totalBytes} bytes, SHA256: ${sha256.slice(0, 10)}...)`);

        // Final 100% progress packet
        broadcastToRoom(pin, {
          type: 'TRANSFER_PROGRESS',
          fileId,
          fileName: safeFileName,
          transferred: totalBytes,
          totalBytes: totalBytes,
          fileIndex: batchIndex,
          totalFiles: batchTotal,
          speedMbps: 0,
          etaSeconds: 0,
        });

        const isLast = isLastParam || (seqIndex + 1 >= batchTotal) || (batchIndex + 1 >= batchTotal);
        broadcastToRoom(pin, {
          type: 'FILE_AVAILABLE',
          file: fileInfo,
          fileIndex: batchIndex,
          totalFiles: batchTotal,
          isLast,
          downloadUrl: `/api/download/${fileId}`,
        });

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, file: fileInfo }));
      });
    });
    return;
  }

  // 4b. LOCAL FILE UPLOAD (POST /api/upload-local)
  if (pathname === '/api/upload-local' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const pin = (body.pin || 'default').toString().replace(/[^0-9a-zA-Z]/g, '');
    const srcPath = body.path || '';
    const rawFileName = body.name || path.basename(srcPath) || 'file.bin';
    const batchIndex = parseInt(body.fileIndex || '0', 10);
    const seqIndex = parseInt(body.sequentialIndex !== undefined ? body.sequentialIndex : body.fileIndex || '0', 10);
    const batchTotal = parseInt(body.totalFiles || '1', 10);
    const batchTotalBytes = parseInt(body.batchTotalBytes || '0', 10);
    const isLastParam = body.isLast === true;

    if (!fs.existsSync(srcPath) || !fs.statSync(srcPath).isFile()) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'File does not exist on disk' }));
      return;
    }

    const stat = fs.statSync(srcPath);
    const fileSize = stat.size;
    const safeFileName = path.basename(rawFileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const fileId = crypto.randomBytes(8).toString('hex');
    const storagePath = path.join(UPLOADS_DIR, `${fileId}_${safeFileName}`);

    broadcastToRoom(pin, {
      type: 'TRANSFER_START',
      fileName: safeFileName,
      fileId,
      totalBytes: fileSize,
      fileIndex: batchIndex,
      totalFiles: batchTotal,
      batchTotalBytes: batchTotalBytes || fileSize,
    });

    const readStream = fs.createReadStream(srcPath);
    const writeStream = fs.createWriteStream(storagePath);
    const hash = crypto.createHash('sha256');
    let transferred = 0;
    let lastProgressTime = 0;
    const startTime = Date.now();

    readStream.on('data', (chunk) => {
      transferred += chunk.length;
      hash.update(chunk);
      writeStream.write(chunk);

      const now = Date.now();
      if (now - lastProgressTime > 80 || transferred >= fileSize) {
        lastProgressTime = now;
        const elapsedSec = Math.max(0.001, (now - startTime) / 1000);
        const speedMbps = (transferred / (1024 * 1024)) / elapsedSec;
        const etaSeconds = fileSize > transferred && speedMbps > 0
          ? Math.max(0, Math.round(((fileSize - transferred) / (1024 * 1024)) / speedMbps))
          : 0;

        broadcastToRoom(pin, {
          type: 'TRANSFER_PROGRESS',
          fileId,
          fileName: safeFileName,
          transferred,
          totalBytes: fileSize,
          fileIndex: batchIndex,
          totalFiles: batchTotal,
          speedMbps: Math.round(speedMbps * 10) / 10,
          etaSeconds,
        });
      }
    });

    readStream.on('end', () => {
      writeStream.end(() => {
        const sha256 = hash.digest('hex');
        const fileInfo = {
          fileId,
          fileName: safeFileName,
          size: transferred,
          filePath: storagePath,
          sha256,
          mimeType: getMimeType(safeFileName),
        };

        fileStore.set(fileId, fileInfo);

        broadcastToRoom(pin, {
          type: 'TRANSFER_PROGRESS',
          fileId,
          fileName: safeFileName,
          transferred,
          totalBytes: transferred,
          fileIndex: batchIndex,
          totalFiles: batchTotal,
          speedMbps: 0,
          etaSeconds: 0,
        });

        const isLast = isLastParam || (seqIndex + 1 >= batchTotal) || (batchIndex + 1 >= batchTotal);
        broadcastToRoom(pin, {
          type: 'FILE_AVAILABLE',
          file: fileInfo,
          fileIndex: batchIndex,
          totalFiles: batchTotal,
          isLast,
          downloadUrl: `/api/download/${fileId}`,
        });

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, file: fileInfo }));
      });
    });
    return;
  }

  // 5. REAL FILE DOWNLOAD (GET /api/download/:fileId)
  if (pathname.startsWith('/api/download/')) {
    const fileId = pathname.replace('/api/download/', '');
    const fileInfo = fileStore.get(fileId);

    if (!fileInfo || !fs.existsSync(fileInfo.filePath)) {
      logWithTime('⚠️ [DOWNLOAD 404]', `FileId: ${fileId} not found`);
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('File not found or expired.');
      return;
    }

    logWithTime('📥 [DOWNLOAD SERVED]', `File: "${fileInfo.fileName}" to ${clientIp}`);

    const stat = fs.statSync(fileInfo.filePath);
    const cleanFileName = fileInfo.fileName.replace(/["\r\n\t]/g, '_');
    const encodedFileName = encodeURIComponent(fileInfo.fileName);
    const isInline = parsedUrl.searchParams.get('view') === '1';
    const dispositionType = isInline ? 'inline' : 'attachment';

    res.writeHead(200, {
      'Content-Type': fileInfo.mimeType || 'application/octet-stream',
      'Content-Length': stat.size,
      'Content-Disposition': `${dispositionType}; filename="${cleanFileName}"; filename*=UTF-8''${encodedFileName}`,
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-cache',
    });

    const stream = fs.createReadStream(fileInfo.filePath);
    stream.on('error', (err) => {
      logWithTime('❌ [DOWNLOAD STREAM ERROR]', err.message);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Stream error');
      }
    });
    stream.pipe(res);
    return;
  }

  // 6. STATIC FILE SERVING
  let filePath = path.join(WEB_CLIENT_DIR, pathname === '/' ? 'index.html' : pathname);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(WEB_CLIENT_DIR, 'index.html');
  }

  const mime = getMimeType(filePath);
  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(filePath).pipe(res);
});

function broadcastToRoom(pin, data) {
  const subs = roomSubscribers.get(pin);
  if (subs) {
    const payload = `data: ${JSON.stringify(data)}\n\n`;
    for (const res of subs) {
      try {
        res.write(payload);
      } catch (e) {
        // Disconnected socket
      }
    }
  }
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'application/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.mp4': 'video/mp4',
    '.mp3': 'audio/mpeg',
    '.pdf': 'application/pdf',
    '.zip': 'application/zip',
  };
  return map[ext] || 'application/octet-stream';
}

server.listen(PORT, HOST, () => {
  console.log(`⚡ FASTDROP Wireless Transfer Server active on http://${HOST}:${PORT}`);
  console.log(`📁 Saving received files to: ${UPLOADS_DIR}`);
});
