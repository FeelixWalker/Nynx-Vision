const { contextBridge, ipcRenderer } = require("electron");
const visionOnly=process.argv.includes("--nynx-vision-only");
if(!visionOnly) try {
  require('./particleStartup.cjs').initializeParticleStartup(localStorage, ipcRenderer.sendSync('desktop:particle-launch-id'));
} catch (error) {
  console.warn('Particle startup settings could not be initialized:', error.message);
}
require('./macWindowChrome.cjs').installMacWindowChrome(document, ipcRenderer);
if(!visionOnly) ipcRenderer.on("desktop:show-active-hunts", () => { window.location.hash = "/home?hunt=active"; });

const validStateListenerChannels = new Set([
  "supply-overlay:state",
  "supply-overlay:gamepad-captured",
]);

const desktop = {
  isElectron: true,
  isStandaloneVision: process.argv.includes("--nynx-standalone-vision"),
  getEnvironment: () => ipcRenderer.invoke("desktop:get-environment"),
  localMapStatus: (game) => ipcRenderer.invoke('desktop:local-map-status', game),
  importLocalMap: (game) => ipcRenderer.invoke('desktop:import-local-map', game),
  getUpdateState: () => ipcRenderer.invoke("desktop:get-update-state"),
  checkForUpdates: () => ipcRenderer.invoke("desktop:check-for-updates"),
  openUpdateDownload: () => ipcRenderer.invoke("desktop:open-update-download"),
  installUpdate: () => ipcRenderer.invoke("desktop:install-update"),
  onUpdateState: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, updateState) => callback(updateState);
    ipcRenderer.on("desktop:update-state", listener);
    return () => ipcRenderer.removeListener("desktop:update-state", listener);
  },
  get3dSpritePackStatus: () => ipcRenderer.invoke("desktop:get-3d-sprite-pack-status"),
  request3dSpriteMode: () => ipcRenderer.invoke("desktop:request-3d-sprite-mode"),
  getHardwareAcceleration: () => ipcRenderer.invoke("desktop:get-hardware-acceleration"),
  setHardwareAcceleration: (mode) => ipcRenderer.invoke("desktop:set-hardware-acceleration", mode),
  restartApp: () => ipcRenderer.invoke("desktop:restart-app"),
  openSupplyOverlay: () => ipcRenderer.invoke("desktop:open-supply-overlay"),
  fetchAlphaTracker: (kind) => ipcRenderer.invoke("desktop:fetch-alpha-tracker", kind),
  
  
  
  
  loadDiscordAlertSettings: () => ipcRenderer.invoke("desktop:load-discord-alert-settings"),
  saveDiscordAlertSettings: (payload) => ipcRenderer.invoke("desktop:save-discord-alert-settings", payload),
  testDiscordWebhook: (options) => ipcRenderer.invoke("desktop:test-discord-webhook", options),
  notifyDiscordWorldEvent: (feed) => ipcRenderer.invoke("desktop:notify-discord-world-event", feed),
  visionWallpaperURL: name => ipcRenderer.invoke("vision:wallpaper-url",name),
  openEncounters: () => ipcRenderer.invoke("vision:encounters"),
  saveWallpaperImage: (payload) => ipcRenderer.invoke("desktop:save-wallpaper-image", payload),
  backupUserData: (payload) => ipcRenderer.invoke("desktop:backup-user-data", payload),
  downloadedCache: (clear) => ipcRenderer.invoke('desktop:downloaded-cache',clear),
  restoreUserData: (payload) => ipcRenderer.invoke("desktop:restore-user-data",payload),
  finishBackupRestore: (token,success) => ipcRenderer.invoke('desktop:finish-backup-restore',token,success),
  openUserBackupFolder: () => ipcRenderer.invoke("desktop:open-user-backup-folder"),
  copyText: (value) => ipcRenderer.invoke("desktop:copy-text", value),
  loadShinyTrackerData: () => ipcRenderer.invoke("desktop:load-shiny-tracker-data"),
  saveShinyTrackerData: (payload) => ipcRenderer.invoke("desktop:save-shiny-tracker-data", payload),
  openShinyImageFolder: () => ipcRenderer.invoke('desktop:open-shiny-image-folder'),
  scanShinyImage: (imageDataUrl) => ipcRenderer.invoke("desktop:scan-shiny-image", imageDataUrl),
  getOcrDisplays: () => ipcRenderer.invoke("desktop:get-ocr-displays"),
  captureOcrRegion: (options) => ipcRenderer.invoke("desktop:capture-ocr-region", options),
  captureLastOcrRegion: () => ipcRenderer.invoke("desktop:capture-last-ocr-region"),
  onOcrRegionCaptured: (callback) => {
    if (typeof callback !== "function") {
      return () => {};
    }

    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("desktop:ocr-region-captured", listener);
    return () => ipcRenderer.removeListener("desktop:ocr-region-captured", listener);
  },
};
const visionKeys = ["isElectron","isStandaloneVision","getEnvironment","get3dSpritePackStatus","request3dSpriteMode",
  "getHardwareAcceleration","setHardwareAcceleration","restartApp","visionWallpaperURL","openEncounters","saveWallpaperImage",
  "copyText","scanShinyImage","getOcrDisplays","captureOcrRegion","captureLastOcrRegion","onOcrRegionCaptured"];
