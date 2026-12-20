const { contextBridge, ipcRenderer } = require('electron');

// This window stays sandboxed; do not load the main app's local-module preload.
contextBridge.exposeInMainWorld('screenRegionSelector', {
  complete: rect => ipcRenderer.send('desktop:ocr-region-selected', rect),
  cancel: () => ipcRenderer.send('desktop:ocr-region-cancelled'),
});
