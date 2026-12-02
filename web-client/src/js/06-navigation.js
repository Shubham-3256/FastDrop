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
