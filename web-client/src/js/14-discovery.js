// =========================================================================
  // 8. DISCOVERY SCREEN (REAL PEERS FROM GET /api/discovery/peers)
  // =========================================================================
  function startDiscoveryScreen() {
    showView('discovery');
    refreshDiscoveryPeers();

    if (discoveryPollInterval) clearInterval(discoveryPollInterval);
    discoveryPollInterval = setInterval(refreshDiscoveryPeers, 2500); // Standard 2.5s poll
  }

  async function refreshDiscoveryPeers() {
    try {
      const data = await api.getPeers();
      // Filter out self so we don't display our own device on our own radar or list
      appState.peers = (Array.isArray(data.peers) ? data.peers : []).filter(
        (p) => p.deviceId !== myDeviceInfo.id && p.pin !== appState.devicePin
      );
      renderDiscoveredPeersList();
    } catch (err) {
      console.warn('Failed to fetch peers:', err);
      appState.peers = [];
      renderDiscoveredPeersList();
    }
  }

  function renderDiscoveredPeersList() {
    const container = el.devicesCardsList;
    container.innerHTML = '';

    const count = appState.peers.length;
    el.devicesCountText.textContent = count === 0
      ? 'Scanning for devices...'
      : `Found ${count} device${count > 1 ? 's' : ''}`;

    if (el.discoveryRadarTitle) {
      el.discoveryRadarTitle.textContent = count === 0
        ? 'Searching for nearby devices...'
        : `Ready to connect (${count} nearby)`;
    }

    // Render floating avatars on interactive Sonar Radar
    renderSonarRadarPeers();

    if (count === 0) {
      container.innerHTML = `
        <div style="text-align:center; padding:1.5rem; background:rgba(255,255,255,0.02); border:1px solid var(--border); border-radius:var(--radius-md);">
          <div style="font-size:1.8rem;margin-bottom:0.5rem;color:var(--text-muted);display:grid;place-items:center"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg></div>
          <h4 style="font-size:0.92rem; font-weight:700; color:var(--text-main); margin-bottom:0.25rem;">No devices found</h4>
          <p style="font-size:0.78rem; color:var(--text-secondary); max-width:280px; margin:0 auto; line-height:1.4;">
            Make sure the receiving device has FastDrop open, is on the same local network, and is in Receive mode.
          </p>
        </div>
      `;
      return;
    }

    appState.peers.forEach((peer) => {
      const card = document.createElement('div');
      card.className = 'device-card';
      const isMobile = /mobile|phone|ios|android/i.test(peer.deviceType || '');
      const avatarSvg = getDeviceSvg(peer.deviceAvatar || (isMobile ? 'phone' : 'laptop'));
      const isTrusted = isDeviceTrusted(peer.deviceId);

      card.innerHTML = `
        <div class="device-card-left">
          <div class="device-icon-box">${avatarSvg}</div>
          <div>
            <div class="device-card-name" style="display:flex; align-items:center; gap:6px;">
              <span>${escapeHtml(peer.deviceName || 'Wireless Device')}</span>
              ${isTrusted ? `<span class="e2ee-badge" style="font-size:0.68rem; padding:1px 6px; display:inline-flex; align-items:center; gap:4px; background:rgba(16,185,129,0.15); color:var(--success); border:1px solid rgba(16,185,129,0.3);"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:11px; height:11px;"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg> Trusted</span>` : ''}
            </div>
            <div class="device-card-meta">${escapeHtml(peer.deviceType || 'Device')} • Available</div>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm btn-connect-peer">Connect</button>
      `;

      card.querySelector('.btn-connect-peer').addEventListener('click', () => {
        initiatePairingWithPeer(peer.pin, peer.deviceName, peer.deviceAvatar, peer.deviceId);
      });

      container.appendChild(card);
    });
  }

  function renderSonarRadarPeers() {
    const layer = document.getElementById('sonar-peers-layer');
    if (!layer) return;
    layer.innerHTML = '';

    const count = appState.peers.length;
    if (count === 0) return;

    const centerX = 108;
    const centerY = 108;
    const orbitRadius = count === 1 ? 64 : 68;

    appState.peers.forEach((peer, idx) => {
      const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
      const x = Math.round(centerX + orbitRadius * Math.cos(angle));
      const y = Math.round(centerY + orbitRadius * Math.sin(angle));

      const isMobile = /mobile|phone|ios|android/i.test(peer.deviceType || '');
      const avatarSvg = getDeviceSvg(peer.deviceAvatar || (isMobile ? 'phone' : 'laptop'));

      const orb = document.createElement('div');
      orb.className = 'sonar-peer-orb';
      orb.style.left = `${x}px`;
      orb.style.top = `${y}px`;
      orb.title = `Click to connect to ${peer.deviceName || 'Device'}`;

      orb.innerHTML = `
        <div class="sonar-peer-icon-box">
          ${avatarSvg}
        </div>
        <span class="sonar-peer-label">${escapeHtml(peer.deviceName || 'Device')}</span>
      `;

      orb.addEventListener('click', () => {
        initiatePairingWithPeer(peer.pin, peer.deviceName, peer.deviceAvatar, peer.deviceId);
      });

      layer.appendChild(orb);
    });
  }

  el.btnRefreshPeers.addEventListener('click', () => {
    el.devicesCountText.textContent = 'Searching...';
    refreshDiscoveryPeers();
  });
