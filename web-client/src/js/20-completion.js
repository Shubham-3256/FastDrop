// =========================================================================
  // 13. COMPLETION SCREEN (MULTI-FILE BATCH SUPPORT)
  // =========================================================================
  function showCompletionScreen(isSender, batch = []) {
    try {
      appState.transfer.status = 'completed';

      const receivedContainer = document.getElementById('complete-received-files-container');
      const receivedList = document.getElementById('received-files-list');
      const receivedCount = document.getElementById('received-files-count');
      const btnDownloadAll = document.getElementById('btn-download-all-received');

      if (isSender) {
        if (el.completeHeadingTitle) el.completeHeadingTitle.textContent = 'Files Sent Successfully';
        const count = appState.queueFiles.length;
        const totalSize = formatBytes(appState.transfer.totalBytes);
        const peer = appState.pairing.peer || 'Receiver';
        if (el.completeSummaryText) {
          el.completeSummaryText.textContent = `${count} file${count > 1 ? 's' : ''} • ${totalSize} transferred to ${peer}.`;
        }

        if (el.completeMediaPreviewBox) el.completeMediaPreviewBox.classList.add('hidden');
        if (el.btnReceiverSaveFile) el.btnReceiverSaveFile.classList.add('hidden');
        if (el.btnReceiverViewFile) el.btnReceiverViewFile.classList.add('hidden');

        if (receivedContainer && receivedList) {
          receivedContainer.classList.remove('hidden');
          const containerHeader = receivedContainer.querySelector('h4');
          if (containerHeader) containerHeader.innerHTML = `Delivered Files (<span id="received-files-count">${count}</span>)`;
          if (btnDownloadAll) btnDownloadAll.classList.add('hidden');

          receivedList.innerHTML = '';
          appState.queueFiles.forEach((f) => {
            const card = document.createElement('div');
            card.className = 'received-file-card';
            card.innerHTML = `
              <div style="display:flex; align-items:center; gap:0.65rem; overflow:hidden; flex:1;">
                <span>${getFileIcon(f.name)}</span>
                <div style="overflow:hidden;">
                  <div style="font-weight:700; font-size:0.82rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:240px;">${escapeHtml(f.name)}</div>
                  <div style="color:var(--text-muted); font-size:0.72rem;">${formatBytes(f.size)} • Verified</div>
                </div>
              </div>
              <span class="status-pill done" style="font-size:0.72rem;">Delivered</span>
            `;
            receivedList.appendChild(card);
          });
        }

        if (el.btnSendMoreFiles) el.btnSendMoreFiles.classList.remove('hidden');
      } else {
        if (el.completeHeadingTitle) el.completeHeadingTitle.textContent = 'Files Received Successfully';
        const files = Array.isArray(batch) ? batch : [batch];
        const count = files.length;
        const totalBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);
        if (el.completeSummaryText) {
          el.completeSummaryText.textContent = `${count} file${count > 1 ? 's' : ''} (${formatBytes(totalBytes)}) received and saved.`;
        }

        if (receivedContainer && receivedList) {
          receivedContainer.classList.remove('hidden');
          const containerHeader = receivedContainer.querySelector('h4');
          if (containerHeader) containerHeader.innerHTML = `Received Files (<span id="received-files-count">${count}</span>)`;
          if (btnDownloadAll) btnDownloadAll.classList.remove('hidden');
          receivedList.innerHTML = '';

          files.forEach((f) => {
            const card = document.createElement('div');
            card.className = 'received-file-card';
            const dUrl = f.downloadUrl || `${API_BASE}/api/download/${f.fileId}`;
            const isMedia = /\.(png|jpe?g|gif|webp|svg|mp4|mov)$/i.test(f.fileName);

            card.innerHTML = `
              <div style="display:flex; align-items:center; gap:0.65rem; overflow:hidden; flex:1;">
                <span>${getFileIcon(f.fileName)}</span>
                <div style="overflow:hidden;">
                  <div style="font-weight:700; font-size:0.82rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:210px;">${escapeHtml(f.fileName)}</div>
                  <div style="color:var(--text-muted); font-size:0.72rem;">${formatBytes(f.size)} • SHA-256 Verified</div>
                </div>
              </div>
              <div style="display:flex; gap:0.4rem;">
                ${isMedia ? `<a href="${dUrl}?view=1" target="_blank" rel="noopener" class="btn btn-secondary btn-sm" style="font-size:0.72rem; padding:0.25rem 0.55rem;">View</a>` : ''}
                <a href="${dUrl}" download="${escapeHtml(f.fileName)}" target="_blank" rel="noopener" class="btn btn-success btn-sm" style="font-size:0.72rem; padding:0.25rem 0.55rem;">Save</a>
              </div>
            `;
            receivedList.appendChild(card);
          });

          if (btnDownloadAll) {
            btnDownloadAll.onclick = () => {
              files.forEach((f, idx) => {
                setTimeout(() => {
                  const a = document.createElement('a');
                  a.href = f.downloadUrl || `${API_BASE}/api/download/${f.fileId}`;
                  a.download = f.fileName;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                }, idx * 250);
              });
            };
          }
        }

        if (files.length === 1 && el.btnReceiverSaveFile) {
          const single = files[0];
          const singleUrl = single.downloadUrl || `${API_BASE}/api/download/${single.fileId}`;
          el.btnReceiverSaveFile.href = singleUrl;
          el.btnReceiverSaveFile.setAttribute('download', single.fileName || 'download');
          el.btnReceiverSaveFile.classList.remove('hidden');
          if (/\.(png|jpe?g|gif|webp|svg|mp4|mov)$/i.test(single.fileName) && el.btnReceiverViewFile) {
            el.btnReceiverViewFile.href = `${singleUrl}?view=1`;
            el.btnReceiverViewFile.classList.remove('hidden');
          } else if (el.btnReceiverViewFile) {
            el.btnReceiverViewFile.classList.add('hidden');
          }
        } else {
          if (el.btnReceiverSaveFile) el.btnReceiverSaveFile.classList.add('hidden');
          if (el.btnReceiverViewFile) el.btnReceiverViewFile.classList.add('hidden');
        }
        if (el.btnSendMoreFiles) el.btnSendMoreFiles.classList.add('hidden');
      }

      if (el.checkIntegrityLabel) {
        el.checkIntegrityLabel.textContent = 'All files SHA-256 verified and secured';
      }
    } catch (err) {
      console.error('showCompletionScreen render error:', err);
    } finally {
      showView('complete');
    }
  }

  el.btnSendMoreFiles.addEventListener('click', () => {
    appState.queueFiles = [];
    appState.mode = 'sender';
    renderSelectedQueue();
    showView('select');
  });

  el.btnDoneComplete.addEventListener('click', () => {
    appState.queueFiles = [];
    appState.mode = null;
    appState.pairing.status = 'idle';
    appState.transfer.status = 'idle';
    restoreDeviceSse();
    showView('home');
  });
