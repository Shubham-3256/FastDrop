// =========================================================================
  // 11. SEQUENTIAL MULTI-FILE UPLOAD ENGINE (SENDER)
  async function startSequentialUpload() {
    appState.transfer.isSender = true;
    appState.transfer.status = 'transferring';
    appState.transfer.currentFileIndex = 0;
    appState.transfer.completedFiles = [];
    appState.transferStartTime = Date.now();

    if (!appState.queueFiles || appState.queueFiles.length === 0) {
      alert('No files selected in queue to send.');
      showView('select');
      return;
    }

    // Unconditionally reset all queue files to pending so the transfer processes all files fresh
    appState.queueFiles.forEach((f) => {
      f.status = 'pending';
    });

    const totalBytesAll = appState.queueFiles.reduce((acc, f) => acc + f.size, 0);
    appState.transfer.totalBytes = totalBytesAll;
    appState.transfer.transferredBytes = 0;
    appState.transfer.priorBytes = 0;

    el.transferScreenTitle.textContent = appState.queueFiles.length > 1 ? 'Sending Files' : 'Sending File';
    el.transferPeerName.textContent = appState.pairing.peer || 'Connected Peer';
    if (el.transferPeerIcon) {
      el.transferPeerIcon.innerHTML = getDeviceSvg(appState.pairing.peerAvatar || 'laptop');
    }
    el.queueTotalCount.textContent = appState.queueFiles.length;
    el.transferQueueSection.classList.remove('hidden');

    renderTransferQueueList();
    showView('transfer');

    // Priority-governed loop: picks highest-priority pending file next
    const priorityWeight = { high: 3, normal: 2, low: 1 };

    while (appState.transfer.status === 'transferring') {
      const pendingFiles = appState.queueFiles.filter((f) => f.status === 'pending');
      if (pendingFiles.length === 0) break;

      // Sort pending files strictly by priority: High (3) > Normal (2) > Low (1)
      pendingFiles.sort((a, b) => {
        const wa = priorityWeight[a.priority || 'normal'] || 2;
        const wb = priorityWeight[b.priority || 'normal'] || 2;
        return wb - wa;
      });

      const fileItem = pendingFiles[0];
      const actualIndex = appState.queueFiles.indexOf(fileItem);
      appState.transfer.currentFileIndex = actualIndex;

      fileItem.status = 'active';
      renderTransferQueueList();

      el.activeFileName.textContent = fileItem.name;
      const completedCount = appState.transfer.completedFiles.length;
      const totalFilesCount = appState.queueFiles.length;
      const isLastFile = (completedCount + 1 >= totalFilesCount);
      const sequentialIndex = completedCount;

      el.activeFileMeta.textContent = `${formatBytes(fileItem.size)} • File ${completedCount + 1} of ${totalFilesCount}`;
      el.activeFileIcon.innerHTML = getFileIcon(fileItem.name);

      resetTransferHud(fileItem.size);

      try {
        const completedFileInfo = await uploadSingleFile(
          fileItem,
          actualIndex,
          totalFilesCount,
          totalBytesAll,
          isLastFile,
          sequentialIndex
        );
        completeFileHudChunks();
        fileItem.status = 'done';
        appState.transfer.completedFiles.push(completedFileInfo);
        appState.transfer.priorBytes += fileItem.size;
        renderTransferQueueList();
      } catch (err) {
        if (appState.transfer.status === 'cancelled') {
          console.log('Upload intentionally cancelled');
          try {
            recordTransferHistory({
              fileName: fileItem.name,
              fileCount: appState.queueFiles.length,
              totalBytes: appState.transfer.priorBytes,
              direction: 'sent',
              peerName: appState.pairing.peer,
              peerAvatar: appState.pairing.peerAvatar,
              status: 'cancelled',
              durationSec: Math.max(1, Math.round((Date.now() - appState.transferStartTime) / 1000)),
              speedMbps: appState.transfer.peakSpeedMbps,
              encrypted: Boolean(appState.cryptoSessionKey),
            });
          } catch (e) {}
          return;
        }
        try {
          recordTransferHistory({
            fileName: fileItem.name,
            fileCount: appState.queueFiles.length,
            totalBytes: appState.transfer.priorBytes,
            direction: 'sent',
            peerName: appState.pairing.peer,
            peerAvatar: appState.pairing.peerAvatar,
            status: 'failed',
            durationSec: Math.max(1, Math.round((Date.now() - appState.transferStartTime) / 1000)),
            speedMbps: appState.transfer.peakSpeedMbps,
            encrypted: Boolean(appState.cryptoSessionKey),
          });
        } catch (e) {}
        alert(`Failed to transfer file "${fileItem.name}": ${err.message}`);
        showView('select');
        return;
      }
    }

    if (appState.transfer.status === 'transferring') {
      const durationSec = Math.max(1, Math.round((Date.now() - appState.transferStartTime) / 1000));
      const avgSpeed = (totalBytesAll / (1024 * 1024)) / durationSec;

      // Ensure UI progress bar and metrics show 100% complete
      el.transferProgressFill.style.width = '100%';
      el.transferPercentMetric.textContent = '100%';
      el.transferBytesMetric.textContent = `${formatBytes(totalBytesAll)} / ${formatBytes(totalBytesAll)}`;
      el.transferEtaMetric.textContent = 'Completed';
      completeFileHudChunks();

      try {
        recordTransferHistory({
          fileName: appState.queueFiles.length === 1 ? appState.queueFiles[0].name : `${appState.queueFiles.length} files`,
          fileCount: appState.queueFiles.length,
          totalBytes: totalBytesAll,
          direction: 'sent',
          peerName: appState.pairing.peer,
          peerAvatar: appState.pairing.peerAvatar,
          status: 'completed',
          durationSec,
          speedMbps: Math.max(appState.transfer.peakSpeedMbps, avgSpeed),
          encrypted: Boolean(appState.cryptoSessionKey),
        });
      } catch (histErr) {
        console.warn('Failed to record transfer history:', histErr);
      }

      try {
        // Prompt to trust device if not trusted yet
        maybePromptTrustDevice(appState.pairing.peerDeviceId, appState.pairing.peer, appState.pairing.peerAvatar);
      } catch (trustErr) {
        console.warn('maybePromptTrustDevice error:', trustErr);
      }

      setTimeout(() => {
        try {
          showCompletionScreen(true);
        } catch (showErr) {
          console.error('showCompletionScreen error:', showErr);
          showView('complete');
        }
      }, 400);
    }
  }

  async function uploadSingleFile(fileItem, fileIndex, totalFilesCount, totalBytesAll, isLast = false, sequentialIndex = 0) {
    if (isTauri && fileItem.absolutePath && !fileItem.file) {
      // Desktop Native File Upload via direct disk streaming
      return api.uploadLocalFile(
        appState.pairing.pin,
        fileItem,
        fileIndex,
        totalFilesCount,
        totalBytesAll,
        isLast,
        sequentialIndex
      ).then((fileInfo) => {
        updateProgressUI(fileItem.size, fileItem.size, 0, fileItem, fileIndex, totalBytesAll);
        return fileInfo;
      });
    }

    // Direct binary stream for maximum throughput and 100% cross-device compatibility
    const filePayload = fileItem.file;

    return new Promise((resolve, reject) => {
      appState.transfer.activeXhr = api.uploadFileStream(
        appState.pairing.pin,
        { ...fileItem, file: filePayload },
        fileIndex,
        totalFilesCount,
        totalBytesAll,
        (loadedBytes, fileTotal, speedRateMbps) => {
          updateProgressUI(loadedBytes, fileTotal, speedRateMbps, fileItem, fileIndex, totalBytesAll);
        },
        (fileInfo) => {
          appState.transfer.activeXhr = null;
          updateProgressUI(fileItem.size, fileItem.size, 0, fileItem, fileIndex, totalBytesAll);
          resolve(fileInfo);
        },
        (err) => {
          appState.transfer.activeXhr = null;
          reject(err);
        },
        isLast,
        sequentialIndex
      );
    });
  }

  function updateProgressUI(loadedBytes, fileTotal, speedRateMbps, fileItem, fileIndex, totalBytesAll) {
    const overallLoaded = appState.transfer.priorBytes + loadedBytes;
    const overallPct = Math.min(100, Math.floor((overallLoaded / (totalBytesAll || 1)) * 100));

    el.transferProgressFill.style.width = `${overallPct}%`;
    el.transferPercentMetric.textContent = `${overallPct}%`;
    el.transferBytesMetric.textContent = `${formatBytes(overallLoaded)} / ${formatBytes(totalBytesAll)}`;
    if (speedRateMbps > 0) {
      el.transferSpeedMetric.textContent = `${speedRateMbps.toFixed(1)} MB/s`;
    }

    const remainingBytes = Math.max(0, totalBytesAll - overallLoaded);
    const etaSec = speedRateMbps > 0 ? Math.round((remainingBytes / (1024 * 1024)) / speedRateMbps) : 0;
    el.transferEtaMetric.textContent = etaSec > 0 ? `~ ${etaSec}s remaining` : 'Completing...';

    updateTransferHudMetrics(loadedBytes, fileItem ? fileItem.size : loadedBytes, speedRateMbps, remainingBytes, etaSec);

    // Update active row in sender queue
    const activeRow = el.queueItemsList.querySelector(`[data-queue-idx="${fileIndex}"]`);
    if (activeRow) {
      const filePct = Math.min(100, Math.floor((loadedBytes / (fileItem.size || 1)) * 100));
      const fill = activeRow.querySelector('.queue-row-bar-fill');
      if (fill) fill.style.width = `${filePct}%`;
      const pill = activeRow.querySelector('.status-pill');
      if (pill) {
        pill.className = 'status-pill active';
        pill.textContent = `${filePct}%`;
      }
    }
  }

  function renderTransferQueueList() {
    const list = el.queueItemsList;
    list.innerHTML = '';

    const remaining = appState.queueFiles.filter((f) => f.status === 'pending').length;
    el.queueRemainingCount.textContent = `${remaining} remaining`;

    appState.queueFiles.forEach((f, idx) => {
      const row = document.createElement('div');
      row.className = `queue-row ${f.status || 'pending'}`;
      row.dataset.queueIdx = idx;

      let pillHtml = '<span class="status-pill pending">Pending</span>';
      let progressWidth = '0%';
      if (f.status === 'done') {
        pillHtml = '<span class="status-pill done"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:12px;height:12px;"><polyline points="20 6 9 17 4 12"/></svg> Sent</span>';
        progressWidth = '100%';
      } else if (f.status === 'active') {
        pillHtml = '<span class="status-pill active">Sending...</span>';
      }

      const prio = f.priority || 'normal';
      const prioDot = `<span class="prio-dot prio-dot-${prio}"></span>`;

      const prioControlsHtml = f.status === 'pending' ? `
        <span class="priority-pill ${prio}" style="font-size:0.65rem; padding:1px 6px;">${prioDot} ${prio.toUpperCase()}</span>
        <div class="priority-actions">
          <button type="button" class="btn-priority-step btn-prio-up" title="Increase Priority" aria-label="Increase Priority"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:11px;height:11px;"><polyline points="18 15 12 9 6 15"/></svg></button>
          <button type="button" class="btn-priority-step btn-prio-down" title="Decrease Priority" aria-label="Decrease Priority"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:11px;height:11px;"><polyline points="6 9 12 15 18 9"/></svg></button>
        </div>
      ` : '';

      row.innerHTML = `
        <div class="queue-row-top">
          <div style="display:flex; align-items:center; gap:0.5rem; overflow:hidden;">
            <span>${getFileIcon(f.name)}</span>
            <span style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:180px;">${escapeHtml(f.name)}</span>
          </div>
          <div style="display:flex; align-items:center; gap:0.4rem;">
            <span style="color:var(--text-muted); font-size:0.75rem;">${formatBytes(f.size)}</span>
            ${prioControlsHtml}
            ${pillHtml}
          </div>
        </div>
        <div class="queue-row-bar">
          <div class="queue-row-bar-fill" style="width:${progressWidth};"></div>
        </div>
      `;

      if (f.status === 'pending') {
        const upBtn = row.querySelector('.btn-prio-up');
        const downBtn = row.querySelector('.btn-prio-down');
        if (upBtn) {
          upBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (f.priority === 'low') f.priority = 'normal';
            else if (f.priority === 'normal') f.priority = 'high';
            renderTransferQueueList();
          });
        }
        if (downBtn) {
          downBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (f.priority === 'high') f.priority = 'normal';
            else if (f.priority === 'normal') f.priority = 'low';
            renderTransferQueueList();
          });
        }
      }

      list.appendChild(row);
    });
  }

  function cancelActiveTransfer() {
    appState.transfer.status = 'cancelled';
    if (appState.transfer.activeXhr) {
      appState.transfer.activeXhr.abort();
      appState.transfer.activeXhr = null;
    }
    sseManager.disconnect();

    recordTransferHistory({
      fileName: appState.transfer.currentFile ? appState.transfer.currentFile.name : 'Transfer',
      fileCount: appState.queueFiles.length,
      totalBytes: appState.transfer.priorBytes,
      direction: appState.transfer.isSender ? 'sent' : 'received',
      peerName: appState.pairing.peer,
      peerAvatar: appState.pairing.peerAvatar || 'laptop',
      status: 'cancelled',
      durationSec: Math.max(1, Math.round((Date.now() - (appState.transferStartTime || Date.now())) / 1000)),
      speedMbps: 0,
      encrypted: Boolean(appState.cryptoSessionKey),
    });
  }

  el.btnCancelTransfer.addEventListener('click', () => {
    if (confirm('Cancel file transfer?')) {
      cancelActiveTransfer();
      showView('home');
    }
  });
