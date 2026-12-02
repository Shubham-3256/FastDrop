// =========================================================================
  // TRANSFER HISTORY SYSTEM
  // =========================================================================
  function getTransferHistory() {
    try {
      const stored = localStorage.getItem('fastdrop_transfer_history');
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      return [];
    }
  }

  function addHistoryEntry(entry) {
    try {
      const list = getTransferHistory();
      const newEntry = {
        id: 'tx_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
        fileName: entry.fileName || 'Files',
        fileCount: entry.fileCount || 1,
        totalBytes: entry.totalBytes || 0,
        direction: entry.direction || 'sent', // 'sent' | 'received'
        peerName: entry.peerName || 'Device',
        peerAvatar: entry.peerAvatar || 'laptop',
        status: entry.status || 'completed', // 'completed' | 'failed' | 'cancelled'
        timestamp: Date.now(),
        durationSec: entry.durationSec || 0,
        speedMbps: entry.speedMbps || 0,
        encrypted: entry.encrypted !== false,
      };
      list.unshift(newEntry);
      if (list.length > 200) list.pop();
      localStorage.setItem('fastdrop_transfer_history', JSON.stringify(list));
      try {
        renderTransferHistory(appState.historyFilter);
      } catch (renderErr) {
        console.warn('renderTransferHistory error:', renderErr);
      }
      return newEntry;
    } catch (e) {
      console.warn('Failed to add transfer history entry:', e);
      return null;
    }
  }

  function recordTransferHistory(entry) {
    return addHistoryEntry(entry);
  }

  function clearTransferHistory() {
    if (confirm('Clear all transfer history? (Downloaded files will not be deleted)')) {
      localStorage.removeItem('fastdrop_transfer_history');
      renderTransferHistory(appState.historyFilter);
    }
  }

  function renderTransferHistory(filter = 'all') {
    const container = el.historyItemsContainer;
    if (!container) return;

    const allHistory = getTransferHistory();
    const filtered = allHistory.filter((item) => {
      if (filter === 'all') return true;
      if (filter === 'sent') return item.direction === 'sent';
      if (filter === 'received') return item.direction === 'received';
      if (filter === 'completed') return item.status === 'completed';
      if (filter === 'failed') return item.status === 'failed';
      if (filter === 'cancelled') return item.status === 'cancelled';
      return true;
    });

    if (filtered.length === 0) {
      container.innerHTML = `
        <div style="text-align:center; padding:2.5rem 1rem; color:var(--text-muted); background:var(--surface-card); border-radius:var(--r-md); border:1px solid var(--border-subtle);">
          <div style="font-size:2rem; margin-bottom:0.5rem;"><svg class="ic" viewBox="0 0 24 24" style="width:36px; height:36px;" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></div>
          <p style="font-size:0.85rem; margin:0;">No transfer history found.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = '';
    filtered.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'history-card';

      const date = new Date(item.timestamp);
      const isToday = new Date().toDateString() === date.toDateString();
      const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const dateDisplay = isToday ? `Today ${timeStr}` : `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${timeStr}`;

      const statusIcon = item.status === 'completed'
        ? `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:14px; height:14px; color:var(--success);"><polyline points="20 6 9 17 4 12"/></svg>`
        : item.status === 'failed'
        ? `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:14px; height:14px; color:var(--danger);"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`
        : `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:14px; height:14px; color:var(--warning);"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>`;
      const directionPrefix = item.direction === 'sent' ? 'Sent to' : 'Received from';

      card.innerHTML = `
        <div class="history-card-top">
          <div class="history-card-file" style="display:flex; align-items:center; gap:6px;">
            <span>${statusIcon}</span>
            <span title="${escapeHtml(item.fileName)}">${escapeHtml(item.fileName)}</span>
          </div>
          <span class="history-status-badge ${item.status}">${item.status}</span>
        </div>
        <div class="history-card-meta" style="margin-top:6px;">
          <div class="history-peer-info" style="display:flex; align-items:center; gap:6px;">
            <span>${formatBytes(item.totalBytes)}</span>
            <span>•</span>
            <span style="display:inline-flex; align-items:center; gap:4px;">
              ${directionPrefix} <span style="display:inline-flex; width:16px; height:16px; vertical-align:middle;">${getDeviceSvg(item.peerAvatar || 'laptop')}</span> ${escapeHtml(item.peerName)}
            </span>
          </div>
          <div>${dateDisplay}</div>
        </div>
        ${item.speedMbps > 0 || item.encrypted ? `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px; font-size:0.72rem; color:var(--text-muted);">
            <span>${item.speedMbps > 0 ? `${item.speedMbps.toFixed(1)} MB/s • ${item.durationSec || 1}s` : ''}</span>
            ${item.encrypted ? `<span class="e2ee-badge" style="font-size:0.65rem; display:inline-flex; align-items:center; gap:4px;"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:11px; height:11px;"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> E2EE</span>` : ''}
          </div>
        ` : ''}
      `;
      container.appendChild(card);
    });
  }

  if (el.btnHistoryToggle) {
    el.btnHistoryToggle.addEventListener('click', () => {
      renderTransferHistory(appState.historyFilter);
      showView('history');
    });
  }
  if (el.btnBackFromHistory) {
    el.btnBackFromHistory.addEventListener('click', () => showView('home'));
  }
  if (el.btnClearHistory) {
    el.btnClearHistory.addEventListener('click', clearTransferHistory);
  }

  if (el.historyFilterPills) {
    el.historyFilterPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        el.historyFilterPills.forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        appState.historyFilter = pill.dataset.historyFilter || 'all';
        renderTransferHistory(appState.historyFilter);
      });
    });
  }
