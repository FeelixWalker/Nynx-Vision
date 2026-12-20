const configuredWorkspaces = new WeakSet();

function showOnAllWorkspaces(window, platform = process.platform) {
  if (platform === 'darwin' && configuredWorkspaces.has(window)) return;
  window.setVisibleOnAllWorkspaces(true, {
    visibleOnFullScreen: true,
    ...(platform === 'darwin' ? { skipTransformProcessType: true } : {}),
  });
  if (platform === 'darwin') configuredWorkspaces.add(window);
}

function attachMacWindowControls(window, platform = process.platform) {
  if (platform !== 'darwin') return;
  const publish = () => {
    if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
      window.webContents.send('desktop:mac-window-state', { fullscreen: window.isFullScreen() });
    }
  };
  window.on('enter-full-screen', publish);
  window.on('leave-full-screen', publish);
  window.webContents.on('did-finish-load', publish);
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'Escape' && window.isFullScreen()) {
      event.preventDefault();
      window.setFullScreen(false);
    }
  });
}

function installMacWindowBehavior({ app, Menu, BrowserWindow, ipcMain, getMainWindow, getSettingsWindow, openMainWindow, platform = process.platform }) {
  if (platform !== 'darwin') return;
  app.setActivationPolicy('regular');
  const allowed = (window) => window && !window.isDestroyed() && (window === getMainWindow() || window === getSettingsWindow());
  ipcMain.handle('desktop:mac-window-state', (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    return allowed(window) ? { fullscreen: window.isFullScreen() } : { fullscreen: false };
  });
  ipcMain.handle('desktop:mac-window-action', (event, action) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!allowed(window)) return false;
    if (action === 'exit-fullscreen') window.setFullScreen(false);
    else if (action === 'close') window.close();
    else return false;
    return true;
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu', label: 'Nynx' },
    { role: 'editMenu' },
    { label: 'View', submenu: [
      { label: 'Enter / Exit Full Screen', accelerator: 'Control+Command+F', click: () => {
        const focused = BrowserWindow.getFocusedWindow();
        const window = allowed(focused) ? focused : getMainWindow();
        if (allowed(window)) window.setFullScreen(!window.isFullScreen());
      } },
      { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
    ] },
    { label: 'Window', submenu: [
      { label: 'Show Nynx', click: () => {
        const window = openMainWindow();
        if (window.isMinimized()) window.restore();
        window.show();
        window.focus();
      } },
      { type: 'separator' }, { role: 'minimize' }, { role: 'close' }, { role: 'front' },
    ] },
  ]));
}

module.exports = { showOnAllWorkspaces, attachMacWindowControls, installMacWindowBehavior };
