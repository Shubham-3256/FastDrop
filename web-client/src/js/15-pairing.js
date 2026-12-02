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
