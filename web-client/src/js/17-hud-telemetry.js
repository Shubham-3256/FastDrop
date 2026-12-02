// =========================================================================
  // LIVE TRANSFER HUD & TELEMETRY ENGINE
  // =========================================================================
  function getOptimalChunkCount(fileSizeBytes) {
    if (!fileSizeBytes || fileSizeBytes < 1024 * 1024) return 16;
    return 24;
  }

  function resetTransferHud(fileSizeBytes) {
    appState.transfer.speedHistory = [0, 0, 0, 0, 0, 0];
    appState.transfer.peakSpeedMbps = 0;
    appState.transfer.chunkCount = getOptimalChunkCount(fileSizeBytes);
    appState.transfer.chunksVerified = 0;

    if (el.hudSpeedVal) el.hudSpeedVal.textContent = '0.0';
    if (el.hudPeakBadge) el.hudPeakBadge.textContent = 'Peak: 0.0 MB/s';
    if (el.hudEtaBadge) el.hudEtaBadge.textContent = 'ETA: --';
    if (el.hudChunkCounter) {
      el.hudChunkCounter.textContent = `0 / ${appState.transfer.chunkCount} chunks`;
    }

    if (el.hudChunkGrid) {
      el.hudChunkGrid.style.gridTemplateColumns = `repeat(${appState.transfer.chunkCount}, 1fr)`;
      el.hudChunkGrid.innerHTML = '';
      for (let i = 0; i < appState.transfer.chunkCount; i++) {
        const cell = document.createElement('div');
        cell.className = 'hud-chunk-cell pending';
        cell.dataset.chunkIdx = i;
        el.hudChunkGrid.appendChild(cell);
      }
    }

    renderSparkline([0, 0, 0, 0], 5);
  }

  function renderSparkline(history, peakVal) {
    if (!el.hudSparklinePath || !el.hudSparklineFill || !el.hudSparklinePoint) return;
    const width = 280;
    const height = 44;
    const topPad = 6;
    const bottomPad = 38;
    const pointsCount = Math.max(history.length, 2);
    const maxVal = Math.max(peakVal || 0, ...history, 2.0);

    const coords = history.map((val, idx) => {
      const x = (idx / (pointsCount - 1)) * width;
      const normalized = Math.min(1, Math.max(0, val / maxVal));
      const y = bottomPad - normalized * (bottomPad - topPad);
      return { x, y };
    });

    let pathD = `M ${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      pathD += ` L ${coords[i].x.toFixed(1)},${coords[i].y.toFixed(1)}`;
    }

    const fillD = `${pathD} L ${width},${height} L 0,${height} Z`;
    el.hudSparklinePath.setAttribute('d', pathD);
    el.hudSparklineFill.setAttribute('d', fillD);

    const last = coords[coords.length - 1];
    el.hudSparklinePoint.setAttribute('cx', last.x.toFixed(1));
    el.hudSparklinePoint.setAttribute('cy', last.y.toFixed(1));
  }

  function updateTransferHudMetrics(loadedBytes, fileTotal, speedRateMbps, remainingBytes, etaSec) {
    const speed = typeof speedRateMbps === 'number' && speedRateMbps >= 0 ? speedRateMbps : 0;
    if (speed > appState.transfer.peakSpeedMbps) {
      appState.transfer.peakSpeedMbps = speed;
    }

    if (el.hudSpeedVal) {
      el.hudSpeedVal.textContent = speed.toFixed(1);
    }
    if (el.hudPeakBadge) {
      el.hudPeakBadge.textContent = `Peak: ${appState.transfer.peakSpeedMbps.toFixed(1)} MB/s`;
    }
    if (el.hudEtaBadge) {
      if (etaSec > 0) {
        const mins = Math.floor(etaSec / 60);
        const secs = etaSec % 60;
        const etaStr = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
        el.hudEtaBadge.textContent = `ETA: ~${etaStr}`;
      } else {
        el.hudEtaBadge.textContent = 'ETA: < 1s';
      }
    }

    if (!appState.transfer.speedHistory) appState.transfer.speedHistory = [0];
    appState.transfer.speedHistory.push(speed);
    if (appState.transfer.speedHistory.length > 22) {
      appState.transfer.speedHistory.shift();
    }
    renderSparkline(appState.transfer.speedHistory, appState.transfer.peakSpeedMbps);

    const totalChunks = appState.transfer.chunkCount || 24;
    const progressFrac = Math.min(1, Math.max(0, loadedBytes / (fileTotal || 1)));
    const doneChunks = Math.min(totalChunks, Math.floor(progressFrac * totalChunks));

    if (el.hudChunkGrid) {
      const cells = el.hudChunkGrid.children;
      for (let i = 0; i < cells.length; i++) {
        if (i < doneChunks) {
          cells[i].className = 'hud-chunk-cell done';
        } else if (i === doneChunks && progressFrac < 1) {
          cells[i].className = 'hud-chunk-cell active';
        } else {
          cells[i].className = 'hud-chunk-cell pending';
        }
      }
    }

    if (el.hudChunkCounter) {
      el.hudChunkCounter.textContent = `${doneChunks} / ${totalChunks} chunks`;
    }
  }

  function completeFileHudChunks() {
    const totalChunks = appState.transfer.chunkCount || 24;
    if (el.hudChunkGrid) {
      const cells = el.hudChunkGrid.children;
      for (let i = 0; i < cells.length; i++) {
        cells[i].className = 'hud-chunk-cell done';
      }
    }
    if (el.hudChunkCounter) {
      el.hudChunkCounter.textContent = `${totalChunks} / ${totalChunks} chunks`;
    }
  }

  function setupReceiverTransferView() {
    appState.transfer.isSender = false;
    appState.transfer.status = 'transferring';
    appState.transfer.peakSpeedMbps = 0;
    appState.receiverBatch = {
      totalFiles: 1,
      totalBytes: 0,
      priorBytes: 0,
      receivedFiles: [],
      filesMap: new Map(),
    };

    el.transferScreenTitle.textContent = 'Receiving Files';
    el.transferPeerName.textContent = appState.pairing.peer || 'Sender Device';
    if (el.transferPeerIcon) {
      el.transferPeerIcon.innerHTML = getDeviceSvg(appState.pairing.peerAvatar || 'laptop');
    }
    el.activeFileName.textContent = 'Waiting for file stream...';
    el.activeFileMeta.textContent = '0 B • Connecting';
    el.transferProgressFill.style.width = '0%';
    el.transferPercentMetric.textContent = '0%';
    el.transferBytesMetric.textContent = '0 B / 0 B';
    el.transferSpeedMetric.textContent = 'Establishing stream...';
    el.transferEtaMetric.textContent = '~ Calculating';
    el.transferQueueSection.classList.add('hidden');

    resetTransferHud(1024 * 1024);

    showView('transfer');
  }
