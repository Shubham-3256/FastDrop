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
