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
