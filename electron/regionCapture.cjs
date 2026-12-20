function normalizeCaptureRect(rect, size) {
  if (!rect || !['x', 'y', 'width', 'height'].every(key => Number.isFinite(rect[key]))) throw new Error('Invalid screen capture area. Select the area again.');
  const x = Math.max(0, Math.round(rect.x)), y = Math.max(0, Math.round(rect.y));
  const width = Math.min(Math.round(rect.width), size.width - x), height = Math.min(Math.round(rect.height), size.height - y);
  if (width < 24 || height < 24) throw new Error('The capture area must be at least 24 x 24 pixels and fit on the selected display.');
  return { x, y, width, height };
}

function withCaptureTimeout(promise, milliseconds = 20000, message = 'Screen capture timed out. Please try again.') {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), milliseconds); })]).finally(() => clearTimeout(timer));
}

function createRegionCapture({ BrowserWindow, ipcMain, getDisplay, getIcon, preload, html, crop, save, selectionTimeoutMs = 120000, captureTimeoutMs = 20000 }) {
  let active = null;
  const capture = (options = {}, owner) => {
    if (active) return Promise.reject(new Error('A screen selection is already open. Finish it or press Escape to cancel.'));
    return new Promise((resolve, reject) => {
      let selector, timer, phase = 'selecting', settled = false;
      const closeSelector = () => { if (selector && !selector.isDestroyed()) selector.destroy(); };
      const finish = (error, value) => {
        if (settled) return;
        settled = true; clearTimeout(timer);
        ipcMain.removeListener('desktop:ocr-region-selected', onSelected);
        ipcMain.removeListener('desktop:ocr-region-cancelled', onCancelled);
        owner?.removeListener('destroyed', onOwnerClosed);
        active = null;
        closeSelector();
        if (error) reject(error); else resolve(value);
      };
      const cancel = () => finish(new Error('Screen capture cancelled.'));
      const onOwnerClosed = () => finish(new Error('The capture window was closed.'));
      const onCancelled = event => { if (selector && !selector.isDestroyed() && event.sender === selector.webContents) cancel(); };
      let display;
      const onSelected = async (event, value) => {
        if (settled || phase !== 'selecting' || !selector || selector.isDestroyed() || event.sender !== selector.webContents) return;
        try {
          const rect = normalizeCaptureRect(value, display.size);
          phase = 'capturing'; clearTimeout(timer);
          // Remove the overlay before taking the screenshot; closed is not cancellation here.
          closeSelector();
          timer = setTimeout(() => finish(new Error('Screen capture timed out. Please try again.')), captureTimeoutMs);
          await new Promise(done => setTimeout(done, 120));
          if (settled) return;
          const imageDataUrl = await crop(display, rect);
          if (settled) return;
          if (typeof imageDataUrl !== 'string' || !imageDataUrl.startsWith('data:image/')) throw new Error('The screen capture was empty.');
          const region = save({ displayId: String(display.id), displayBounds: display.bounds, rect, savedAt: Date.now() });
          finish(null, { imageDataUrl, region });
        } catch (error) { finish(error); }
      };
      active = { cancel };
      try {
        display = getDisplay(options?.displayId);
        if (owner?.isDestroyed()) throw new Error('The capture window was closed.');
        owner?.once('destroyed', onOwnerClosed);
        selector = new BrowserWindow({
          title: 'Nynx screen capture', icon: getIcon(), ...display.bounds,
          frame: false, transparent: true, show: false, resizable: false, movable: false,
          fullscreenable: false, alwaysOnTop: true, skipTaskbar: true, backgroundColor: '#00000000',
          webPreferences: { preload, sandbox: true, contextIsolation: true, nodeIntegration: false },
        });
        selector.setMenuBarVisibility(false);
        selector.setAlwaysOnTop(true, 'screen-saver', 2);
        selector.once('ready-to-show', () => { if (!settled && !selector.isDestroyed()) { selector.show(); selector.focus(); } });
        selector.once('closed', () => { if (phase === 'selecting') cancel(); });
        selector.once('unresponsive', () => finish(new Error('Screen selection stopped responding. Please try again.')));
        selector.webContents.once('preload-error', () => finish(new Error('Screen selection could not start. Please try again.')));
        selector.webContents.once('render-process-gone', () => finish(new Error('Screen selection closed unexpectedly. Please try again.')));
        selector.webContents.on('before-input-event', (event, input) => { if (input.type === 'keyDown' && input.key === 'Escape') { event.preventDefault(); cancel(); } });
        ipcMain.on('desktop:ocr-region-selected', onSelected);
        ipcMain.on('desktop:ocr-region-cancelled', onCancelled);
        timer = setTimeout(() => finish(new Error('Screen selection timed out. Please try again.')), selectionTimeoutMs);
        Promise.resolve(selector.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html())}`)).catch(error => finish(error));
      } catch (error) { finish(error); }
    });
  };
  capture.cancelActive = () => active?.cancel();
  capture.isActive = () => Boolean(active);
  return capture;
}

module.exports = { createRegionCapture, normalizeCaptureRect, withCaptureTimeout };
