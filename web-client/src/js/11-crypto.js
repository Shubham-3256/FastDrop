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
