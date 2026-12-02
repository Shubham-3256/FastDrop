/**
 * FastDrop Frontend Build & Watch Pipeline
 * Zero-dependency, ultra-fast (<15ms) bundler that merges modular source files into production assets.
 * 
 * Usage:
 *   node build-frontend.js         (Single build)
 *   node build-frontend.js --watch (Live development auto-rebuild on file changes)
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT_DIR = __dirname;
const WEB_CLIENT_DIR = path.join(ROOT_DIR, 'web-client');
const SRC_CSS_DIR = path.join(WEB_CLIENT_DIR, 'src', 'css');
const SRC_JS_DIR = path.join(WEB_CLIENT_DIR, 'src', 'js');

const OUT_CSS_FILE = path.join(WEB_CLIENT_DIR, 'styles.css');
const OUT_JS_FILE = path.join(WEB_CLIENT_DIR, 'app.js');

function buildCss() {
  const t0 = Date.now();
  if (!fs.existsSync(SRC_CSS_DIR)) {
    console.error(`[Build] CSS source directory not found: ${SRC_CSS_DIR}`);
    return false;
  }

  const cssFiles = fs.readdirSync(SRC_CSS_DIR)
    .filter(f => f.endsWith('.css'))
    .sort();

  let bundled = `/* ==========================================================================\n` +
                `   FASTDROP — VISIONOS ULTRA-PREMIUM GLASSMORPHIC DESIGN SYSTEM\n` +
                `   AUTOMATICALLY GENERATED FROM /web-client/src/css/*.css\n` +
                `   Built at: ${new Date().toISOString()}\n` +
                `   ========================================================================== */\n\n`;

  for (const file of cssFiles) {
    const fullPath = path.join(SRC_CSS_DIR, file);
    const content = fs.readFileSync(fullPath, 'utf-8');
    bundled += `/* --- File: src/css/${file} --- */\n` + content.trim() + '\n\n';
  }

  fs.writeFileSync(OUT_CSS_FILE, bundled, 'utf-8');
  console.log(`[CSS] Bundled ${cssFiles.length} modules -> styles.css (${(bundled.length / 1024).toFixed(1)} KB) in ${Date.now() - t0}ms`);
  return true;
}

function buildJs() {
  const t0 = Date.now();
  if (!fs.existsSync(SRC_JS_DIR)) {
    console.error(`[Build] JS source directory not found: ${SRC_JS_DIR}`);
    return false;
  }

  const jsFiles = fs.readdirSync(SRC_JS_DIR)
    .filter(f => f.endsWith('.js'))
    .sort();

  let bundled = '';

  for (const file of jsFiles) {
    const fullPath = path.join(SRC_JS_DIR, file);
    const content = fs.readFileSync(fullPath, 'utf-8');
    bundled += `// --- Module: src/js/${file} ---\n` + content.trim() + '\n\n';
  }

  fs.writeFileSync(OUT_JS_FILE, bundled, 'utf-8');

  // Verify syntax immediately
  try {
    execSync(`node -c "${OUT_JS_FILE}"`);
  } catch (err) {
    console.error(`[JS Error] Syntax check failed on generated app.js:`, err.message);
    return false;
  }

  console.log(`[JS]  Bundled ${jsFiles.length} modules -> app.js (${(bundled.length / 1024).toFixed(1)} KB) in ${Date.now() - t0}ms`);
  return true;
}

function buildAll() {
  console.log('\n[FastDrop] Building frontend assets...');
  const okCss = buildCss();
  const okJs = buildJs();
  if (okCss && okJs) {
    console.log('[FastDrop] Frontend build completed successfully!\n');
  }
}

// Watch mode support
if (process.argv.includes('--watch')) {
  buildAll();
  console.log('[FastDrop] Watching web-client/src for changes... (Press Ctrl+C to stop)\n');

  let debounceTimer = null;
  const watchHandler = (eventType, filename) => {
    if (!filename) return;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      console.log(`[FastDrop] Detected change in: ${filename}`);
      buildAll();
    }, 80);
  };

  try {
    fs.watch(SRC_CSS_DIR, watchHandler);
    fs.watch(SRC_JS_DIR, watchHandler);
  } catch (e) {
    console.warn('[FastDrop] fs.watch error:', e.message);
  }
} else {
  buildAll();
}
