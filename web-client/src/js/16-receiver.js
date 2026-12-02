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
