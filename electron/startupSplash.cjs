const path = require('node:path');
function createStartupSplash({ BrowserWindow, icon }) {
  const window = new BrowserWindow({ width: 420, height: 300, frame: false, resizable: false,
    minimizable: false, maximizable: false, skipTaskbar: true, show: false, icon,
    backgroundColor: '#090d14', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  let closed = false;
  const close = () => { if (closed) return; closed = true; clearTimeout(timeout); if (!window.isDestroyed()) window.destroy(); };
  const timeout = setTimeout(close, 10000); timeout.unref();
  window.once('ready-to-show', () => { if (!closed && !window.isDestroyed()) window.showInactive(); });
  window.webContents.once('did-fail-load', close);
  window.loadFile(path.join(__dirname, 'splash.html')).catch(close);
  return { close };
}
function showVisionStartupSplash({ BrowserWindow, icon, openHud }) {
  return new Promise(resolve => {
    const window = new BrowserWindow({
      width: 540, height: 348, frame: false, transparent: true, hasShadow: false,
      resizable: false, skipTaskbar: true, show: false, focusable: false, alwaysOnTop: true, icon,
      backgroundColor: '#00000000',
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
    });
    let fadeTimer;
    function finish() {
      if (window.isDestroyed()) return;
      openHud();
      window.destroy();
    }
    const deadline = setTimeout(finish, 5000);
    window.once('closed', () => { clearTimeout(deadline); clearInterval(fadeTimer); resolve(); });
    window.once('ready-to-show', () => {
      window.setIgnoreMouseEvents(true);
      window.showInactive();
      const fadeAt = Date.now() + 2000;
      fadeTimer = setInterval(() => {
        const elapsed = Date.now() - fadeAt;
        if (elapsed < 0 || window.isDestroyed()) return;
        if (elapsed >= 220) finish();
        else window.setOpacity(1 - elapsed / 220);
      }, 25);
    });
    window.loadFile(path.join(__dirname, 'vision-splash.html')).catch(finish);
  });
}
module.exports = { createStartupSplash, showVisionStartupSplash };
