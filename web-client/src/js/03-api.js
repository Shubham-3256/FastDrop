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
