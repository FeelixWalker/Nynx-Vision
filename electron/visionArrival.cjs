const path = require("node:path");
const { BrowserWindow, screen } = require("electron");

// Only the current HUD may start or finish a transient alert.
module.exports = function registerArrival(ipcMain, getHud) {
  let active;
  ipcMain.handle("vision:arrival", async (event, data) => {
    const hud = getHud();
    if (!hud || hud.isDestroyed() || hud.webContents !== event.sender || !data) return false;
    if (data.action === "dock" || data.action === "cancel") {
      const job = active;
      if (!job || job.id !== data.id) return false;
      try {
        if (data.action !== "dock" || ![data.x,data.y,data.size].every(Number.isFinite)) return false;
        const bounds = hud.getContentBounds();
        const z = event.sender.getZoomFactor();
        const x = bounds.x + data.x*z - job.bounds.x;
        const y = bounds.y + data.y*z - job.bounds.y;
        if (x < 0 || y < 0 || x > job.bounds.width || y > job.bounds.height) return false;
        return await job.win.webContents.executeJavaScript("dock("+JSON.stringify({x,y,size:Math.max(12,Math.min(160,data.size*z))})+")");
      } catch { return false; }
      finally { job.close(); }
    }
    if (active || data.action !== "show" || !["alpha","swarm"].includes(data.kind) ||
        !Number.isSafeInteger(data.id) || typeof data.name !== "string" || typeof data.location !== "string" ||
        !hud.isVisible() || hud.isMinimized()) return false;
    const rect = hud.getContentBounds();
    const area = screen.getDisplayMatching(rect).workArea;
    const cx = Math.round(area.x + area.width/2);
    const cy = Math.round(area.y + area.height*.32);
    // Cover just the path between the announcement and the overlay.
    const x = Math.min(cx-234,rect.x-16), y = Math.min(cy-156,rect.y-16);
    const bounds = {x,y,width:Math.max(cx+234,rect.x+rect.width+16)-x,height:Math.max(cy+156,rect.y+rect.height+16)-y};
    const win = new BrowserWindow({
      ...bounds, show:false, frame:false, transparent:true, backgroundColor:"#00000000",
      focusable:false, skipTaskbar:true, hasShadow:false, resizable:false, movable:false,
      webPreferences:{nodeIntegration:false,sandbox:true,contextIsolation:true,backgroundThrottling:false}
    });
    win.setIgnoreMouseEvents(true);
    win.setAlwaysOnTop(true,"screen-saver",1);
    win.webContents.setWindowOpenHandler(()=>({action:"deny"}));
    win.webContents.on("will-navigate", e=>e.preventDefault());
    const close = () => {
      clearTimeout(timeout);
      for (const key of ["closed","hide","minimize"]) hud.removeListener(key,close);
      if (active?.win === win) active = undefined;
      if (!win.isDestroyed()) win.destroy();
    };
    const timeout = setTimeout(close,6000);
    for (const key of ["closed","hide","minimize"]) hud.once(key,close);
    active = {id:data.id,win,bounds,close};
    const sprite = typeof data.sprite === "string" &&
      /^https:\/\/play\.pokemonshowdown\.com\/sprites\/(?:ani|gen5ani|gen5|dex)(?:-shiny)?\/[\w.-]+\.(?:gif|png)$/i.test(data.sprite) ? data.sprite : "";
    try {
      await win.loadFile(path.join(__dirname,"vision-arrival.html"));
      const info = {kind:data.kind, name:data.name.slice(0,60), location:data.location.slice(0,116),sprite,x:cx-x,y:cy-y};
      await win.webContents.executeJavaScript("prepare("+JSON.stringify(info)+")");
      win.showInactive();
      return await win.webContents.executeJavaScript("present()");
    } catch { close(); return false; }
  });
};
