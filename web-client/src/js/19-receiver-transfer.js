// =========================================================================
  // 12. RECEIVER TRANSFER & FILE_AVAILABLE HANDLERS (MULTI-FILE BATCH)
  // =========================================================================
  function handleReceiverTransferStart(data) {
    if (appState.transfer.isSender) return;

    if (appState.view !== 'transfer') {
      setupReceiverTransferView();
    }

    const totalFiles = data.totalFiles || 1;
    const fileIndex = data.fileIndex || 0;
    const batchTotalBytes = data.batchTotalBytes || data.totalBytes || 0;

    appState.receiverBatch.totalFiles = totalFiles;
    if (batchTotalBytes > 0) appState.receiverBatch.totalBytes = batchTotalBytes;

    el.transferScreenTitle.textContent = totalFiles > 1 
      ? `Receiving File ${fileIndex + 1} of ${totalFiles}`
      : 'Receiving File';
    el.queueTotalCount.textContent = totalFiles;
    el.transferQueueSection.classList.remove('hidden');

    el.activeFileName.textContent = data.fileName || 'Receiving stream...';
    el.activeFileMeta.textContent = `${formatBytes(data.totalBytes || 0)} • File ${fileIndex + 1} of ${totalFiles}`;
    el.activeFileIcon.innerHTML = getFileIcon(data.fileName || '');

    // Track in receiver filesMap
    appState.receiverBatch.filesMap.set(fileIndex, {
      name: data.fileName,
      size: data.totalBytes || 0,
      status: 'active',
    });

    renderReceiverTransferQueue(fileIndex);
  }

  function renderReceiverTransferQueue(activeIdx) {
    const list = el.queueItemsList;
    list.innerHTML = '';
    const total = appState.receiverBatch.totalFiles;

    for (let i = 0; i < total; i++) {
      const item = appState.receiverBatch.filesMap.get(i) || {
        name: `File ${i + 1}`,
        size: 0,
        status: i < activeIdx ? 'done' : (i === activeIdx ? 'active' : 'pending'),
      };

      const row = document.createElement('div');
      row.className = `queue-row ${item.status}`;
      row.dataset.queueIdx = i;

      let pillHtml = '<span class="status-pill pending">Pending</span>';
      let progressWidth = '0%';
      if (item.status === 'done') {
        pillHtml = '<span class="status-pill done"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:12px;height:12px;"><polyline points="20 6 9 17 4 12"/></svg> Received</span>';
        progressWidth = '100%';
      } else if (item.status === 'active') {
        pillHtml = '<span class="status-pill active">Receiving...</span>';
      }

      row.innerHTML = `
        <div class="queue-row-top">
          <div style="display:flex; align-items:center; gap:0.5rem; overflow:hidden;">
            <span>${getFileIcon(item.name)}</span>
            <span style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:210px;">${escapeHtml(item.name)}</span>
          </div>
          <div style="display:flex; align-items:center; gap:0.5rem;">
            <span style="color:var(--text-muted); font-size:0.75rem;">${item.size > 0 ? formatBytes(item.size) : ''}</span>
            ${pillHtml}
          </div>
        </div>
        <div class="queue-row-bar">
          <div class="queue-row-bar-fill" style="width:${progressWidth};"></div>
        </div>
      `;
      list.appendChild(row);
    }

    const remaining = Math.max(0, total - (activeIdx + 1));
    el.queueRemainingCount.textContent = `${remaining} remaining`;
  }

  function handleReceiverTransferProgress(data) {
    if (appState.transfer.isSender) {
      // Live desktop sender progress update from local streaming events
      const fileTotal = data.totalBytes || 1;
      const fileIdx = typeof data.fileIndex === 'number' ? data.fileIndex : appState.transfer.currentFileIndex;
      const fileItem = appState.queueFiles[fileIdx] || { size: fileTotal, name: data.fileName };
      const mbps = typeof data.speedMbps === 'number' ? data.speedMbps : 0;
      updateProgressUI(data.transferred, fileTotal, mbps, fileItem, fileIdx, appState.transfer.totalBytes);
      return;
    }

    if (appState.view !== 'transfer') {
      setupReceiverTransferView();
    }
    const fileTotal = data.totalBytes || 1;
    const filePct = Math.min(100, Math.floor((data.transferred / fileTotal) * 100));

    // Update active row in receiver queue
    const activeRow = el.queueItemsList.querySelector(`[data-queue-idx="${data.fileIndex || 0}"]`);
    if (activeRow) {
      const fill = activeRow.querySelector('.queue-row-bar-fill');
      if (fill) fill.style.width = `${filePct}%`;
      const pill = activeRow.querySelector('.status-pill');
      if (pill) {
        pill.className = 'status-pill active';
        pill.textContent = `${filePct}%`;
      }
    }

    // Overall batch progress
    const batchTotal = appState.receiverBatch.totalBytes || fileTotal;
    const overallTransferred = appState.receiverBatch.priorBytes + data.transferred;
    const overallPct = Math.min(100, Math.floor((overallTransferred / (batchTotal || 1)) * 100));

    el.transferProgressFill.style.width = `${overallPct}%`;
    el.transferPercentMetric.textContent = `${overallPct}%`;
    el.transferBytesMetric.textContent = `${formatBytes(overallTransferred)} / ${formatBytes(batchTotal)}`;

    if (typeof data.fileIndex === 'number' && data.fileIndex !== appState.transfer.currentFileIndex) {
      appState.transfer.currentFileIndex = data.fileIndex;
      resetTransferHud(fileTotal);
    }

    const mbps = typeof data.speedMbps === 'number' ? data.speedMbps : 0;
    el.transferSpeedMetric.textContent = `${mbps.toFixed(1)} MB/s`;
    el.transferEtaMetric.textContent = data.etaSeconds > 0 ? `~ ${data.etaSeconds}s remaining` : 'Almost done...';

    const remainingBytes = Math.max(0, fileTotal - data.transferred);
    updateTransferHudMetrics(data.transferred, fileTotal, mbps, remainingBytes, data.etaSeconds);
  }

  async function handleReceiverFileAvailable(data) {
    if (appState.transfer.isSender) return;

    const file = data.file;
    if (!file) {
      console.warn('[RECEIVER] FILE_AVAILABLE event received without file data');
      return;
    }

    completeFileHudChunks();

    const fileIndex = typeof data.fileIndex === 'number' ? data.fileIndex : appState.receiverBatch.receivedFiles.length;
    const totalFiles = data.totalFiles || appState.receiverBatch.totalFiles || 1;
    const rawUrl = data.downloadUrl || `/api/download/${file.fileId}`;
    const downloadUrl = (rawUrl.startsWith('http://') || rawUrl.startsWith('https://'))
      ? rawUrl
      : `${API_BASE}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;

    // 1. Duplicate File Detection & Resolution
    const dupResult = await checkDuplicateAndResolve(file);
    if (dupResult.action === 'skip') {
      console.log(`[DUPLICATE] User skipped receiving "${file.fileName}"`);
      const activeRow = el.queueItemsList.querySelector(`[data-queue-idx="${fileIndex}"]`);
      if (activeRow) {
        activeRow.className = 'queue-row done';
        const pill = activeRow.querySelector('.status-pill');
        if (pill) {
          pill.className = 'status-pill';
          pill.textContent = 'Skipped';
        }
      }
      return;
    }

    if (dupResult.finalName) {
      file.fileName = dupResult.finalName;
    }

    file.downloadUrl = downloadUrl;
    appState.receiverBatch.receivedFiles.push(file);
    appState.receiverBatch.priorBytes += file.size;

    // Mark done in filesMap
    if (appState.receiverBatch.filesMap.has(fileIndex)) {
      const entry = appState.receiverBatch.filesMap.get(fileIndex);
      entry.status = 'done';
    } else {
      appState.receiverBatch.filesMap.set(fileIndex, {
        name: file.fileName,
        size: file.size,
        status: 'done',
      });
    }

    // Update active row in receiver queue to 100% and Received
    const activeRow = el.queueItemsList.querySelector(`[data-queue-idx="${fileIndex}"]`);
    if (activeRow) {
      activeRow.className = 'queue-row done';
      const fill = activeRow.querySelector('.queue-row-bar-fill');
      if (fill) fill.style.width = '100%';
      const pill = activeRow.querySelector('.status-pill');
      if (pill) {
        pill.className = 'status-pill done';
        pill.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:12px;height:12px;"><polyline points="20 6 9 17 4 12"/></svg> Received';
      }
    }

    const isLast = data.isLast === true || 
                   (appState.receiverBatch.receivedFiles.length >= totalFiles) || 
                   (fileIndex + 1 >= totalFiles);

    if (isLast) {
      el.transferProgressFill.style.width = '100%';
      el.transferPercentMetric.textContent = '100%';
      el.transferEtaMetric.textContent = 'Completed';

      const totalBytes = appState.receiverBatch.receivedFiles.reduce((acc, f) => acc + (f.size || 0), 0);
      try {
        recordTransferHistory({
          fileName: appState.receiverBatch.receivedFiles.length === 1 ? appState.receiverBatch.receivedFiles[0].fileName : `${appState.receiverBatch.receivedFiles.length} files`,
          fileCount: appState.receiverBatch.receivedFiles.length,
          totalBytes,
          direction: 'received',
          peerName: appState.pairing.peer || 'Sender',
          peerAvatar: appState.pairing.peerAvatar || 'laptop',
          status: 'completed',
          durationSec: 1,
          speedMbps: appState.transfer.peakSpeedMbps,
          encrypted: Boolean(appState.cryptoSessionKey),
        });
      } catch (histErr) {
        console.warn('Failed to record receiver transfer history:', histErr);
      }

      try {
        // Prompt to trust device if not trusted yet
        maybePromptTrustDevice(appState.pairing.peerDeviceId, appState.pairing.peer, appState.pairing.peerAvatar);
      } catch (trustErr) {
        console.warn('maybePromptTrustDevice error on receiver:', trustErr);
      }

      setTimeout(() => {
        try {
          showCompletionScreen(false, appState.receiverBatch.receivedFiles);
        } catch (showErr) {
          console.error('showCompletionScreen error on receiver:', showErr);
          showView('complete');
        }
      }, 500);
    } else {
      el.activeFileName.textContent = `Completed ${file.fileName}`;
      el.activeFileMeta.textContent = `Waiting for file ${appState.receiverBatch.receivedFiles.length + 1} of ${totalFiles}...`;
    }
  }
