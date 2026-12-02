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
