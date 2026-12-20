const path = require('node:path');
const { createHash } = require('node:crypto');
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');

function getWindowIconPath(app, variant = "main") {
  const vision = variant === 'vision';
  const source = path.join(__dirname, vision ? 'vision-icon.ico' : 'icon.ico');
  if (process.platform !== 'win32') return source;
  // Windows Shell cannot resolve an icon resource inside app.asar.
  try {
    const bytes = readFileSync(source);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    const directory = path.join(app.getPath('userData'), 'branding');
    const icon = path.join(directory, `nynx-${vision ? "vision-" : ""}${hash}.ico`);
    mkdirSync(directory, { recursive: true });
    if (!existsSync(icon)) writeFileSync(icon, bytes);
    return icon;
  } catch {
    // Branding must never prevent startup or access to the updater.
    return source;
  }
}

function applyTaskbarBranding(window, app, appId) {
  if (process.platform !== 'win32') return;
  const vision = appId === 'com.pokemmo.dexoverlay' || /^NYNX VISION/.test(window.getTitle?.() ?? '');
  const icon = getWindowIconPath(app, vision ? 'vision' : 'main');
  if (vision) appId = 'com.pokemmo.dexoverlay';
  window.setIcon(icon);
  const executable = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  const developmentArgs = app.isPackaged ? '' : ` "${app.getAppPath()}"`;
  const overlayArgs = appId === 'com.pokemmo.dexoverlay' ? ' --overlay' : '';
  window.setAppDetails({
    appId, appIconPath: icon, appIconIndex: 0,
    relaunchCommand: `"${executable}"${developmentArgs}${overlayArgs}`,
    relaunchDisplayName: appId === 'com.pokemmo.dexoverlay' ? 'NYNX VISION' : 'Nynx',
  });
}

module.exports = { getWindowIconPath, applyTaskbarBranding };
