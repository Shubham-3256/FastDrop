  // =========================================================================
  // DEVICE PROFILE SYSTEM
  // =========================================================================
  let selectedAvatarInModal = myDeviceInfo.avatar || 'laptop';

  function updateProfileUI() {
    const avatarSvg = getDeviceSvg(myDeviceInfo.avatar || 'laptop');
    if (el.headerDeviceAvatar) el.headerDeviceAvatar.innerHTML = avatarSvg;
    if (el.headerDeviceName) el.headerDeviceName.textContent = myDeviceInfo.name;
    if (el.settingsAvatarDisplay) el.settingsAvatarDisplay.innerHTML = avatarSvg;
    if (el.settingsNameDisplay) el.settingsNameDisplay.textContent = myDeviceInfo.name;
    if (el.settingsDeviceId) el.settingsDeviceId.textContent = `ID: ${myDeviceInfo.id}`;
    const centerNode = document.getElementById('sonar-center-node');
    if (centerNode) {
      centerNode.title = `Your Device: ${myDeviceInfo.name}`;
      centerNode.innerHTML = `<div class="sonar-beacon-ping"></div>${avatarSvg}`;
    }
  }

  function openProfileModal() {
    if (!el.modalDeviceProfile) return;
    el.inputDeviceNickname.value = myDeviceInfo.name || 'My Device';
    selectedAvatarInModal = myDeviceInfo.avatar || 'laptop';

    const avatarButtons = el.avatarPickerGrid.querySelectorAll('.avatar-choice-btn');
    avatarButtons.forEach((btn) => {
      const btnAvatar = btn.dataset.avatar;
      // Compare by key or normalized device type
      const isMatch = btnAvatar === selectedAvatarInModal || 
        (btnAvatar === 'laptop' && (selectedAvatarInModal === '💻' || !selectedAvatarInModal)) ||
        (btnAvatar === 'phone' && selectedAvatarInModal === '📱') ||
        (btnAvatar === 'desktop' && (selectedAvatarInModal === '🖥️' || selectedAvatarInModal === '🖥')) ||
        (btnAvatar === 'lightning' && selectedAvatarInModal === '⚡') ||
        (btnAvatar === 'rocket' && selectedAvatarInModal === '🚀') ||
        (btnAvatar === 'shield' && (selectedAvatarInModal === '🛡️' || selectedAvatarInModal === '🛡')) ||
        (btnAvatar === 'node' && (selectedAvatarInModal === '📦' || selectedAvatarInModal === '🎧'));

      if (isMatch) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    el.modalDeviceProfile.classList.remove('hidden');
    el.inputDeviceNickname.focus();
  }

  function closeProfileModal() {
    if (el.modalDeviceProfile) el.modalDeviceProfile.classList.add('hidden');
  }

  if (el.btnProfileToggle) el.btnProfileToggle.addEventListener('click', openProfileModal);
  if (el.btnEditProfileSettings) el.btnEditProfileSettings.addEventListener('click', openProfileModal);
  if (el.btnCloseProfileModal) el.btnCloseProfileModal.addEventListener('click', closeProfileModal);
  if (el.btnCancelProfile) el.btnCancelProfile.addEventListener('click', closeProfileModal);

  if (el.avatarPickerGrid) {
    el.avatarPickerGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.avatar-choice-btn');
      if (!btn) return;
      el.avatarPickerGrid.querySelectorAll('.avatar-choice-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedAvatarInModal = btn.dataset.avatar;
    });
  }

  if (el.btnSaveProfile) {
    el.btnSaveProfile.addEventListener('click', () => {
      const newName = (el.inputDeviceNickname.value || '').trim() || myDeviceInfo.name;
      const newAvatar = selectedAvatarInModal || myDeviceInfo.avatar;

      myDeviceInfo.name = newName;
      myDeviceInfo.avatar = newAvatar;
      localStorage.setItem('fastdrop_device_name', newName);
      localStorage.setItem('fastdrop_device_avatar', newAvatar);

      appState.receiver.deviceName = newName;
      appState.receiver.deviceAvatar = newAvatar;

      updateProfileUI();
      closeProfileModal();

      // Immediately broadcast profile update across network
      autoRegisterPresence();
    });
  }
