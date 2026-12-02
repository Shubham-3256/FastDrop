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
