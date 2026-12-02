/**
 * FASTDROP UNIFIED SVG ICON SYSTEM
 * Precision vector icon library replacing 100% of emojis with consistent, accessible SVG icons.
 * Follows 24x24 viewBox, stroke-width: 2, linecap: round, linejoin: round geometry.
 */

const FastDropIcons = {
  // Device Icons
  devices: {
    laptop: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/><circle cx="12" cy="10" r="1.5" fill="currentColor"/></svg>`,
    phone: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2.5"/><line x1="10" y1="4" x2="14" y2="4"/><circle cx="12" cy="18" r="1" fill="currentColor"/></svg>`,
    tablet: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="2" width="16" height="20" rx="2.5"/><circle cx="12" cy="18" r="1" fill="currentColor"/></svg>`,
    desktop: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
    lightning: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    rocket: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/></svg>`,
    shield: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
    node: `<svg class="ic fd-device-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
  },

  // File Type Icons
  files: {
    image: `<svg class="ic fd-file-icon file-image" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
    video: `<svg class="ic fd-file-icon file-video" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><polygon points="10 9 15 12 10 15"/></svg>`,
    audio: `<svg class="ic fd-file-icon file-audio" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
    document: `<svg class="ic fd-file-icon file-doc" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/></svg>`,
    archive: `<svg class="ic fd-file-icon file-archive" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
    code: `<svg class="ic fd-file-icon file-code" viewBox="0 0 24 24" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
    folder: `<svg class="ic fd-file-icon file-folder" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
    generic: `<svg class="ic fd-file-icon file-generic" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg>`,
  },

  // Network & System Icons
  system: {
    hotspot: `<svg class="ic fd-sys-icon icon-hotspot" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1.25" fill="currentColor"/></svg>`,
    warning: `<svg class="ic fd-sys-icon icon-warning" viewBox="0 0 24 24" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    check: `<svg class="ic fd-sys-icon icon-check" viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
    checkCircle: `<svg class="ic fd-sys-icon icon-check-circle" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
    download: `<svg class="ic fd-sys-icon icon-download" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    upload: `<svg class="ic fd-sys-icon icon-upload" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
    send: `<svg class="ic fd-sys-icon icon-send" viewBox="0 0 24 24" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
    receive: `<svg class="ic fd-sys-icon icon-receive" viewBox="0 0 24 24" aria-hidden="true"><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>`,
    arrowUpRight: `<svg class="ic fd-sys-icon" viewBox="0 0 24 24" aria-hidden="true"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>`,
    arrowDownLeft: `<svg class="ic fd-sys-icon" viewBox="0 0 24 24" aria-hidden="true"><line x1="17" y1="7" x2="7" y2="17"/><polyline points="17 17 7 17 7 7"/></svg>`,
    wifi: `<svg class="ic fd-sys-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>`,
    wifiOff: `<svg class="ic fd-sys-icon" viewBox="0 0 24 24" aria-hidden="true"><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>`,
    shieldCheck: `<svg class="ic fd-sys-icon icon-shield" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
    pulse: `<svg class="ic fd-sys-icon" viewBox="0 0 24 24" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
  }
};

/**
 * Returns a clean SVG string for any device type or avatar identifier.
 * Automatically translates legacy emojis (💻, 📱, etc.) into modern SVGs.
 */
function getDeviceSvg(typeOrAvatar, customClass = '') {
  const raw = (typeOrAvatar || '').toString().toLowerCase().trim();

  let key = 'laptop';
  if (raw.includes('phone') || raw.includes('mobile') || raw.includes('ios') || raw.includes('android') || raw.includes('📱')) {
    key = 'phone';
  } else if (raw.includes('tablet') || raw.includes('ipad')) {
    key = 'tablet';
  } else if (raw.includes('desktop') || raw.includes('mac') || raw.includes('pc') || raw.includes('workstation') || raw.includes('🖥️') || raw.includes('🖥')) {
    key = 'desktop';
  } else if (raw.includes('lightning') || raw.includes('bolt') || raw.includes('⚡')) {
    key = 'lightning';
  } else if (raw.includes('rocket') || raw.includes('fast') || raw.includes('🚀')) {
    key = 'rocket';
  } else if (raw.includes('shield') || raw.includes('secure') || raw.includes('🛡️') || raw.includes('🛡')) {
    key = 'shield';
  } else if (raw.includes('node') || raw.includes('box') || raw.includes('cube') || raw.includes('📦') || raw.includes('🎧')) {
    key = 'node';
  } else if (raw.includes('laptop') || raw.includes('💻')) {
    key = 'laptop';
  }

  const svg = FastDropIcons.devices[key] || FastDropIcons.devices.laptop;
  if (customClass) {
    return svg.replace('class="ic fd-device-icon"', `class="ic fd-device-icon ${customClass}"`);
  }
  return svg;
}

/**
 * Returns a clean SVG string for any file extension or mime type.
 * Completely replaces legacy emoji icons (🖼️, 📄, 🎬, etc.).
 */
function getFileIcon(fileName = '', mimeType = '') {
  const name = String(fileName).toLowerCase();
  const mime = String(mimeType).toLowerCase();

  if (/\.(jpg|jpeg|png|gif|webp|svg|bmp|ico|heic|avif)$/.test(name) || mime.startsWith('image/')) {
    return FastDropIcons.files.image;
  }
  if (/\.(mp4|mkv|mov|avi|webm|flv|wmv|m4v|3gp)$/.test(name) || mime.startsWith('video/')) {
    return FastDropIcons.files.video;
  }
  if (/\.(mp3|wav|ogg|flac|aac|m4a|wma|opus)$/.test(name) || mime.startsWith('audio/')) {
    return FastDropIcons.files.audio;
  }
  if (/\.(pdf|doc|docx|txt|rtf|odt|pages|epub|csv|xlsx|pptx)$/.test(name) || mime.includes('pdf') || mime.includes('document')) {
    return FastDropIcons.files.document;
  }
  if (/\.(zip|tar|gz|7z|rar|bz2|xz|iso|dmg)$/.test(name) || mime.includes('zip') || mime.includes('compressed')) {
    return FastDropIcons.files.archive;
  }
  if (/\.(js|ts|jsx|tsx|rs|py|html|css|json|toml|yaml|yml|c|cpp|h|java|go|sh|bat|ps1|sql|md)$/.test(name)) {
    return FastDropIcons.files.code;
  }
  if (/\.(folder|dir)$/.test(name)) {
    return FastDropIcons.files.folder;
  }
  return FastDropIcons.files.generic;
}
