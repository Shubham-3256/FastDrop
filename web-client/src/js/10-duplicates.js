// =========================================================================
  // DUPLICATE FILE DETECTION SYSTEM
  // =========================================================================
  function getReceivedFilesRegistry() {
    try {
      const stored = localStorage.getItem('fastdrop_received_registry');
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      return [];
    }
  }

  function recordReceivedFile(name, size) {
    const reg = getReceivedFilesRegistry();
    const existingIdx = reg.findIndex((r) => r.name === name);
    if (existingIdx !== -1) {
      reg[existingIdx] = { name, size, time: Date.now() };
    } else {
      reg.push({ name, size, time: Date.now() });
    }
    if (reg.length > 500) reg.shift();
    localStorage.setItem('fastdrop_received_registry', JSON.stringify(reg));
  }

  function getUniqueFileName(name, existingNames = []) {
    const dotIndex = name.lastIndexOf('.');
    const base = dotIndex !== -1 ? name.substring(0, dotIndex) : name;
    const ext = dotIndex !== -1 ? name.substring(dotIndex) : '';

    let counter = 1;
    let candidate = `${base} (${counter})${ext}`;
    while (existingNames.includes(candidate)) {
      counter++;
      candidate = `${base} (${counter})${ext}`;
    }
    return candidate;
  }

  async function checkDuplicateAndResolve(file) {
    const registry = getReceivedFilesRegistry();
    const existing = registry.find((r) => r.name === file.fileName);
    if (!existing) {
      recordReceivedFile(file.fileName, file.size);
      return { action: 'save', finalName: file.fileName };
    }

    return new Promise((resolve) => {
      const dupModal = el.modalDuplicatePrompt;
      const dupName = el.dupFileName;
      const dupMeta = el.dupFileMeta;
      const btnReplace = el.btnDupReplace;
      const btnKeepBoth = el.btnDupKeepBoth;
      const btnSkip = el.btnDupSkip;

      dupName.textContent = file.fileName;
      dupMeta.textContent = `${formatBytes(file.size)} • File already exists`;
      dupModal.classList.remove('hidden');

      // Auto-fallback timeout so transfer never hangs if user doesn't tap dialog
      const autoTimer = setTimeout(() => {
        cleanup();
        const existingNames = registry.map((r) => r.name);
        const uniqueName = getUniqueFileName(file.fileName, existingNames);
        recordReceivedFile(uniqueName, file.size);
        resolve({ action: 'keep_both', finalName: uniqueName });
      }, 6000);

      function cleanup() {
        clearTimeout(autoTimer);
        dupModal.classList.add('hidden');
        btnReplace.onclick = null;
        btnKeepBoth.onclick = null;
        btnSkip.onclick = null;
      }

      btnReplace.onclick = () => {
        cleanup();
        recordReceivedFile(file.fileName, file.size);
        resolve({ action: 'replace', finalName: file.fileName });
      };

      btnKeepBoth.onclick = () => {
        cleanup();
        const existingNames = registry.map((r) => r.name);
        const uniqueName = getUniqueFileName(file.fileName, existingNames);
        recordReceivedFile(uniqueName, file.size);
        resolve({ action: 'keep_both', finalName: uniqueName });
      };

      btnSkip.onclick = () => {
        cleanup();
        resolve({ action: 'skip', finalName: file.fileName });
      };
    });
  }
