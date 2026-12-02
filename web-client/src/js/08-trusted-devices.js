// =========================================================================
  // TRUSTED DEVICES SYSTEM
  // =========================================================================
  function getTrustedDevices() {
    try {
      const stored = localStorage.getItem('fastdrop_trusted_devices');
      return stored ? JSON.parse(stored) : {};
    } catch (e) {
      return {};
    }
  }

  function isDeviceTrusted(deviceId) {
    if (!deviceId) return false;
    const trusted = getTrustedDevices();
    return Boolean(trusted[deviceId]);
  }

  function addTrustedDevice(deviceId, name, avatar) {
    if (!deviceId) return;
    const trusted = getTrustedDevices();
    trusted[deviceId] = {
      deviceId,
      name: name || 'Device',
      avatar: avatar || 'laptop',
      trustedAt: Date.now(),
    };
    localStorage.setItem('fastdrop_trusted_devices', JSON.stringify(trusted));
    renderTrustedDevicesList();
  }

  function revokeTrustedDevice(deviceId) {
    const trusted = getTrustedDevices();
    if (trusted[deviceId]) {
      delete trusted[deviceId];
      localStorage.setItem('fastdrop_trusted_devices', JSON.stringify(trusted));
      renderTrustedDevicesList();
    }
  }

  function renderTrustedDevicesList() {
    const container = el.trustedDevicesContainer;
    const countEl = el.trustedDevicesCount;
    if (!container) return;

    const trusted = getTrustedDevices();
    const list = Object.values(trusted);

    if (countEl) {
      countEl.textContent = `${list.length} device${list.length === 1 ? '' : 's'}`;
    }

    if (list.length === 0) {
      container.innerHTML = `
        <div style="padding:12px 14px; background:var(--surface-card); border:1px solid var(--border-subtle); border-radius:var(--r-md); text-align:center;">
          <p style="font-size:0.78rem; color:var(--text-muted); margin:0;">No trusted devices yet. Connect to a device to trust it.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = '';
    list.forEach((dev) => {
      const dateStr = new Date(dev.trustedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const card = document.createElement('div');
      card.className = 'setting-row-card';
      card.innerHTML = `
        <div style="display:flex; align-items:center; gap:10px; overflow:hidden; flex:1;">
          <span class="trusted-dev-icon" style="display:inline-flex; width:26px; height:26px; color:var(--primary-accent); align-items:center; justify-content:center;">${getDeviceSvg(dev.avatar || 'laptop')}</span>
          <div style="overflow:hidden;">
            <h4 style="margin:0; font-size:0.85rem; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(dev.name)}</h4>
            <p style="margin:0; font-size:0.72rem; color:var(--text-muted);">Trusted on ${dateStr} • ID: ${escapeHtml((dev.deviceId || '').slice(0, 10))}...</p>
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm btn-revoke-trust" data-dev-id="${escapeHtml(dev.deviceId)}" style="font-size:0.72rem; padding:0.25rem 0.6rem;">Revoke</button>
      `;

      card.querySelector('.btn-revoke-trust').addEventListener('click', () => {
        revokeTrustedDevice(dev.deviceId);
      });

      container.appendChild(card);
    });
  }

  function maybePromptTrustDevice(deviceId, name, avatar) {
    if (!deviceId || isDeviceTrusted(deviceId)) return;

    if (el.modalTrustPrompt && el.trustPromptPeerName) {
      el.trustPromptPeerName.textContent = name || 'Connected Device';
      el.modalTrustPrompt.classList.remove('hidden');

      el.btnConfirmTrust.onclick = () => {
        addTrustedDevice(deviceId, name, avatar);
        el.modalTrustPrompt.classList.add('hidden');
      };
      el.btnSkipTrust.onclick = () => {
        el.modalTrustPrompt.classList.add('hidden');
      };
    }
  }