contextBridge.exposeInMainWorld("pokemmoDesktop",visionOnly
  ? Object.fromEntries(visionKeys.map(key=>[key,desktop[key]])) : desktop);

contextBridge.exposeInMainWorld("supplyOverlay", {
  getState: () => ipcRenderer.invoke("supply-overlay:get-state"),
  saveState: (state, baseState) => ipcRenderer.invoke("supply-overlay:save-state", state, baseState),
  adjustSupply: (id, delta) => ipcRenderer.invoke("supply-overlay:adjust-supply", id, delta),
  resetSupply: (id) => ipcRenderer.invoke("supply-overlay:reset-supply", id),
  resetSession: () => ipcRenderer.invoke("supply-overlay:reset-session"),
  undoSessionReset: () => ipcRenderer.invoke("supply-overlay:undo-session-reset"),
  visionArrival: (data) => ipcRenderer.invoke("vision:arrival",data),
  resizeEye: (step) => ipcRenderer.invoke("supply-overlay:resize-eye", step),
  setLocked: (locked) => ipcRenderer.invoke("supply-overlay:set-locked", Boolean(locked)),
  setGamepadCapture: (key) => ipcRenderer.invoke("supply-overlay:set-gamepad-capture", key),
  prepareMenuInteraction: () => ipcRenderer.send("supply-overlay:prepare-menu-interaction"),
  finishMenuInteraction: () => ipcRenderer.send("supply-overlay:finish-menu-interaction"),
  getWindowPriorityState: () => ipcRenderer.invoke("supply-overlay:get-window-priority-state"),
  openSettings: () => ipcRenderer.invoke("supply-overlay:open-settings"),
  ...(!visionOnly ? {openActiveHunts: () => ipcRenderer.invoke("supply-overlay:open-active-hunts")} : {}),
  testShortcut: (shortcut) => ipcRenderer.invoke("supply-overlay:test-shortcut", shortcut),
  captureScreenshot: () => ipcRenderer.invoke("supply-overlay:capture-screenshot"),
  hide: () => ipcRenderer.invoke("supply-overlay:hide"),
  quit: () => ipcRenderer.send("supply-overlay:quit"),
  onState: (callback) => {
    const channel = "supply-overlay:state";
    if (!validStateListenerChannels.has(channel) || typeof callback !== "function") {
      return () => {};
    }

    const listener = (_event, state) => callback(state);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  onGamepadCaptured: (callback) => {
    const channel = "supply-overlay:gamepad-captured";
    if (!validStateListenerChannels.has(channel) || typeof callback !== "function") {
      return () => {};
    }

    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
});
