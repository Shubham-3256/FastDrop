// =========================================================================
  // 7. FILE SELECTION & MULTI-FILE QUEUE MANAGEMENT
  // =========================================================================
  el.btnHomeSend.addEventListener('click', async () => {
    appState.mode = 'sender';
    showView('select');

    // Auto-open native file picker on Desktop if queue empty
    if (isTauri && appState.queueFiles.length === 0) {
      try {
        const picked = await invokeTauri('pick_files');
        if (picked && picked.length > 0) {
          picked.forEach((p) => {
            appState.queueFiles.push({
              file: null,
              name: p.relative_name,
              size: p.size_bytes,
              type: 'application/octet-stream',
              category: categorizeFile(p.relative_name, ''),
              status: 'pending',
              absolutePath: p.absolute_path,
            });
          });
          renderSelectedQueue();
        }
      } catch (e) {}
    }
  });

  // Drop zone events
  el.dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.dropZone.classList.add('dragover');
  });
  el.dropZone.addEventListener('dragleave', () => el.dropZone.classList.remove('dragover'));
  el.dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    el.dropZone.classList.remove('dragover');
    if (e.dataTransfer && e.dataTransfer.files) {
      addFilesToQueue(Array.from(e.dataTransfer.files));
    }
  });
  el.dropZone.addEventListener('click', () => el.fileInputNative.click());
  el.btnAddFiles.addEventListener('click', () => el.fileInputNative.click());

  // Folder support via webkitdirectory if available
  el.btnAddFolder.addEventListener('click', () => {
    const folderInput = document.createElement('input');
    folderInput.type = 'file';
    folderInput.webkitdirectory = true;
    folderInput.multiple = true;
    folderInput.onchange = (e) => {
      if (e.target.files) addFilesToQueue(Array.from(e.target.files));
    };
    folderInput.click();
  });

  el.fileInputNative.addEventListener('change', (e) => {
    if (e.target.files) {
      addFilesToQueue(Array.from(e.target.files));
      el.fileInputNative.value = '';
    }
  });

  function addFilesToQueue(files) {
    if (!files || files.length === 0) return;

    files.forEach((file) => {
      const category = categorizeFile(file.name, file.type);
      appState.queueFiles.push({
        file,
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        category,
        status: 'pending',
        priority: 'normal', // 'high' | 'normal' | 'low'
      });
    });

    renderSelectedQueue();
  }

  function removeFileFromQueue(index) {
    appState.queueFiles.splice(index, 1);
    renderSelectedQueue();
  }

  el.btnClearAllFiles.addEventListener('click', () => {
    appState.queueFiles = [];
    renderSelectedQueue();
  });

  function renderSelectedQueue() {
    const list = el.selectedFileList;
    list.innerHTML = '';

    const filtered = appState.queueFiles.filter((item) => {
      if (appState.activeCategory === 'all') return true;
      return item.category === appState.activeCategory;
    });

    el.selectedFilesCount.textContent = appState.queueFiles.length;

    if (appState.queueFiles.length === 0) {
      el.selectedItemsSection.classList.add('hidden');
      return;
    }

    el.selectedItemsSection.classList.remove('hidden');

    const totalBytes = appState.queueFiles.reduce((acc, f) => acc + f.size, 0);
    el.selectedTotalSize.textContent = formatBytes(totalBytes);

    filtered.forEach((item, idx) => {
      const actualIndex = appState.queueFiles.indexOf(item);
      const card = document.createElement('div');
      card.className = 'file-item-card';

      const prio = item.priority || 'normal';
      const prioDot = `<span class="prio-dot prio-dot-${prio}"></span>`;

      const isImg = item.file && item.file.type && item.file.type.startsWith('image/');
      let thumbHtml = getFileIcon(item.name, item.type);
      if (isImg) {
        if (!item.thumbUrl) {
          try { item.thumbUrl = URL.createObjectURL(item.file); } catch (e) {}
        }
        if (item.thumbUrl) {
          thumbHtml = `<img src="${item.thumbUrl}" alt="" class="file-thumb-preview-img" style="width:100%; height:100%; object-fit:cover; border-radius:9px;">`;
        }
      }

      card.innerHTML = `
        <div class="file-item-left">
          <div class="file-icon-thumb">${thumbHtml}</div>
          <div class="file-item-info">
            <div class="file-name-text" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div>
            <div class="file-sub-text">${formatBytes(item.size)} • ${capitalize(item.category)}</div>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <button type="button" class="priority-pill ${prio} btn-toggle-file-prio" title="Click to cycle priority: High, Normal, Low">
            ${prioDot} <span class="prio-text">${prio.toUpperCase()}</span>
          </button>
          <button type="button" class="btn-remove-item" title="Remove" aria-label="Remove file"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:16px; height:16px;"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
        </div>
      `;

      card.querySelector('.btn-toggle-file-prio').addEventListener('click', () => {
        if (item.priority === 'normal') item.priority = 'high';
        else if (item.priority === 'high') item.priority = 'low';
        else item.priority = 'normal';
        renderSelectedQueue();
      });

      card.querySelector('.btn-remove-item').addEventListener('click', () => {
        removeFileFromQueue(actualIndex);
      });

      list.appendChild(card);
    });
  }

  // Category filter tabs
  el.categoryFilterPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      el.categoryFilterPills.forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      appState.activeCategory = pill.dataset.category || 'all';
      renderSelectedQueue();
    });
  });

  el.btnContinueToDiscovery.addEventListener('click', () => {
    if (appState.queueFiles.length === 0) {
      alert('Please select at least one file to continue.');
      return;
    }
    startDiscoveryScreen();
  });
