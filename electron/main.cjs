const path = require("node:path");
const http = require("node:http");
const https = require("node:https");
const { spawn } = require("node:child_process");
const {
  createReadStream,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} = require("node:fs");
const os = require("node:os");
const { app, BrowserWindow, Notification, clipboard, desktopCapturer, dialog, globalShortcut, ipcMain, screen, shell } = require("electron");
const { loadState, normalizeState, saveState } = require("./supplyStore.cjs");

const { createRegionCapture, normalizeCaptureRect, withCaptureTimeout } = require("./regionCapture.cjs");
const { mergeStateChanges } = require("./statePatch.cjs");
const { validateBackup, MAX_BACKUP_BYTES } = require('./backupValidation.cjs');
const { getWindowIconPath, applyTaskbarBranding } = require("./windowBranding.cjs");
const { configureMacRuntimePaths } = require("./macRuntimePaths.cjs");
const { showOnAllWorkspaces, attachMacWindowControls, installMacWindowBehavior } = require("./macWindowBehavior.cjs");


const APP_NAME = "Nynx";
const STARTUP_LOG_FALLBACK_FILE = path.join(os.tmpdir(), "pokemmo-dex-companion-startup.log");
const RELEASE_DISTRIBUTION_MARKER_FILE = path.join(__dirname, "release-distribution.json");
const OVERLAY_ONLY_MARKER_FILE = path.join(__dirname, "overlay-only-distribution.json");
const RELEASE_PROFILE_NAME = "PokeMMO Dex Companion";
const LEGACY_OPTIMIZATION_PROFILE_NAME = "PokeMMO Dex Companion Full Quality Optimized Test";
const OVERLAY_ONLY_PROFILE_NAME = "PokeMMO Dex Overlay";
const isVersionedReleaseDistribution = app.isPackaged && existsSync(RELEASE_DISTRIBUTION_MARKER_FILE);
const isOverlayOnlyDistribution = app.isPackaged && existsSync(OVERLAY_ONLY_MARKER_FILE);
const eyeTest = isOverlayOnlyDistribution && require('./overlay-only-distribution.json').eyeTest === true;
const isLocalPreview = app.isPackaged && existsSync(path.join(__dirname, "local-preview-profile.json"));
const localPreviewVariant = isLocalPreview && (() => {
  try { return JSON.parse(readFileSync(path.join(__dirname, 'local-preview-profile.json'), 'utf8')).variant; }
  catch { return undefined; }
})();
const isFieldLayoutPreview = localPreviewVariant === "field-layout";
const isGraphitePreview = isFieldLayoutPreview || localPreviewVariant === "graphite";
const usesLocalMapImport = !eyeTest && (existsSync(path.join(__dirname, 'local-map-import-mode.json')) || process.env.NYNX_LOCAL_MAP_IMPORT === '1');
const localMapImportConfig = (() => {
  try { return JSON.parse(readFileSync(path.join(__dirname, 'local-map-import-mode.json'), 'utf8')); }
  catch { return {}; }
})();
// A personal preview may point at an already generated cache on this computer.
// Normal packages keep using their own user-data cache.
const preparedMapCacheRoot = isLocalPreview && localMapImportConfig.localOnly === true
  && typeof localMapImportConfig.cacheRoot === 'string' && path.isAbsolute(localMapImportConfig.cacheRoot)
  ? localMapImportConfig.cacheRoot : null;
let localMapCache;
function getLocalMapCache() {
  if (!usesLocalMapImport) return null;
  localMapCache ??= require('./localMapCache.cjs').createLocalMapCache({
    root: preparedMapCacheRoot || path.join(app.getPath('userData'), 'local-map-assets'),
    scripts: path.join(process.resourcesPath, 'map-import-tools', 'scripts'),
    executable: process.execPath,
    converter: path.join(process.resourcesPath, 'map-import-tools', 'apicula.exe'),
    chooseRom: async game => {
      const result = await dialog.showOpenDialog(mainWindow, { title: 'Import your game for the interactive map', properties: ['openFile'], filters: [{ name: 'Game file', extensions: [game === 'firered' || game === 'emerald' ? 'gba' : 'nds'] }] });
      return result.canceled ? null : result.filePaths[0];
    },
  });
  return localMapCache;
}
let activeLogDirectory = "";
const rendererLogDedupe = new Map();

const resolveLogDirectory = () => {
  if (activeLogDirectory) return activeLogDirectory;
  const candidates = [
    // Standalone Vision keeps diagnostics with its profile, even on a writable desktop.
    !isOverlayOnlyDistribution && process.env.PORTABLE_EXECUTABLE_DIR ? path.join(process.env.PORTABLE_EXECUTABLE_DIR, "logs") : "",
    !isOverlayOnlyDistribution && app.isPackaged && process.platform !== "darwin" ? path.join(path.dirname(process.execPath), "logs") : "",
    (() => {
      try {
        return path.join(app.getPath("userData"), "logs");
      } catch {
        return "";
      }
    })(),
    path.join(os.tmpdir(), "Nynx", "logs"),
  ].filter(Boolean);
  for (const candidate of [...new Set(candidates)]) {
    try {
      mkdirSync(candidate, { recursive: true });
      activeLogDirectory = candidate;
      return activeLogDirectory;
    } catch {
      // Try the next writable location.
    }
  }
  return "";
};

const currentLogFile = () => {
  const directory = resolveLogDirectory();
  if (!directory) return STARTUP_LOG_FALLBACK_FILE;
  return path.join(directory, `Nynx-${new Date().toISOString().slice(0, 10)}.log`);
};

const pruneOldLogs = () => {
  const directory = resolveLogDirectory();
  if (!directory) return;
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1_000;
  try {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isFile() || !/^(?:Nynx|PokeMMO-Dex)-\d{4}-\d{2}-\d{2}\.log$/i.test(entry.name)) continue;
      const target = path.join(directory, entry.name);
      if (statSync(target).mtimeMs < cutoff) rmSync(target, { force: true });
    }
  } catch (error) {
    logStartup("old log cleanup failed", error);
  }
};

const logStartup = (message, error) => {
  const details = error
    ? ` ${error instanceof Error ? `${error.stack || error.message}` : String(error)}`
    : "";
  try {
    writeFileSync(
      currentLogFile(),
      `[${new Date().toISOString()}] ${message}${details}\n`,
      { flag: "a" },
    );
  } catch {
    // Startup logging should never block the app.
  }
};

const attachWindowDiagnostics = (window, label) => {
  if (!window || window.isDestroyed()) return;
  const brandWindow = () => {
    if (window.isDestroyed()) return;
    try {
      // Use the window's role: Vision can be opened from the main distribution.
      applyTaskbarBranding(window, app, label === "main window" ? "com.pokemmo.dexcompanion" : "com.pokemmo.dexoverlay");
    } catch (error) { logStartup(`${label} taskbar branding unavailable`, error); }
  };
  brandWindow();
  // Reapply once the native window is ready for the Windows Shell.
  window.once("ready-to-show", brandWindow);
  window.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedUrl) => {
    logStartup(`${label} failed load ${errorCode} ${errorDescription} ${validatedUrl}`);
  });
  window.webContents.on("render-process-gone", (_event, details) => {
    logStartup(`${label} renderer gone ${details.reason} ${details.exitCode}`);
  });
  window.webContents.on("console-message", (_event, level, message, line, sourceId) => {
    if (level < 2) return;
    const normalized = `${label}:${level}:${String(message).slice(0, 2000)}:${line}:${sourceId}`;
    const previous = rendererLogDedupe.get(normalized) ?? 0;
    const now = Date.now();
    if (now - previous < 2_000) return;
    rendererLogDedupe.set(normalized, now);
    logStartup(`${label} renderer ${level >= 3 ? "error" : "warning"}: ${String(message).slice(0, 2000)} (${sourceId}:${line})`);
  });
  window.on("unresponsive", () => logStartup(`${label} window unresponsive`));
  window.on("responsive", () => logStartup(`${label} window responsive`));
};

process.on("uncaughtException", (error) => {
  logStartup("uncaughtException", error);
});

process.on("unhandledRejection", (error) => {
  logStartup("unhandledRejection", error);
});

let mainWindow;
let overlayWindow;
let overlaySettingsWindow;
let state;
const registeredAccelerators = new Map();
let overlayShortcutTest = null;
let lastSessionReset = null;
let isQuitting = false;
let keepOnTopTimer;
let overlayInteractionWindowId = 0;
let overlayInteractionLeaseUntil = 0;
let gamepadPoller;
let gamepadOutputBuffer = "";
let activeGamepadCaptureKey = "";
let gamepadPollerStartTimer;
let alphaTrackerCache = new Map();








let landingStatusAuth = {
  token: "",
  cookie: "",
  receivedAt: 0,
};
let liveBridgeServer;
let appStaticServer;
let appStaticBaseUrl = "";
let staticAssetDedupeRedirects;
let spritePackSettingsCache;
let pendingSecondInstanceArgs;
let updateManager;

const cloneState = () => JSON.parse(JSON.stringify(state));
const visionArguments = () => eyeTest ? ["--nynx-standalone-vision","--nynx-vision-only"] : isOverlayOnlyDistribution ? ["--nynx-standalone-vision"] : [];
const preloadPath = () => path.join(__dirname, "preload.cjs");
const isTeamCelestialMode = () =>
  process.argv.includes("--team-celestial") || process.env.POKEMMO_DEX_VARIANT === "team-celestial";
const mainEntryFile = () => (isTeamCelestialMode() ? "team-celestial.html" : "index.html");
const overlayEntryFile = () => (isTeamCelestialMode() ? "team-celestial-overlay.html" : "overlay.html");
const mainHtmlPath = (filename = mainEntryFile()) => path.join(__dirname, "..", "dist", filename);
const overlayHtmlPath = (filename = overlayEntryFile()) => path.join(__dirname, "..", "dist", filename);
const distRootPath = () => path.join(__dirname, "..", "dist");
const devUserDataPath = () => path.join(__dirname, "..", ".tmp", "electron-user-data");
const LIVE_BRIDGE_PORT = 51873;
const APP_STATIC_HOST = "127.0.0.1";
const APP_STATIC_START_PORT = 51735;
const APP_STATIC_END_PORT = 51775;
const SHINY_TRACKER_STORE_FILE = "shiny-tracker-data.json";
const OCR_CAPTURE_REGION_STORE_FILE = "ocr-capture-region.json";
const DISCORD_ALERT_STORE_FILE = "discord-alert-settings.json";

const HARDWARE_ACCELERATION_STORE_FILE = "hardware-acceleration.json";
const SPRITE_PACK_STORE_FILE = "sprite-pack-settings.json";
const OPTIONAL_3D_PACK_FOLDER_NAME = "Nynx-3D-Sprite-Pack";
const OPTIONAL_3D_PACK_FOLDER_PATTERN = /^(?:Nynx|PokeMMO-Dex)-3D-Sprite-Pack(?:-v\d+(?:\.\d+){0,2})?$/i;
const USER_BACKUP_DIR_NAME = "Nynx";
const WALLPAPER_IMAGE_DIR = "wallpapers";
const alphaTrackerEndpoints = new Map([
  ["landing-status", "/api/landing-status"],
  ["pheno-spawn-data", "/api/pheno-spawn-data"],
  ["alpha-spawn-data", "/api/alpha-spawn-data"],
]);
const ALPHA_DURATION_MS = 75 * 60 * 1000;









const sendWorldEventMessage = (channel, payload) => {
  for (const window of [mainWindow, overlayWindow, overlaySettingsWindow]) {
    if (!window || window.isDestroyed()) {
      continue;
    }

    window.webContents.send(channel, payload);
  }
};



const hardwareAccelerationStorePath = () =>
  path.join(app.getPath("userData"), HARDWARE_ACCELERATION_STORE_FILE);

const spritePackStorePath = () =>
  path.join(app.getPath("userData"), SPRITE_PACK_STORE_FILE);

const isDirectory = (candidate) => {
  try {
    return existsSync(candidate) && statSync(candidate).isDirectory();
  } catch {
    return false;
  }
};

const hasSpriteFiles = (candidate) => {
  if (!isDirectory(candidate)) return false;
  try {
    return readdirSync(candidate, { withFileTypes: true }).some((entry) => entry.isFile());
  } catch {
    return false;
  }
};

const normalize3dSpritePackRoot = (selectedPath) => {
  if (typeof selectedPath !== "string" || !selectedPath.trim()) return "";
  const selected = path.resolve(selectedPath.trim());
  let versionedChildren = [];
  try {
    versionedChildren = readdirSync(selected, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && OPTIONAL_3D_PACK_FOLDER_PATTERN.test(entry.name))
      .map((entry) => path.join(selected, entry.name));
  } catch {
    // The selected path may be a file or an inaccessible directory.
  }
  const candidates = [
    selected,
    path.join(selected, OPTIONAL_3D_PACK_FOLDER_NAME),
    ...versionedChildren,
    path.basename(selected).toLowerCase() === "3d" ? path.dirname(selected) : "",
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (
      hasSpriteFiles(path.join(candidate, "3d", "normal")) &&
      hasSpriteFiles(path.join(candidate, "3d", "shiny"))
    ) {
      return candidate;
    }
  }
  return "";
};

const findAdjacent3dSpritePack = () => {
  const executableFolder = path.dirname(process.execPath);
  const parents = [...new Set([executableFolder, path.resolve(process.resourcesPath, "..")])];
  const candidates = parents.flatMap((parent) => {
    let versioned = [];
    try {
      versioned = readdirSync(parent, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && OPTIONAL_3D_PACK_FOLDER_PATTERN.test(entry.name))
        .map((entry) => path.join(parent, entry.name));
    } catch {
      // Ignore inaccessible adjacent folders.
    }
    return [path.join(parent, OPTIONAL_3D_PACK_FOLDER_NAME), ...versioned];
  });
  for (const candidate of candidates) {
    const normalized = normalize3dSpritePackRoot(candidate);
    if (normalized) return normalized;
  }
  return "";
};

const loadSpritePackSettings = () => {
  if (spritePackSettingsCache) return spritePackSettingsCache;
  let saved = {};
  try {
    saved = JSON.parse(readFileSync(spritePackStorePath(), "utf8"));
  } catch {
    // The optional sprite pack has not been configured yet.
  }

  if (saved?.source === "online") {
    spritePackSettingsCache = { source: "online", packRoot: "" };
    return spritePackSettingsCache;
  }

  const configuredRoot = normalize3dSpritePackRoot(saved?.packRoot);
  if (configuredRoot) {
    spritePackSettingsCache = { source: "pack", packRoot: configuredRoot };
    return spritePackSettingsCache;
  }

  const adjacentRoot = findAdjacent3dSpritePack();
  if (adjacentRoot) {
    spritePackSettingsCache = { source: "pack", packRoot: adjacentRoot };
    return spritePackSettingsCache;
  }

  spritePackSettingsCache = { source: "ask", packRoot: "" };
  return spritePackSettingsCache;
};

const saveSpritePackSettings = (settings) => {
  const source = settings?.source === "online" ? "online" : settings?.source === "pack" ? "pack" : "ask";
  const packRoot = source === "pack" ? normalize3dSpritePackRoot(settings?.packRoot) : "";
  const target = spritePackStorePath();
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify({ version: 1, source, packRoot }, null, 2)}\n`, "utf8");
  spritePackSettingsCache = undefined;
  return loadSpritePackSettings();
};

const get3dSpritePackStatus = () => {
  const settings = loadSpritePackSettings();
  return {
    enabled: settings.source === "pack" || settings.source === "online",
    source: settings.source,
    packName: settings.packRoot ? path.basename(settings.packRoot) : "",
  };
};

const choose3dSpriteMode = async (parentWindow) => {
  const current = get3dSpritePackStatus();
  if (current.enabled) return current;

  const selection = await dialog.showMessageBox(parentWindow ?? undefined, {
    type: "question",
    title: "Choose 3D sprites",
    message: "3D sprites are an optional download.",
    detail: "Choose the extracted 3D Sprite Pack folder for offline use, or use online sprites. Alpha and ShAlpha glows are generated by the app.",
    buttons: ["Choose downloaded pack", "Use online sprites", "Keep 2D sprites"],
    defaultId: 0,
    cancelId: 2,
    noLink: true,
  });

  if (selection.response === 1) {
    saveSpritePackSettings({ source: "online" });
    return get3dSpritePackStatus();
  }
  if (selection.response !== 0) return current;

  const folderSelection = await dialog.showOpenDialog(parentWindow ?? undefined, {
    title: "Select the extracted Nynx 3D Sprite Pack",
    buttonLabel: "Use this sprite pack",
    properties: ["openDirectory"],
  });
  if (folderSelection.canceled || !folderSelection.filePaths[0]) return current;

  const packRoot = normalize3dSpritePackRoot(folderSelection.filePaths[0]);
  if (!packRoot) {
    await dialog.showMessageBox(parentWindow ?? undefined, {
      type: "error",
      title: "3D Sprite Pack not found",
      message: "That folder does not contain the 3D Sprite Pack.",
      detail: "Select the extracted Nynx-3D-Sprite-Pack folder containing 3d\\normal and 3d\\shiny.",
      buttons: ["OK"],
      noLink: true,
    });
    return current;
  }

  saveSpritePackSettings({ source: "pack", packRoot });
  return get3dSpritePackStatus();
};

let spriteModeRequest;
const request3dSpriteMode = (parentWindow) => {
  if (spriteModeRequest) return spriteModeRequest;
  spriteModeRequest = choose3dSpriteMode(parentWindow).finally(() => {
    spriteModeRequest = undefined;
    if (parentWindow && !parentWindow.isDestroyed()) parentWindow.focus();
  });
  return spriteModeRequest;
};

const loadHardwareAccelerationMode = () => {
  try {
    const saved = JSON.parse(readFileSync(hardwareAccelerationStorePath(), "utf8"));
    return saved?.mode === "software" ? "software" : "hardware";
  } catch {
    return "hardware";
  }
};

const saveHardwareAccelerationMode = (mode) => {
  const normalized = mode === "software" ? "software" : "hardware";
  const target = hardwareAccelerationStorePath();
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify({ mode: normalized }, null, 2)}\n`, "utf8");
  return normalized;
};





















const wallpaperMimeTypes = new Map([
  ["image/png", ".png"],
  ["image/jpeg", ".jpg"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
]);

const WINDOWS_OCR_SCRIPT = String.raw`
$ErrorActionPreference = "Stop"
$imagePath = $env:POKEMMO_SHINY_OCR_IMAGE

Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
[void][Windows.Storage.FileAccessMode, Windows.Storage, ContentType = WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
[void][Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapPixelFormat, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapAlphaMode, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
[void][Windows.Media.Ocr.OcrEngine, Windows.Media.Ocr, ContentType = WindowsRuntime]

function AwaitOperation($operation, [Type]$resultType) {
  $method = [System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object {
      $_.Name -eq "AsTask" -and
      $_.IsGenericMethodDefinition -and
      $_.GetParameters().Count -eq 1
    } |
    Select-Object -First 1

  $task = $method.MakeGenericMethod($resultType).Invoke($null, @($operation))
  $task.Wait()
  return $task.Result
}

$file = AwaitOperation ([Windows.Storage.StorageFile]::GetFileFromPathAsync($imagePath)) ([Windows.Storage.StorageFile])
$stream = AwaitOperation ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decoder = AwaitOperation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap = AwaitOperation ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])

if ($bitmap.BitmapPixelFormat -ne [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8 -or
    $bitmap.BitmapAlphaMode -ne [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied) {
  $bitmap = [Windows.Graphics.Imaging.SoftwareBitmap]::Convert(
    $bitmap,
    [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8,
    [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied
  )
}

$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if ($null -eq $engine) {
  throw "Windows OCR is not available for the current language profile."
}

$result = AwaitOperation ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
$payload = [pscustomobject]@{
  text = [string]$result.Text
  lines = @($result.Lines | ForEach-Object { [string]$_.Text })
  words = @(foreach ($line in $result.Lines) {
    foreach ($word in $line.Words) {
      $r = $word.BoundingRect
      [pscustomobject]@{text=[string]$word.Text; x=$r.X; y=$r.Y; w=$r.Width; h=$r.Height}
    }
  })
}
$payload | ConvertTo-Json -Depth 4 -Compress
`;

const parseImageDataUrl = (imageDataUrl) => {
  if (typeof imageDataUrl !== "string") {
    throw new Error("No image was provided.");
  }

  const match = imageDataUrl.match(/^data:(image\/(?:png|jpe?g|webp|bmp|gif));base64,([a-z0-9+/=]+)$/i);
  if (!match) {
    throw new Error("Upload a PNG, JPG, WEBP, or BMP image before scanning.");
  }
  if (match[2].length > 28 * 1024 * 1024) throw new Error("The OCR image is too large. Crop the image or use a file smaller than 20 MB.");

  return {
    mime: match[1].toLowerCase(),
    buffer: Buffer.from(match[2], "base64"),
  };
};

const scanImageWithWindowsOcr = (imageDataUrl) =>
  new Promise((resolve, reject) => {
    const { mime, buffer } = parseImageDataUrl(imageDataUrl);
    const extension = mime.includes("jpeg") || mime.includes("jpg") ? "jpg" : mime.split("/")[1];
    const tempDir = mkdtempSync(path.join(os.tmpdir(), "pokemmo-shiny-ocr-"));
    const imagePath = path.join(tempDir, `source.${extension}`);

    writeFileSync(imagePath, buffer);

    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", WINDOWS_OCR_SCRIPT],
      {
        windowsHide: true,
        env: {
          ...process.env,
          POKEMMO_SHINY_OCR_IMAGE: imagePath,
        },
      },
    );

    let stdout = "";
    let stderr = "";
    let settled = false;
    const cleanup = () => { try { rmSync(tempDir, { recursive: true, force: true }); } catch (error) { logStartup("OCR temporary file cleanup failed", error); } };
    const fail = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill();
      reject(error);
    };
    const timer = setTimeout(() => fail(new Error("OCR scan timed out. Try a smaller crop or enter the fields manually.")), 30000);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
      if (stdout.length > 2 * 1024 * 1024) fail(new Error("OCR returned too much text. Try a smaller crop."));
    });

    child.stderr.on("data", (chunk) => {
      stderr = (stderr + chunk.toString("utf8")).slice(-128 * 1024);
    });

    child.on("error", (error) => {
      cleanup();
      fail(error);
    });

    child.on("close", (code) => {
      cleanup();
      clearTimeout(timer);
      if (settled) return;
      settled = true;

      if (code !== 0) {
        reject(new Error(stderr.trim() || "Windows OCR scan failed."));
        return;
      }

      try {
        const output = stdout.trim();
        const jsonStart = output.indexOf("{");
        const jsonEnd = output.lastIndexOf("}");
        const jsonPayload = jsonStart >= 0 && jsonEnd >= jsonStart ? output.slice(jsonStart, jsonEnd + 1) : "{}";
        const parsed = JSON.parse(jsonPayload);
        resolve({
          text: typeof parsed.text === "string" ? parsed.text : "",
          words: Array.isArray(parsed.words) ? parsed.words : [],
          lines: Array.isArray(parsed.lines) ? parsed.lines.filter((line) => typeof line === "string") : [],
        });
      } catch (error) {
        reject(error);
      }
    });
  });

const regionSelectorHtml = () => `
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      * { box-sizing: border-box; }
      html, body {
        width: 100%;
        height: 100%;
        margin: 0;
        overflow: hidden;
        cursor: crosshair;
        user-select: none;
        font-family: Inter, Segoe UI, Arial, sans-serif;
        background: rgba(0, 0, 0, 0.24);
      }
      .hint {
        position: fixed;
        left: 50%;
        top: 18px;
        transform: translateX(-50%);
        border: 1px solid rgba(0, 217, 255, 0.72);
        border-radius: 8px;
        background: rgba(3, 8, 14, 0.88);
        color: #f2f7ff;
        padding: 9px 13px;
        font-size: 13px;
        font-weight: 800;
        letter-spacing: 0.02em;
        box-shadow: 0 0 24px rgba(0, 217, 255, 0.25);
        pointer-events: none;
      }
      #cancel { position: fixed; right: 16px; top: 16px; z-index: 2; cursor: pointer; color: #fff; background: #17212b; border: 1px solid #8db4c7; border-radius: 4px; padding: 9px 14px; font: inherit; }
      #cancel:focus-visible { outline: 2px solid #00d9ff; outline-offset: 2px; }
      .selection {
        position: fixed;
        display: none;
        border: 2px solid #00d9ff;
        background: rgba(0, 217, 255, 0.08);
        box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.48), 0 0 18px rgba(0, 217, 255, 0.54);
      }
      .selection::after {
        content: attr(data-size);
        position: absolute;
        right: 0;
        bottom: -27px;
        border: 1px solid rgba(0, 217, 255, 0.54);
        border-radius: 6px;
        background: rgba(3, 8, 14, 0.92);
        color: #d9f9ff;
        padding: 4px 7px;
        font-size: 11px;
        font-weight: 800;
        white-space: nowrap;
      }
    </style>
  </head>
  <body>
    <div class="hint">Drag around the IV / gender area. Press Esc or right-click to cancel.</div>
    <button id="cancel" type="button" aria-label="Cancel screen capture">Cancel</button>
    <div id="selection" class="selection"></div>
    <script>
      const selection = document.getElementById("selection");
      let startX = 0;
      let startY = 0;
      let active = false;
      let completed = false;
      const cancel = () => { if (!completed) { completed = true; window.screenRegionSelector?.cancel(); } };
      document.getElementById("cancel").addEventListener("click", cancel);

      const normalize = (x1, y1, x2, y2) => ({
        x: Math.min(x1, x2),
        y: Math.min(y1, y2),
        width: Math.abs(x2 - x1),
        height: Math.abs(y2 - y1),
      });

      const paint = (rect) => {
        selection.style.display = "block";
        selection.style.left = rect.x + "px";
        selection.style.top = rect.y + "px";
        selection.style.width = rect.width + "px";
        selection.style.height = rect.height + "px";
        selection.dataset.size = Math.round(rect.width) + " x " + Math.round(rect.height);
      };

      window.addEventListener("pointerdown", (event) => {
        if (event.target.closest("button") || completed) return;
        if (event.button !== 0) {
          cancel();
          return;
        }

        active = true;
        startX = event.clientX;
        startY = event.clientY;
        document.documentElement.setPointerCapture(event.pointerId);
        paint(normalize(startX, startY, startX, startY));
      });

      window.addEventListener("pointermove", (event) => {
        if (!active) {
          return;
        }
        paint(normalize(startX, startY, event.clientX, event.clientY));
      });

      window.addEventListener("pointerup", (event) => {
        if (!active) {
          return;
        }

        active = false;
        if (document.documentElement.hasPointerCapture(event.pointerId)) document.documentElement.releasePointerCapture(event.pointerId);
        const rect = normalize(startX, startY, Math.max(0, Math.min(innerWidth, event.clientX)), Math.max(0, Math.min(innerHeight, event.clientY)));
        if (rect.width < 24 || rect.height < 24) {
          selection.style.display = "none";
          return;
        }

        completed = true;
        window.screenRegionSelector?.complete(rect);
      });

      window.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          cancel();
        }
      });

      window.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        cancel();
      });
      window.addEventListener("pointercancel", cancel);
    </script>
  </body>
</html>`;

const cropDisplayRegion = async (display, rect) => {
  rect = normalizeCaptureRect(rect, display.size);
  const scaleFactor = display.scaleFactor || 1;
  const requestedSize = {
    width: Math.round(display.size.width * scaleFactor),
    height: Math.round(display.size.height * scaleFactor),
  };
  const sources = await withCaptureTimeout(desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: requestedSize,
  }));
  const source =
    sources.find((candidate) => candidate.display_id === String(display.id)) ??
    (sources.length === 1 && screen.getAllDisplays().length === 1 ? sources[0] : undefined);

  if (!source) {
    throw new Error("No screen source was available for capture.");
  }

  const screenshot = source.thumbnail;
  if (screenshot.isEmpty()) throw new Error("The display returned an empty screenshot. Check screen-recording permissions and try again.");
  const imageSize = screenshot.getSize();
  const scaleX = imageSize.width / display.size.width;
  const scaleY = imageSize.height / display.size.height;
  const x = Math.max(0, Math.round(rect.x * scaleX));
  const y = Math.max(0, Math.round(rect.y * scaleY));
  const width = Math.min(imageSize.width - x, Math.round(rect.width * scaleX));
  const height = Math.min(imageSize.height - y, Math.round(rect.height * scaleY));

  if (width <= 0 || height <= 0) {
    throw new Error("The selected capture area was empty.");
  }

  return screenshot.crop({ x, y, width, height }).toDataURL();
};

const normalizeOcrCaptureRegion = (region) => {
  if (!region || typeof region !== "object") {
    return null;
  }

  const rect = region.rect;
  if (!rect || typeof rect !== "object") {
    return null;
  }

  const normalizedRect = {
    x: Math.max(0, Math.round(Number(rect.x) || 0)),
    y: Math.max(0, Math.round(Number(rect.y) || 0)),
    width: Math.max(0, Math.round(Number(rect.width) || 0)),
    height: Math.max(0, Math.round(Number(rect.height) || 0)),
  };

  if (normalizedRect.width < 24 || normalizedRect.height < 24) {
    return null;
  }

  const displayBounds =
    region.displayBounds && typeof region.displayBounds === "object"
      ? {
          x: Math.round(Number(region.displayBounds.x) || 0),
          y: Math.round(Number(region.displayBounds.y) || 0),
          width: Math.max(1, Math.round(Number(region.displayBounds.width) || 1)),
          height: Math.max(1, Math.round(Number(region.displayBounds.height) || 1)),
        }
      : undefined;

  return {
    displayId: typeof region.displayId === "string" ? region.displayId : String(region.displayId ?? ""),
    displayBounds,
    rect: normalizedRect,
    savedAt: Number(region.savedAt) || Date.now(),
  };
};

const ocrCaptureRegionStorePath = () => path.join(app.getPath("userData"), OCR_CAPTURE_REGION_STORE_FILE);

const loadOcrCaptureRegion = () => {
  try {
    const parsed = JSON.parse(readFileSync(ocrCaptureRegionStorePath(), "utf8"));
    return normalizeOcrCaptureRegion(parsed);
  } catch {
    return null;
  }
};

const saveOcrCaptureRegion = (region) => {
  const normalized = normalizeOcrCaptureRegion(region);
  if (!normalized) {
    return null;
  }

  mkdirSync(path.dirname(ocrCaptureRegionStorePath()), { recursive: true });
  writeFileSync(ocrCaptureRegionStorePath(), JSON.stringify(normalized, null, 2), "utf8");
  return normalized;
};

const wallpaperDirPath = () => path.join(app.getPath("userData"), WALLPAPER_IMAGE_DIR);

let encounterWindow;
const saveWallpaperImage = async (payload) => {
  const dataUrl = typeof payload?.dataUrl === "string" ? payload.dataUrl : "";
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([a-z0-9+/=\r\n]+)$/i);

  if (!match) {
    throw new Error("Use a PNG, JPG, WEBP, or GIF wallpaper image.");
  }

  const mimeType = match[1].toLowerCase();
  const extension = wallpaperMimeTypes.get(mimeType);
  if (!extension) {
    throw new Error("This wallpaper image type is not supported.");
  }

  const buffer = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
  if (!buffer.length) {
    throw new Error("The wallpaper image was empty.");
  }

  await require("node:fs/promises").mkdir(wallpaperDirPath(), { recursive: true });
  // Preserve previous Vision images so Undo and session revert can restore them.
  const fileName = payload?.visionOverlay ? `vision-${require("node:crypto").createHash("sha256").update(buffer).digest("hex")}${extension}` : `current${extension}`;
  const filePath = path.join(wallpaperDirPath(), fileName);
  await require("node:fs/promises").writeFile(filePath, buffer);

  return {
    url: `/desktop-wallpaper/${fileName}?v=${Date.now()}`,
    mimeType,
    size: buffer.length,
  };
};

const userBackupDirPath = () => path.join(app.getPath("documents"), USER_BACKUP_DIR_NAME, "Backups");

const sanitizeLocalStorageSnapshot = (value) => {
  if (!value || typeof value !== "object") {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key, item]) => typeof key === "string" && typeof item === "string")
      .map(([key, item]) => [key.slice(0, 240), item]),
  );
};

const dataUrlFromFile = (filePath) => {
  const extension = path.extname(filePath).toLowerCase();
  const mimeType =
    extension === ".png"
      ? "image/png"
      : extension === ".jpg" || extension === ".jpeg"
        ? "image/jpeg"
        : extension === ".webp"
          ? "image/webp"
          : extension === ".gif"
            ? "image/gif"
            : "";

  if (!mimeType) {
    return "";
  }

  return `data:${mimeType};base64,${readFileSync(filePath).toString("base64")}`;
};

const readWallpaperBackupBundle = () => {
  const dir = wallpaperDirPath();
  if (!existsSync(dir)) {
    return {};
  }

  try {
    return Object.fromEntries(
      readdirSync(dir)
        .filter((fileName) => /^[\w.%~-]+\.(?:png|jpe?g|gif|webp)$/i.test(fileName))
        .map((fileName) => [fileName, dataUrlFromFile(path.join(dir, fileName))])
        .filter(([, dataUrl]) => dataUrl),
    );
  } catch {
    return {};
  }
};

const restoreWallpaperBackupBundle = (bundle) => {
  if (!bundle || typeof bundle !== "object") {
    return 0;
  }

  let restored = 0;
  mkdirSync(wallpaperDirPath(), { recursive: true });

  for (const [fileName, dataUrl] of Object.entries(bundle)) {
    if (!/^[\w.%~-]+\.(?:png|jpe?g|gif|webp)$/i.test(fileName) || typeof dataUrl !== "string") {
      continue;
    }

    const match = dataUrl.match(/^data:image\/(?:png|jpe?g|gif|webp);base64,([a-z0-9+/=\r\n]+)$/i);
    if (!match) {
      continue;
    }

    writeFileSync(path.join(wallpaperDirPath(), fileName), Buffer.from(match[1].replace(/\s+/g, ""), "base64"));
    restored += 1;
  }

  return restored;
};

const readJsonIfExists = (filePath) => {
  if (!existsSync(filePath)) {
    return null;
  }

  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
};

const backupUserData = (payload) => {
  const backupDir = userBackupDirPath();
  mkdirSync(backupDir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(backupDir, `pokemmo-dex-backup-${timestamp}.json`);
  const discordAlerts = loadDiscordAlertStore();
  const { webhookUrl: _webhookUrl, lastSent: _lastSent, ...discordSafeSettings } = discordAlerts;
  const snapshot = {
    version: 1,
    app: APP_NAME,
    createdAt: new Date().toISOString(),
    note: "Discord webhook URLs are intentionally not included in backups.",
    localStorage: sanitizeLocalStorageSnapshot(payload?.localStorage),
    shinyTracker: loadShinyTrackerStore(),
    overlayState: state ? cloneState() : null,
    ocrCaptureRegion: loadOcrCaptureRegion(),
    discordAlerts: discordSafeSettings,
    desktopWallpapers: readWallpaperBackupBundle(),
  };

  writeFileSync(backupPath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
  return { ok: true, path: backupPath, folder: backupDir };
};

let pendingRestore = null;
const finishBackupRestore = (token, success) => {
  if (!pendingRestore || pendingRestore.token !== token) throw new Error('Restore session expired.');
  const transaction = pendingRestore;
  transaction.cleanup?.();
  if (!success) {
    for (const [file,bytes] of transaction.files) {
      if (bytes === null) rmSync(file,{force:true});
      else { mkdirSync(path.dirname(file),{recursive:true}); writeFileSync(file,bytes); }
    }
    state = transaction.state;
    registerShortcuts(); broadcastState();
  }
  pendingRestore = null;
  return {ok:true};
};
const restoreUserData = async (payload) => {
  if (pendingRestore) throw new Error('A restore is already pending. Reload before trying again.');
  const backupDir = userBackupDirPath();
  mkdirSync(backupDir, { recursive: true });

  const result = await dialog.showOpenDialog(mainWindow ?? undefined, {
    title: "Restore Nynx backup",
    defaultPath: backupDir,
    properties: ["openFile"],
    filters: [{ name: "Nynx backup", extensions: ["json"] }],
  });

  if (result.canceled || !result.filePaths[0]) {
    return { ok: false, canceled: true };
  }

  const backupPath = result.filePaths[0];
  if (statSync(backupPath).size > MAX_BACKUP_BYTES) throw new Error('Backup exceeds 128 MB. No data was changed.');
  const backup = validateBackup(JSON.parse(readFileSync(backupPath, "utf8")));
  const confirmation = await dialog.showMessageBox(mainWindow ?? undefined, {type:'warning',buttons:['Cancel','Restore and merge'],defaultId:0,cancelId:0,title:'Preview backup restore',message:`Restore backup from ${backup.createdAt}?`,detail:`${Object.keys(backup.localStorage).length} saved settings sections. Vision: ${backup.overlayState ? 'included' : 'not included'}. Shiny tracker: ${backup.shinyTracker ? 'included' : 'not included'}. Existing matching sections will be replaced; other settings remain. A recovery backup will be saved first.`});
  if (confirmation.response !== 1) return {ok:false,canceled:true};
  const recovery = backupUserData(payload);
  const files = [path.join(app.getPath('userData'),'supply-overlay-store.json'),shinyTrackerStorePath(),ocrCaptureRegionStorePath(),discordAlertStorePath(),...Object.keys(backup.desktopWallpapers ?? {}).map(file=>path.join(wallpaperDirPath(),file))];
  const token = require('node:crypto').randomUUID();
  pendingRestore = {token,state:cloneState(),files:files.map(file=>[file,existsSync(file)?readFileSync(file):null])};
  try {
  const localStorage = sanitizeLocalStorageSnapshot(backup?.localStorage);
  const restoredWallpapers = restoreWallpaperBackupBundle(backup?.desktopWallpapers);

  if (backup?.shinyTracker && typeof backup.shinyTracker === "object") {
    saveShinyTrackerStore(backup.shinyTracker);
  }

  if (backup?.overlayState && typeof backup.overlayState === "object") {
    state = normalizeState(backup.overlayState, { resetVisible: true });
    saveState(app,state);
    registerShortcuts();
    broadcastState();
  }

  if (backup?.ocrCaptureRegion) {
    saveOcrCaptureRegion(backup.ocrCaptureRegion);
  }

  const discordSafeSettings = backup?.discordAlerts;
  if (discordSafeSettings && typeof discordSafeSettings === "object") {
    const current = loadDiscordAlertStore();
    saveDiscordAlertStore({
      ...current,
      enabled: discordSafeSettings.enabled === true,
      alertAlpha: discordSafeSettings.alertAlpha !== false,
      onlyActiveAlpha: discordSafeSettings.onlyActiveAlpha !== false,
      webhookUrl: current.webhookUrl,
      lastSent: current.lastSent,
    });
  }

  return {
    ok: true,
    path: backupPath,
    localStorage,
    restoredWallpapers,
    restoreToken:token,
    recoveryPath:recovery.path,
  };
  } catch (error) { finishBackupRestore(token,false); throw error; }
};

const openUserBackupFolder = async () => {
  const backupDir = userBackupDirPath();
  mkdirSync(backupDir, { recursive: true });
  const result = await shell.openPath(backupDir);
  return { ok: !result, folder: backupDir, error: result || "" };
};

const resolveDisplayForOcrRegion = (region) => {
  const displays = screen.getAllDisplays();
  const byId = displays.find((display) => String(display.id) === String(region.displayId));
  if (byId) {
    return byId;
  }
  if (region.displayId) throw new Error("The saved capture display is no longer connected. Select a screen area again.");

  if (region.displayBounds) {
    const center = {
      x: region.displayBounds.x + region.displayBounds.width / 2,
      y: region.displayBounds.y + region.displayBounds.height / 2,
    };
    return screen.getDisplayNearestPoint(center);
  }

  return screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
};

const getOcrDisplays = () =>
  screen.getAllDisplays().map((display, index) => ({
    id: String(display.id),
    label: `${display.id === screen.getPrimaryDisplay().id ? "Primary" : "Monitor"} ${index + 1}`,
    bounds: display.bounds,
    scaleFactor: display.scaleFactor,
  }));

const resolveDisplayForOcrSelection = (displayId) => {
  if (displayId) {
    const display = screen.getAllDisplays().find((candidate) => String(candidate.id) === String(displayId));
    if (display) {
      return display;
    }
    throw new Error("The selected display is no longer available. Select another display and try again.");
  }

  return screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
};

const captureLastOcrRegion = async () => {
  if (captureOcrRegion.isActive()) throw new Error("Finish or cancel the current screen selection before capturing the saved area.");
  const region = loadOcrCaptureRegion();
  if (!region) {
    throw new Error("No saved OCR box yet. Use Select screen area once first.");
  }

  const display = resolveDisplayForOcrRegion(region);
  const rect = normalizeCaptureRect(region.rect, display.size);

  return {
    imageDataUrl: await cropDisplayRegion(display, rect),
    region: {
      ...region,
      displayId: String(display.id),
      displayBounds: display.bounds,
      rect,
    },
  };
};

const broadcastOcrRegionCapture = (payload) => {
  for (const window of [mainWindow, overlayWindow]) {
    if (window && !window.isDestroyed()) {
      window.webContents.send("desktop:ocr-region-captured", payload);
    }
  }
};

const captureLastOcrRegionAndBroadcast = async () => {
  try {
    const payload = await captureLastOcrRegion();
    broadcastOcrRegionCapture(payload);
  } catch (error) {
    broadcastOcrRegionCapture({
      error: error instanceof Error ? error.message : "Last OCR box capture failed.",
    });
  }
};

const captureOcrRegion = createRegionCapture({
  BrowserWindow, ipcMain,
  getDisplay: resolveDisplayForOcrSelection,
  getIcon: () => getWindowIconPath(app),
  preload: path.join(__dirname, "screenRegionPreload.cjs"),
  html: regionSelectorHtml,
  crop: cropDisplayRegion,
  save: saveOcrCaptureRegion,
});

const GAMEPAD_POLLER_SCRIPT = String.raw`
$ErrorActionPreference = "Stop"

$source = @"
using System;
using System.Runtime.InteropServices;

public static class XInputBridge {
  [StructLayout(LayoutKind.Sequential)]
  public struct XINPUT_GAMEPAD {
    public ushort wButtons;
    public byte bLeftTrigger;
    public byte bRightTrigger;
    public short sThumbLX;
    public short sThumbLY;
    public short sThumbRX;
    public short sThumbRY;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct XINPUT_STATE {
    public uint dwPacketNumber;
    public XINPUT_GAMEPAD Gamepad;
  }

  [DllImport("xinput1_4.dll", EntryPoint="XInputGetState")]
  private static extern uint XInputGetState14(uint dwUserIndex, out XINPUT_STATE pState);

  [DllImport("xinput9_1_0.dll", EntryPoint="XInputGetState")]
  private static extern uint XInputGetState91(uint dwUserIndex, out XINPUT_STATE pState);

  public static uint GetState(uint index, out XINPUT_STATE state) {
    try {
      return XInputGetState14(index, out state);
    } catch (DllNotFoundException) {
      return XInputGetState91(index, out state);
    } catch (EntryPointNotFoundException) {
      return XInputGetState91(index, out state);
    }
  }
}
"@

Add-Type -TypeDefinition $source
$previousKeys = @{}
$triggerThreshold = 30

while ($true) {
  $currentKeys = @{}

  for ($index = 0; $index -lt 4; $index++) {
    $state = New-Object XInputBridge+XINPUT_STATE
    $result = [XInputBridge]::GetState([uint32]$index, [ref]$state)
    if ($result -ne 0) {
      continue
    }

    $buttons = [int]$state.Gamepad.wButtons
    $pressed = @()

    if (($buttons -band 0x1000) -ne 0) { $pressed += "B0" }
    if (($buttons -band 0x2000) -ne 0) { $pressed += "B1" }
    if (($buttons -band 0x4000) -ne 0) { $pressed += "B2" }
    if (($buttons -band 0x8000) -ne 0) { $pressed += "B3" }
    if (($buttons -band 0x0100) -ne 0) { $pressed += "B4" }
    if (($buttons -band 0x0200) -ne 0) { $pressed += "B5" }
    if ($state.Gamepad.bLeftTrigger -ge $triggerThreshold) { $pressed += "B6" }
    if ($state.Gamepad.bRightTrigger -ge $triggerThreshold) { $pressed += "B7" }
    if (($buttons -band 0x0020) -ne 0) { $pressed += "B8" }
    if (($buttons -band 0x0010) -ne 0) { $pressed += "B9" }
    if (($buttons -band 0x0040) -ne 0) { $pressed += "B10" }
    if (($buttons -band 0x0080) -ne 0) { $pressed += "B11" }
    if (($buttons -band 0x0001) -ne 0) { $pressed += "B12" }
    if (($buttons -band 0x0002) -ne 0) { $pressed += "B13" }
    if (($buttons -band 0x0004) -ne 0) { $pressed += "B14" }
    if (($buttons -band 0x0008) -ne 0) { $pressed += "B15" }

    foreach ($button in $pressed) {
      $key = "$index|$button"
      $currentKeys[$key] = $true
      if (-not $previousKeys.ContainsKey($key)) {
        [Console]::Out.WriteLine($button)
        [Console]::Out.Flush()
      }
    }
  }

  $previousKeys = $currentKeys
  Start-Sleep -Milliseconds 60
}
`;

let eyeShape = "eye";
const eyeSizes = {
  eye: [360,180,720,360],
  square: [300,300,420,420],
  rectangle: [360,220,660,360],
};
const eyeDimensions = (area, w, h) => {
  const [minW,minH,defaultW,defaultH] = eyeSizes[eyeShape];
  const ratio = eyeShape === "square" ? 1 : eyeShape === "eye" ? 2 : 0;
  const width = Math.round(Math.max(minW,Math.min(900,area.width-12,ratio ? ratio*(area.height-12) : 900,w || defaultW)));
  const height = Math.round(ratio ? width/ratio : Math.max(minH,Math.min(900,area.height-12,h || defaultH)));
  return {width,height};
};
function applyEyeShape(win) {
  const [w,h] = eyeSizes[eyeShape];
  win.setMinimumSize(w,h);
  win.setAspectRatio(eyeShape==="square" ? 1 : eyeShape==="eye" ? 2 : 0);
}
const getWindowBounds = () => {
  const bounds = state.overlay.bounds ?? {};
  const display = screen.getPrimaryDisplay().workArea;
  if (eyeTest) {
    const {width,height} = eyeDimensions(display,bounds.width,bounds.height);
    return {width,height,
      x:Math.max(display.x,Math.min(display.x+display.width-width,bounds.x ?? display.x+display.width-width-24)),
      y:Math.max(display.y,Math.min(display.y+display.height-height,bounds.y ?? display.y+40))};
  }
  const width = Math.max(240, Math.min(900, bounds.width ?? 360));
  const height = Math.max(160, Math.min(900, bounds.height ?? 520));

  return {
    x:
      Number.isFinite(bounds.x) && bounds.x >= display.x && bounds.x <= display.x + display.width - 80
        ? bounds.x
        : display.x + display.width - width - 48,
    y:
      Number.isFinite(bounds.y) && bounds.y >= display.y && bounds.y <= display.y + display.height - 80
        ? bounds.y
        : display.y + 96,
    width,
    height,
  };
};

const sendSupplyOverlayMessage = (channel, payload) => {
  for (const window of [overlayWindow, overlaySettingsWindow]) {
    if (!window || window.isDestroyed()) {
      continue;
    }

    window.webContents.send(channel, payload);
  }
};

const broadcastState = () => {
  sendSupplyOverlayMessage("supply-overlay:state", cloneState());
};

const persistState = () => {
  try {
    saveState(app, state);
  } catch (error) {
    logStartup("supply overlay state save failed", error);
  }
};

const applyOverlaySettingsInteraction = ({ focus = false } = {}) => {
  if (!overlaySettingsWindow || overlaySettingsWindow.isDestroyed()) {
    return;
  }

  overlaySettingsWindow.setFocusable(true);
  overlaySettingsWindow.setAlwaysOnTop(false);
  showOnAllWorkspaces(overlaySettingsWindow);
  if (overlaySettingsWindow.isVisible()) {
    if (focus) {
      overlaySettingsWindow.moveTop();
      overlaySettingsWindow.focus();
    }
  }
};

const isOverlayInteractionActive = (targetWindow) => {
  if (overlayInteractionLeaseUntil <= Date.now()) {
    overlayInteractionWindowId = 0;
    overlayInteractionLeaseUntil = 0;
    return false;
  }

  return Boolean(
    targetWindow
    && !targetWindow.isDestroyed()
    && targetWindow.id === overlayInteractionWindowId,
  );
};

const beginOverlayInteraction = (targetWindow) => {
  if (!targetWindow || targetWindow.isDestroyed()) {
    return false;
  }

  overlayInteractionWindowId = targetWindow.id;
  overlayInteractionLeaseUntil = Date.now() + 2 * 60 * 1000;

  const isSettingsInteraction = targetWindow === overlaySettingsWindow;
  targetWindow.setFocusable(true);
  targetWindow.setAlwaysOnTop(!isSettingsInteraction, "screen-saver", 2);
  showOnAllWorkspaces(targetWindow);
  if (isSettingsInteraction && overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.setAlwaysOnTop(false);
  }
  if (!targetWindow.isVisible()) {
    targetWindow.show();
  }
  targetWindow.moveTop();
  targetWindow.focus();
  return true;
};

const finishOverlayInteraction = (targetWindow) => {
  if (
    targetWindow
    && !targetWindow.isDestroyed()
    && overlayInteractionWindowId
    && targetWindow.id !== overlayInteractionWindowId
  ) {
    return false;
  }

  overlayInteractionWindowId = 0;
  overlayInteractionLeaseUntil = 0;
  applyWindowInteraction();
  return true;
};

const applyWindowInteraction = () => {
  if (!overlayWindow || overlayWindow.isDestroyed()) {
    return;
  }

  showOnAllWorkspaces(overlayWindow);
  overlayWindow.setIgnoreMouseEvents(false);
  overlayWindow.setFocusable(true);

  if (overlaySettingsWindow && !overlaySettingsWindow.isDestroyed() && overlaySettingsWindow.isVisible()) {
    overlayWindow.setAlwaysOnTop(false);
    applyOverlaySettingsInteraction();
    return;
  }

  overlayWindow.setAlwaysOnTop(true, "screen-saver", 1);
  if (overlayWindow.isVisible() && !isOverlayInteractionActive(overlayWindow)) {
    overlayWindow.moveTop();
  }
};

const getShortcutStateSignature = (candidate) => JSON.stringify({
  shortcuts: candidate?.overlay?.shortcuts ?? {},
  supplies: (candidate?.supplies ?? []).map((entry) => [entry.id, entry.hotkey]),
});

const updateState = (updater, {
  persist = true,
  register = true,
  broadcast = true,
  interaction = true,
} = {}) => {
  state = normalizeState(typeof updater === "function" ? updater(cloneState()) : updater);

  if (persist) {
    persistState();
  }

  if (register) {
    registerShortcuts();
  }

  syncGamepadPoller();

  if (interaction) {
    applyWindowInteraction();
  }

  if (broadcast) {
    broadcastState();
  }

  return cloneState();
};

const setShortcutWarnings = (warnings) => {
  state = normalizeState({
    ...state,
    shortcutWarnings: warnings,
  });
  persistState();
  broadcastState();
};

const unregisterOverlayShortcuts = () => {
  overlayShortcutTest?.finish("cancelled");
  for (const accelerator of registeredAccelerators.values()) {
    globalShortcut.unregister(accelerator);
  }
  registeredAccelerators.clear();
};

const normalizeAcceleratorKey = (accelerator) => accelerator.trim().toLowerCase();

const registerAccelerator = (entries, warnings, key, accelerator, description, callback) => {
  if (!accelerator) {
    return;
  }

  const normalizedKey = normalizeAcceleratorKey(accelerator);
  if (entries.has(normalizedKey)) {
    warnings[key] = `Duplicate hotkey: ${accelerator}`;
    return;
  }

  entries.set(normalizedKey, key);
  const registered = globalShortcut.register(accelerator, () => {
    if (overlayShortcutTest?.key === key) {
      overlayShortcutTest.finish("received");
      return;
    }
    callback();
  });
  if (!registered) {
    warnings[key] = `Could not register ${description}: ${accelerator}`;
    return;
  }

  registeredAccelerators.set(key, accelerator);
};

const showOverlayWindow = () => {
  updateState(
    (current) => ({
      ...current,
      overlay: {
        ...current.overlay,
        visible: true,
      },
    }),
    { register: false, broadcast: false },
  );

  const window = createOverlayWindow();
  window.showInactive();
  applyWindowInteraction();
  broadcastState();
  // Opening the HUD is an explicit freshness boundary. These checks bypass the
  // manual refresh cooldown, keep their existing request de-duplication, and
  // fall back quietly to the last saved data when a source is offline.
  if (!isOverlayOnlyDistribution) void Promise.allSettled([
    fetchAlphaTrackerJson("landing-status"),
    fetchAlphaTrackerJson("alpha-spawn-data"),
  ]).then((results) => {
    const failed = results.filter((result) => result.status === "rejected").length;
    logStartup(`overlay launch live checks completed failed=${failed}`);
  });
  return cloneState();
};

const captureOverlayScreenshotToClipboard = async () => {
  if (!overlayWindow || overlayWindow.isDestroyed() || !overlayWindow.isVisible()) {
    return { ok: false, error: "Open the overlay before taking a screenshot." };
  }

  try {
    const image = await withCaptureTimeout(overlayWindow.webContents.capturePage());
    if (image.isEmpty()) throw new Error("The overlay screenshot was empty. Please try again.");
    clipboard.writeImage(image);
    return { ok: true, copied: true };
  } catch (error) {
    logStartup("overlay screenshot failed", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not copy the overlay screenshot.",
    };
  }
};

function registerShortcuts() {
  if (!app.isReady()) {
    return;
  }

  unregisterOverlayShortcuts();
  const entries = new Map();
  const warnings = {};
  const shortcuts = state.overlay.shortcuts;

  registerAccelerator(entries, warnings, "global:toggleOverlay", shortcuts.toggleOverlay, "show/hide", () => {
    if (!overlayWindow || overlayWindow.isDestroyed()) {
      showOverlayWindow();
      return;
    }

    if (overlayWindow.isVisible()) {
      overlayWindow.hide();
      updateState(
        (current) => ({
          ...current,
          overlay: {
            ...current.overlay,
            visible: false,
          },
        }),
        { register: false },
      );
    } else {
      showOverlayWindow();
    }
  });

  registerAccelerator(entries, warnings, "global:resetSession", shortcuts.resetSession, "session reset", () => {
    resetSession({ register: false });
  });

  registerAccelerator(entries, warnings, "global:captureScreenshot", shortcuts.captureScreenshot, "overlay screenshot", () => {
    void captureOverlayScreenshotToClipboard();
  });

  registerAccelerator(entries, warnings, "global:captureLastOcrBox", "PrintScreen", "last OCR box capture", () => {
    void captureLastOcrRegionAndBroadcast();
  });

  for (const supply of state.supplies) {
    if (supply.hidden) {
      continue;
    }

    registerAccelerator(
      entries,
      warnings,
      `item:${supply.id}:increment`,
      supply.hotkey,
      `${supply.name} increment`,
      () => adjustSupply(supply.id, 1, { register: false }),
    );
    registerAccelerator(
      entries,
      warnings,
      `item:${supply.id}:decrement`,
      supply.decrementHotkey,
      `${supply.name} decrement`,
      () => adjustSupply(supply.id, -1, { register: false }),
    );
  }

  setShortcutWarnings(warnings);
}

const startKeepOnTopGuard = () => {
  if (keepOnTopTimer) {
    clearInterval(keepOnTopTimer);
  }

  keepOnTopTimer = setInterval(() => {
    if (captureOcrRegion.isActive()) return;
    if (!overlayWindow || overlayWindow.isDestroyed() || !overlayWindow.isVisible()) {
      return;
    }

    if (overlaySettingsWindow && !overlaySettingsWindow.isDestroyed() && overlaySettingsWindow.isVisible()) {
      overlayWindow.setAlwaysOnTop(false);
      applyOverlaySettingsInteraction();
      return;
    }

    overlayWindow.setAlwaysOnTop(true, "screen-saver", 1);
    if (!isOverlayInteractionActive(overlayWindow)) {
      overlayWindow.moveTop();
    }
  }, 1500);
};

const stopKeepOnTopGuard = () => {
  if (keepOnTopTimer) {
    clearInterval(keepOnTopTimer);
    keepOnTopTimer = undefined;
  }
};

const hasGamepadBindings = (current) =>
  current?.supplies?.some((supply) => supply.gamepadButton || supply.decrementGamepadButton);

const handleGamepadButtonPress = (button) => {
  if (!/^B\d{1,2}$/.test(button) || !state) {
    return;
  }

  if (activeGamepadCaptureKey) {
    sendSupplyOverlayMessage("supply-overlay:gamepad-captured", {
      key: activeGamepadCaptureKey,
      button,
    });
    activeGamepadCaptureKey = "";
    return;
  }

  if (!state.overlay.gamepadEnabled && (eyeTest || !hasGamepadBindings(state))) {
    return;
  }

  const incrementSupply = state.supplies.find(
    (supply) => !supply.hidden && supply.gamepadButton === button,
  );
  if (incrementSupply) {
    adjustSupply(incrementSupply.id, 1, { register: false });
    return;
  }

  const decrementSupply = state.supplies.find(
    (supply) => !supply.hidden && supply.decrementGamepadButton === button,
  );
  if (decrementSupply) {
    adjustSupply(decrementSupply.id, -1, { register: false });
  }
};

const getPowerShellPath = () =>
  process.env.SystemRoot
    ? path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
    : "powershell.exe";

const writeGamepadPollerScript = () => {
  const scriptPath = path.join(app.getPath("userData"), "xinput-gamepad-poller.ps1");
  mkdirSync(path.dirname(scriptPath), { recursive: true });
  writeFileSync(scriptPath, GAMEPAD_POLLER_SCRIPT, "utf8");
  return scriptPath;
};

const startGamepadPoller = () => {
  if (process.platform !== "win32" || gamepadPoller) {
    return;
  }

  try {
    const scriptPath = writeGamepadPollerScript();
    gamepadPoller = spawn(
      getPowerShellPath(),
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath],
      { windowsHide: true },
    );
  } catch (error) {
    console.error("Controller listener could not start:", error);
    gamepadPoller = undefined;
    return;
  }

  gamepadPoller.stdout?.setEncoding("utf8");
  gamepadPoller.stdout?.on("data", (chunk) => {
    try {
      gamepadOutputBuffer += chunk;
      const lines = gamepadOutputBuffer.split(/\r?\n/);
      gamepadOutputBuffer = lines.pop() ?? "";

      for (const line of lines) {
        handleGamepadButtonPress(line.trim());
      }
    } catch (error) {
      console.error("Controller button handling failed:", error);
    }
  });

  gamepadPoller.stderr?.setEncoding("utf8");
  gamepadPoller.stderr?.on("data", (chunk) => {
    const text = String(chunk).trim();
    if (text) {
      console.error("Controller listener:", text);
    }
  });

  gamepadPoller.on("error", (error) => {
    console.error("Controller listener failed:", error);
    gamepadPoller = undefined;
    gamepadOutputBuffer = "";
  });

  gamepadPoller.on("close", (code) => {
    if (code && code !== 0) {
      console.error(`Controller listener stopped with exit code ${code}.`);
    }
    gamepadPoller = undefined;
    gamepadOutputBuffer = "";
  });
};

const stopGamepadPoller = () => {
  if (gamepadPollerStartTimer) {
    clearTimeout(gamepadPollerStartTimer);
    gamepadPollerStartTimer = undefined;
  }

  if (!gamepadPoller) {
    return;
  }

  gamepadPoller.kill();
  gamepadPoller = undefined;
  gamepadOutputBuffer = "";
};

function syncGamepadPoller() {
  if (!app.isReady() || !state) {
    return;
  }

  const shouldRun = Boolean(
    activeGamepadCaptureKey
    || state.overlay.gamepadEnabled
    || (!eyeTest && hasGamepadBindings(state)),
  );
  if (shouldRun) {
    startGamepadPoller();
  } else {
    stopGamepadPoller();
  }
}

const adjustSupply = (id, delta, options = {}) =>
  updateState(
    (current) => ({
      ...current,
      supplies: current.supplies.map((supply) =>
        supply.id === id
          ? {
              ...supply,
              count: Math.max(0, Math.min(999999, supply.count + delta)),
            }
          : supply,
      ),
    }),
    options,
  );

const resetSupply = (id, options = {}) =>
  updateState(
    (current) => ({
      ...current,
      supplies: current.supplies.map((supply) =>
        supply.id === id
          ? {
              ...supply,
              count: 0,
            }
          : supply,
      ),
    }),
    options,
  );

const resetSession = (options = {}) => {
  const resetAt = Date.now();
  return updateState((current) => {
    lastSessionReset = {
      resetAt,
      previousSession: current.session,
      counts: new Map(current.supplies.map(supply => [supply.id, supply.count])),
    };
    return {
      ...current,
      session: { startedAt: resetAt },
      supplies: current.supplies.map(supply => ({ ...supply, count: 0 })),
    };
  }, options);
};

const undoSessionReset = () => {
  const reset = lastSessionReset;
  if (!reset || Date.now() - reset.resetAt > 30_000 || state.session.startedAt !== reset.resetAt) return false;
  updateState(current => ({
    ...current,
    session: reset.previousSession,
    supplies: current.supplies.map(supply => ({ ...supply, count: supply.count + (reset.counts.get(supply.id) ?? 0) })),
  }), { register: false });
  lastSessionReset = null;
  return true;
};

let boundsSaveTimer;
const flushWindowBounds = () => {
  if (!boundsSaveTimer) return;
  clearTimeout(boundsSaveTimer);
  boundsSaveTimer = undefined;
  persistState();
};
const rememberWindowBounds = () => {
  if (!overlayWindow || overlayWindow.isDestroyed() || !state || overlayWindow.isMinimized()) return;
  const bounds = overlayWindow.getBounds();
  const prev = state.overlay.bounds;
  if (prev && prev.x === bounds.x && prev.y === bounds.y &&
      prev.width === bounds.width && prev.height === bounds.height) return;
  // The window owns its geometry. Don't reconfigure focus, input or shortcuts
  // on every native resize notification. Persist the most recent state at rest.
  state.overlay.bounds = bounds;
  if (boundsSaveTimer) boundsSaveTimer.refresh();
  else boundsSaveTimer = setTimeout(flushWindowBounds, 180);
};

const parseSetCookieHeader = (setCookieHeader) => {
  const values = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];

  return values
    .map((value) => String(value).split(";")[0].trim())
    .filter(Boolean)
    .join("; ");
};

const { createTrackerRequestCoordinator, trackerHttpError } = require('./trackerRequestCoordinator.cjs');

const fetchAlphaTrackerText = (path, headers = {}) =>
  new Promise((resolve, reject) => {
    const request = https.get(
      {
        hostname: "alpha.pokemmotools.org",
        path,
        headers: {
          "User-Agent": `${APP_NAME}/0.1 Mozilla/5.0`,
          ...headers,
        },
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          const body = Buffer.concat(chunks).toString("utf8");
          if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
            reject(trackerHttpError(response.statusCode, response.headers['retry-after']));
            return;
          }

          resolve({
            body,
            statusCode: response.statusCode,
            headers: response.headers,
          });
        });
      },
    );

    request.setTimeout(12000, () => {
      request.destroy(new Error("Tracker source timed out."));
    });
    request.on("error", reject);
  });

const getLandingStatusAuth = createTrackerRequestCoordinator(async (force = false) => {
  if (
    !force &&
    landingStatusAuth.token &&
    landingStatusAuth.cookie &&
    Date.now() - landingStatusAuth.receivedAt < 5 * 60 * 1000
  ) {
    return landingStatusAuth;
  }

  const response = await fetchAlphaTrackerText("/", {
    Accept: "text/html,application/xhtml+xml",
    "Cache-Control": "no-cache",
    Pragma: "no-cache",
  });
  const tokenMatch = response.body.match(
    /<meta\s+name=["']landing-status-token["']\s+content=["']([^"']+)["']/i,
  );

  landingStatusAuth = {
    token: tokenMatch?.[1] ?? "",
    cookie: parseSetCookieHeader(response.headers["set-cookie"]),
    receivedAt: Date.now(),
  };

  return landingStatusAuth;
});

const requestAlphaTrackerJson = (kind, auth) =>
  new Promise((resolve, reject) => {
    const endpoint = alphaTrackerEndpoints.get(kind);
    if (!endpoint) {
      reject(new Error("Unknown tracker endpoint."));
      return;
    }

    const separator = endpoint.includes("?") ? "&" : "?";
    const headers = {
      Accept: "application/json",
      "Cache-Control": "no-cache",
      Pragma: "no-cache",
      Referer: "https://alpha.pokemmotools.org/",
      Origin: "https://alpha.pokemmotools.org",
      "X-Requested-With": "XMLHttpRequest",
      "User-Agent": `${APP_NAME}/0.1 Mozilla/5.0`,
    };

    if (kind === "landing-status") {
      if (auth?.token) {
        headers["X-Landing-Status-Token"] = auth.token;
      }
      if (auth?.cookie) {
        headers.Cookie = auth.cookie;
      }
    }

    const request = https.get(
      {
        hostname: "alpha.pokemmotools.org",
        path: `${endpoint}${separator}_=${Date.now()}`,
        headers,
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          const body = Buffer.concat(chunks).toString("utf8");
          if (response.statusCode === 204) {
            reject(new Error("Tracker source returned 204."));
            return;
          }

          if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
            reject(trackerHttpError(response.statusCode, response.headers['retry-after']));
            return;
          }

          try {
            resolve(JSON.parse(body));
          } catch (error) {
            reject(error);
          }
        });
      },
    );

    request.setTimeout(12000, () => {
      request.destroy(new Error("Tracker source timed out."));
    });
    request.on("error", reject);
  });

const fetchAlphaTrackerJson = createTrackerRequestCoordinator(async (kind) => {
  if (isOverlayOnlyDistribution) throw new Error("Standalone Vision uses personal ntfy reports.");
  const auth = kind === "landing-status" ? await getLandingStatusAuth() : null;

  try {
    const parsed = await requestAlphaTrackerJson(kind, auth);
    alphaTrackerCache.set(kind, {
      receivedAt: Date.now(),
      data: parsed,
    });
    return parsed;
  } catch (error) {
    if (kind === "landing-status" && (error?.statusCode === 401 || error?.statusCode === 403)) {
      const freshAuth = await getLandingStatusAuth(true);
      const parsed = await requestAlphaTrackerJson(kind, freshAuth);
      alphaTrackerCache.set(kind, {
        receivedAt: Date.now(),
        data: parsed,
      });
      return parsed;
    }

    throw error;
  }
});

const readCachedAlphaTrackerJson = (kind) => {
  const cached = alphaTrackerCache.get(kind);
  if (!cached || Date.now() - cached.receivedAt > 10 * 60 * 1000) {
    return null;
  }

  return cached.data;
};

const liveBridgeHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "accept, content-type, cache-control, pragma",
  "cache-control": "no-store, no-cache, must-revalidate",
  "content-type": "application/json; charset=utf-8",
};

const sendLiveBridgeJson = (response, statusCode, payload) => {
  response.writeHead(statusCode, liveBridgeHeaders);
  response.end(JSON.stringify(payload));
};

const shinyTrackerStorePath = () => path.join(app.getPath("userData"), SHINY_TRACKER_STORE_FILE);
const shinyImageFolder=()=>path.join(app.getPath('userData'),'Shiny Images');
let shinyImageSync, pendingShinyImages;
const queueShinyImages=entries=>{
  pendingShinyImages=Array.isArray(entries)?entries:[];
  if(!shinyImageSync)shinyImageSync=(async()=>{
    let result;
    while(pendingShinyImages){const batch=pendingShinyImages;pendingShinyImages=undefined;result=await require('./shinyImageLibrary.cjs').syncShinyImages(shinyImageFolder(),batch);}
    return result;
  })().finally(()=>{shinyImageSync=undefined;});
  return shinyImageSync;
};

const loadShinyTrackerStore = () => {
  const storePath = shinyTrackerStorePath();

  if (!existsSync(storePath)) {
    return null;
  }

  try {
    return JSON.parse(readFileSync(storePath, "utf8"));
  } catch (error) {
    console.warn("Could not read shiny tracker desktop save:", error.message);
    return null;
  }
};

const saveShinyTrackerStore = (payload) => {
  const storePath = shinyTrackerStorePath();
  const tempPath = `${storePath}.tmp`;
  const snapshot = {
    ...(payload && typeof payload === "object" ? payload : {}),
    version: 1,
    updatedAt: new Date().toISOString(),
  };

  mkdirSync(path.dirname(storePath), { recursive: true });
  writeFileSync(tempPath, JSON.stringify(snapshot, null, 2), "utf8");
  renameSync(tempPath, storePath);
  queueShinyImages(snapshot.entries).catch(error=>logStartup('shiny image folder sync failed',error));

  return { ok: true, path: storePath };
};

const discordAlertStorePath = () => path.join(app.getPath("userData"), DISCORD_ALERT_STORE_FILE);

const defaultDiscordAlertSettings = () => ({
  version: 1,
  enabled: false,
  alertAlpha: true,
  onlyActiveAlpha: true,
  webhookUrl: "",
  lastSent: {},
  updatedAt: "",
});

const isDiscordWebhookUrl = (value) => {
  if (typeof value !== "string" || !value.trim()) {
    return false;
  }

  try {
    const parsed = new URL(value.trim());
    return (
      parsed.protocol === "https:" &&
      /(^|\.)discord(?:app)?\.com$/i.test(parsed.hostname) &&
      /^\/api\/webhooks\/\d+\/[^/]+/i.test(parsed.pathname)
    );
  } catch {
    return false;
  }
};

const loadDiscordAlertStore = () => {
  const storePath = discordAlertStorePath();
  const fallback = defaultDiscordAlertSettings();

  if (!existsSync(storePath)) {
    return fallback;
  }

  try {
    const raw = JSON.parse(readFileSync(storePath, "utf8"));
    return {
      ...fallback,
      ...(raw && typeof raw === "object" ? raw : {}),
      enabled: raw?.enabled === true,
      alertAlpha: raw?.alertAlpha !== false,
      onlyActiveAlpha: raw?.onlyActiveAlpha !== false,
      webhookUrl: typeof raw?.webhookUrl === "string" ? raw.webhookUrl : "",
      lastSent: raw?.lastSent && typeof raw.lastSent === "object" ? raw.lastSent : {},
    };
  } catch (error) {
    console.warn("Could not read Discord alert settings:", error.message);
    return fallback;
  }
};

const saveDiscordAlertStore = (settings) => {
  const storePath = discordAlertStorePath();
  const tempPath = `${storePath}.tmp`;
  const snapshot = {
    ...defaultDiscordAlertSettings(),
    ...settings,
    version: 1,
    updatedAt: new Date().toISOString(),
  };

  mkdirSync(path.dirname(storePath), { recursive: true });
  writeFileSync(tempPath, JSON.stringify(snapshot, null, 2), "utf8");
  renameSync(tempPath, storePath);

  return snapshot;
};

const getDiscordAlertSettingsForRenderer = () => {
  const settings = loadDiscordAlertStore();
  return {
    enabled: settings.enabled,
    alertAlpha: settings.alertAlpha,
    onlyActiveAlpha: settings.onlyActiveAlpha,
    hasWebhook: isDiscordWebhookUrl(settings.webhookUrl),
    updatedAt: settings.updatedAt,
  };
};

const saveDiscordAlertSettings = (payload) => {
  const current = loadDiscordAlertStore();
  const incoming = payload && typeof payload === "object" ? payload : {};
  const nextWebhookUrl =
    typeof incoming.webhookUrl === "string" && incoming.webhookUrl.trim()
      ? incoming.webhookUrl.trim()
      : current.webhookUrl;

  if (nextWebhookUrl && !isDiscordWebhookUrl(nextWebhookUrl)) {
    throw new Error("That does not look like a Discord webhook URL.");
  }

  const saved = saveDiscordAlertStore({
    ...current,
    enabled: incoming.enabled === true,
    alertAlpha: incoming.alertAlpha !== false,
    onlyActiveAlpha: incoming.onlyActiveAlpha !== false,
    webhookUrl: nextWebhookUrl,
    lastSent: current.lastSent,
  });

  return getDiscordAlertSettingsForRenderer(saved);
};

const getDiscordAttachmentMime = (filePath) => {
  const extension = path.extname(filePath).toLowerCase();
  if (extension === ".gif") return "image/gif";
  if (extension === ".png") return "image/png";
  if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
  if (extension === ".webp") return "image/webp";
  return "application/octet-stream";
};

const buildDiscordMultipartBody = (payload, attachment) => {
  const boundary = `----pokemmo-dex-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const payloadJson = JSON.stringify(payload);
  const parts = [
    Buffer.from(
      `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="payload_json"\r\n` +
        `Content-Type: application/json\r\n\r\n` +
        `${payloadJson}\r\n`,
      "utf8",
    ),
  ];

  if (attachment?.filePath && existsSync(attachment.filePath)) {
    const fileName = (attachment.fileName || path.basename(attachment.filePath)).replace(/"/g, "");
    parts.push(
      Buffer.from(
        `--${boundary}\r\n` +
          `Content-Disposition: form-data; name="files[0]"; filename="${fileName}"\r\n` +
          `Content-Type: ${getDiscordAttachmentMime(attachment.filePath)}\r\n\r\n`,
        "utf8",
      ),
      readFileSync(attachment.filePath),
      Buffer.from("\r\n", "utf8"),
    );
  }

  parts.push(Buffer.from(`--${boundary}--\r\n`, "utf8"));
  return {
    body: Buffer.concat(parts),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
};

const postDiscordWebhook = (webhookUrl, payload, attachment) =>
  new Promise((resolve, reject) => {
    if (!isDiscordWebhookUrl(webhookUrl)) {
      reject(new Error("Discord webhook URL is missing or invalid."));
      return;
    }

    const multipart = attachment?.filePath ? buildDiscordMultipartBody(payload, attachment) : null;
    const body = multipart?.body ?? Buffer.from(JSON.stringify(payload), "utf8");
    const parsed = new URL(webhookUrl);
    const request = https.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        path: `${parsed.pathname}${parsed.search}`,
        method: "POST",
        headers: {
          "content-type": multipart?.contentType ?? "application/json",
          "content-length": body.length,
          "User-Agent": `${APP_NAME}/0.1`,
        },
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          if (response.statusCode && response.statusCode >= 200 && response.statusCode < 300) {
            resolve({ ok: true });
            return;
          }

          const message = Buffer.concat(chunks).toString("utf8").slice(0, 240);
          reject(new Error(`Discord returned ${response.statusCode || "an error"}.${message ? ` ${message}` : ""}`));
        });
      },
    );

    request.setTimeout(12000, () => {
      request.destroy(new Error("Discord webhook timed out."));
    });
    request.on("error", reject);
    request.write(body);
    request.end();
  });

const formatDiscordTimestamp = (milliseconds) =>
  Number.isFinite(milliseconds) && milliseconds > 0
    ? `<t:${Math.floor(milliseconds / 1000)}:R>`
    : "Time unknown";

const formatDiscordClock = (milliseconds) =>
  Number.isFinite(milliseconds) && milliseconds > 0
    ? `<t:${Math.floor(milliseconds / 1000)}:t>`
    : "Time unknown";

const parseTrackerDateMs = (value) => {
  const text = cleanDiscordText(value);
  const match = text.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2}).*?UTC([+-]\d{2}:\d{2})/);
  if (match) {
    const parsed = Date.parse(`${match[1]}T${match[2]}${match[3]}`);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? parsed : 0;
};

const parseUtcOffsetMinutes = (value) => {
  const match = cleanDiscordText(value).match(/UTC([+-])(\d{2}):(\d{2})/);
  if (!match) {
    return 0;
  }

  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
};

const htmlText = (value) =>
  cleanDiscordText(
    String(value ?? "")
      .replace(/<[^>]*>/g, " ")
      .replace(/&rarr;|&#8594;/gi, "->")
      .replace(/&nbsp;/gi, " "),
  );

const parseAlphaSlotCards = (statusPayload) => {
  const html = String(statusPayload?.time_slots_section_html ?? "");
  const nowMs = parseTrackerDateMs(statusPayload?.now_label);
  const nowText = cleanDiscordText(statusPayload?.now_label);
  const nowDateMatch = nowText.match(/^(\d{4}-\d{2}-\d{2})/);
  const offsetMinutes = parseUtcOffsetMinutes(nowText);
  const baseDate = nowDateMatch?.[1];

  if (!html || !nowMs || !baseDate) {
    return [];
  }

  const cards = [...html.matchAll(/<article\b[^>]*class="([^"]*\btime-slot-card\b[^"]*)"[^>]*>([\s\S]*?)<\/article>/gi)];
  const offsetSign = offsetMinutes < 0 ? "-" : "+";
  const absoluteOffset = Math.abs(offsetMinutes);
  const offsetText = `${offsetSign}${String(Math.floor(absoluteOffset / 60)).padStart(2, "0")}:${String(
    absoluteOffset % 60,
  ).padStart(2, "0")}`;

  const parseTimeOnDate = (dateText, timeText) => Date.parse(`${dateText}T${timeText}:00${offsetText}`);
  const shiftDate = (dateText, days) => {
    const date = new Date(`${dateText}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };

  return cards.map((match, index) => {
    const className = match[1] || "";
    const body = match[2] || "";
    const label = htmlText(body.match(/time-slot-label[^>]*>([\s\S]*?)<\/p>/i)?.[1]) || `Time Slot ${index + 1}`;
    const windowText = htmlText(body.match(/time-slot-window[^>]*>([\s\S]*?)<\/p>/i)?.[1]);
    const status = htmlText(body.match(/time-slot-status[^>]*>([\s\S]*?)<\/p>/i)?.[1]);
    const timeMatch = windowText.match(/(\d{2}:\d{2})\s*(?:->|→|-)\s*(\d{2}:\d{2})/);

    if (!timeMatch) {
      return { label, window: windowText, status, isCurrent: className.includes("is-current") };
    }

    const candidates = [-1, 0, 1].map((dayOffset) => {
      const startDate = shiftDate(baseDate, dayOffset);
      let startMs = parseTimeOnDate(startDate, timeMatch[1]);
      let endMs = parseTimeOnDate(startDate, timeMatch[2]);
      if (endMs <= startMs) {
        endMs += 24 * 60 * 60 * 1000;
      }
      return { startMs, endMs };
    });
    const currentCandidate = candidates.find((candidate) => nowMs >= candidate.startMs && nowMs <= candidate.endMs);
    const nearestCandidate =
      currentCandidate ||
      candidates
        .slice()
        .sort((a, b) => Math.abs(a.startMs - nowMs) - Math.abs(b.startMs - nowMs))[0];

    return {
      label,
      window: windowText,
      status,
      isCurrent: className.includes("is-current") || Boolean(currentCandidate),
      startMs: nearestCandidate?.startMs || 0,
      endMs: nearestCandidate?.endMs || 0,
    };
  });
};

const cleanDiscordText = (value) =>
  String(value ?? "")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();

const truncateDiscordText = (value, maxLength = 1024) => {
  const text = cleanDiscordText(value);
  return text.length > maxLength ? `${text.slice(0, maxLength - 3)}...` : text;
};

const normalizeAlphaLookup = (value) =>
  cleanDiscordText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

const toArray = (value) => (Array.isArray(value) ? value.map(cleanDiscordText).filter(Boolean) : []);

const staticAlphaSpawnDataPathCandidates = () => [
  path.join(distRootPath(), "data", "alpha-spawn-data.json"),
  path.join(__dirname, "..", "public", "data", "alpha-spawn-data.json"),
];

const readStaticAlphaSpawnData = () => {
  for (const candidate of staticAlphaSpawnDataPathCandidates()) {
    if (!existsSync(candidate)) {
      continue;
    }

    try {
      return JSON.parse(readFileSync(candidate, "utf8"));
    } catch (error) {
      console.warn("Could not read local alpha spawn data:", error.message);
    }
  }

  return null;
};

const getAlphaSpawnDataForDiscord = async () => {
  const cached = readCachedAlphaTrackerJson("alpha-spawn-data");
  if (cached) {
    return cached;
  }

  try {
    return await fetchAlphaTrackerJson("alpha-spawn-data");
  } catch {
    return readStaticAlphaSpawnData();
  }
};

const findAlphaSpawnDetails = (payload, alpha) => {
  if (!payload || typeof payload !== "object" || !alpha?.name) {
    return null;
  }

  const alphaName = normalizeAlphaLookup(alpha.name);
  const alphaRegion = normalizeAlphaLookup(alpha.region);
  const alphaLocation = normalizeAlphaLookup(alpha.location);
  const matches = [];

  for (const [region, locations] of Object.entries(payload)) {
    if (!locations || typeof locations !== "object") {
      continue;
    }

    for (const [location, spawns] of Object.entries(locations)) {
      if (!Array.isArray(spawns)) {
        continue;
      }

      for (const spawn of spawns) {
        if (normalizeAlphaLookup(spawn?.name) !== alphaName) {
          continue;
        }

        const data = spawn?.data && typeof spawn.data === "object" ? spawn.data : {};
        const specificLocation = cleanDiscordText(data["Specific Location"] || location);
        const regionName = cleanDiscordText(data.Region || region);
        let score = 1;

        if (normalizeAlphaLookup(regionName) === alphaRegion) {
          score += 4;
        }

        const locationCandidates = [
          location,
          specificLocation,
          data["Location Notes"],
        ].map(normalizeAlphaLookup);
        if (locationCandidates.includes(alphaLocation)) {
          score += 8;
        }

        matches.push({
          score,
          region: regionName,
          location: specificLocation,
          locationNotes: cleanDiscordText(data["Location Notes"]),
          mapLink: cleanDiscordText(data["Map Link"]),
          hms: toArray(data.HMs),
          eggGroups: toArray(data["Egg Group"]),
          maleRatio: cleanDiscordText(data["Male Ratio"]),
          ability: cleanDiscordText(data.Ability),
          moveset: toArray(data.Moveset),
          notes: toArray(data.Notes),
          tier: Number.isFinite(Number(data.Tier)) ? Number(data.Tier) : null,
        });
      }
    }
  }

  return matches.sort((a, b) => b.score - a.score)[0] ?? null;
};

const readHtmlDataAttribute = (html, attributeName) => {
  const pattern = new RegExp(`${attributeName}="([^"]*)"`, "i");
  return cleanDiscordText(html.match(pattern)?.[1]);
};

const parseLatestAlphaForDiscord = (statusPayload) => {
  const detailsHtml = String(statusPayload?.latest_ping_details_html ?? "");
  const name = cleanDiscordText(
    statusPayload?.latest_ping_value_text ||
      statusPayload?.latest_ping_value ||
      statusPayload?.latest_ping_raw,
  );

  if (!name || String(statusPayload?.latest_ping_has_data ?? "1") === "0") {
    return null;
  }

  const href = detailsHtml.match(/<a\b[^>]*href="([^"]*)"/i)?.[1] || "/alpha-list";
  const startedAtMs = parseTrackerDateMs(statusPayload?.latest_ping_time);

  return {
    name,
    imageUrl: cleanDiscordText(statusPayload?.latest_ping_image_url),
    time: cleanDiscordText(statusPayload?.latest_ping_time),
    age: cleanDiscordText(statusPayload?.latest_ping_age),
    region: readHtmlDataAttribute(detailsHtml, "data-region"),
    location: readHtmlDataAttribute(detailsHtml, "data-location"),
    caller: cleanDiscordText(detailsHtml.match(/class="ping-by"[^>]*>([\s\S]*?)<\/span>/i)?.[1]).replace(
      /^Called by\s*/i,
      "",
    ),
    href: new URL(href, "https://alpha.pokemmotools.org").toString(),
    hasData: true,
    startedAtMs,
    expiresAtMs: startedAtMs ? startedAtMs + ALPHA_DURATION_MS : 0,
  };
};

const getAlphaDiscordContext = async (alpha, statusPayload) => {
  if (alpha?.sourceDetails) {
    return {
      spawnDetails: {
        region: cleanDiscordText(alpha.sourceDetails.region) || alpha.region,
        location: cleanDiscordText(alpha.sourceDetails.location) || alpha.location,
        locationNotes: cleanDiscordText(alpha.sourceDetails.locationNotes),
        mapLink: cleanDiscordText(alpha.sourceDetails.mapLink),
        hms: toArray(alpha.sourceDetails.hms),
        eggGroups: toArray(alpha.sourceDetails.eggGroups),
        maleRatio: cleanDiscordText(alpha.sourceDetails.maleRatio),
        ability: cleanDiscordText(alpha.sourceDetails.ability),
        moveset: toArray(alpha.sourceDetails.moveset),
        notes: toArray(alpha.sourceDetails.notes),
        tier: Number.isFinite(Number(alpha.sourceDetails.tier)) ? Number(alpha.sourceDetails.tier) : null,
      },
      nextAlphaWindow: getNextAlphaWindow(alpha?.startedAtMs),
    };
  }

  const spawnData = await getAlphaSpawnDataForDiscord();
  const slots = parseAlphaSlotCards(statusPayload);

  return {
    spawnDetails: findAlphaSpawnDetails(spawnData, alpha),
    nextAlphaWindow: getNextAlphaWindowFromSlots(slots) || getNextAlphaWindow(alpha?.startedAtMs),
  };
};

const ALPHA_SLOT_WINDOWS_UTC = [
  { start: 0, end: 4 * 60 + 45 },
  { start: 6 * 60, end: 10 * 60 + 45 },
  { start: 12 * 60, end: 16 * 60 + 45 },
  { start: 18 * 60, end: 22 * 60 + 45 },
];

const getUtcDayStartMs = (milliseconds) => {
  const date = new Date(milliseconds);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
};

const buildAlphaSlot = (dayStartMs, index) => ({
  index,
  dayStartMs,
  startMs: dayStartMs + ALPHA_SLOT_WINDOWS_UTC[index].start * 60 * 1000,
  endMs: dayStartMs + ALPHA_SLOT_WINDOWS_UTC[index].end * 60 * 1000,
});

const getAlphaSlotForTime = (milliseconds) => {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) {
    return null;
  }

  const dayStartMs = getUtcDayStartMs(milliseconds);
  const minutes = Math.floor((milliseconds - dayStartMs) / 60000);
  const index = ALPHA_SLOT_WINDOWS_UTC.findIndex((slot) => minutes >= slot.start && minutes <= slot.end);

  return index >= 0 ? buildAlphaSlot(dayStartMs, index) : null;
};

const getNextAlphaWindow = (alphaStartedAtMs = 0) => {
  const now = Date.now();
  const todayStartMs = getUtcDayStartMs(now);
  const windows = [
    ...ALPHA_SLOT_WINDOWS_UTC.map((_slot, index) => buildAlphaSlot(todayStartMs, index)),
    ...ALPHA_SLOT_WINDOWS_UTC.map((_slot, index) => buildAlphaSlot(todayStartMs + 24 * 60 * 60 * 1000, index)),
  ];
  const currentWindow = windows.find((slot) => now >= slot.startMs && now <= slot.endMs);
  const alphaWindow = getAlphaSlotForTime(alphaStartedAtMs);

  if (currentWindow) {
    const alphaAlreadySpawnedThisWindow =
      alphaWindow &&
      alphaWindow.index === currentWindow.index &&
      alphaWindow.dayStartMs === currentWindow.dayStartMs;

    if (!alphaAlreadySpawnedThisWindow) {
      return currentWindow;
    }

    return windows.find((slot) => slot.startMs > currentWindow.endMs) ?? windows[0];
  }

  return windows.find((slot) => slot.startMs > now) ?? windows[0];
};

const formatAlphaWindow = (window) => {
  if (!window) {
    return "Unknown";
  }

  const now = Date.now();
  const status = now >= window.startMs && now <= window.endMs
    ? "current window"
    : `starts ${formatDiscordTimestamp(window.startMs)}`;

  return `${formatDiscordClock(window.startMs)} - ${formatDiscordClock(window.endMs)} (${status})`;
};

const getNextAlphaWindowFromSlots = (slots) => {
  const now = Date.now();
  const usableSlots = (Array.isArray(slots) ? slots : [])
    .filter((slot) => Number.isFinite(slot?.startMs) && Number.isFinite(slot?.endMs) && slot.startMs > 0 && slot.endMs > 0)
    .sort((a, b) => a.startMs - b.startMs);

  if (!usableSlots.length) {
    return null;
  }

  const currentSlot =
    usableSlots.find((slot) => slot.isCurrent) ||
    usableSlots.find((slot) => now >= slot.startMs && now <= slot.endMs);

  if (currentSlot && !/already\s+spawned/i.test(currentSlot.status || "")) {
    return currentSlot;
  }

  const searchAfterMs = currentSlot ? currentSlot.endMs : now;
  return usableSlots.find((slot) => slot.startMs > searchAfterMs) || usableSlots.find((slot) => slot.startMs > now) || currentSlot || null;
};

const getPokemonSpriteSlug = (name) =>
  cleanDiscordText(name)
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\u2640/g, "-f")
    .replace(/\u2642/g, "-m")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const showdownSpriteUrl = (name) => {
  const slug = getPokemonSpriteSlug(name);
  return slug ? `https://play.pokemonshowdown.com/sprites/gen5ani/${slug}.gif` : "";
};

const local2dSpriteCandidates = (name, variant) => {
  const slug = getPokemonSpriteSlug(name);
  if (!slug) {
    return [];
  }

  return [
    path.join(distRootPath(), "sprites", "2d", variant, `${slug}.gif`),
    path.join(__dirname, "..", "public", "sprites", "2d", variant, `${slug}.gif`),
  ];
};

const firstExistingFile = (candidates) => candidates.find((candidate) => existsSync(candidate)) || "";

const rollShalphaDiscordSprite = () => Math.floor(Math.random() * 500) === 0;

const resolveAlphaDiscordSprite = (alpha, options = {}) => {
  const wantsShalpha = options.forceShalpha === true || rollShalphaDiscordSprite();
  const shalphaPath = wantsShalpha
    ? firstExistingFile(local2dSpriteCandidates(alpha.name, "shalpha"))
    : "";
  const generatedShalphaPath = wantsShalpha && !shalphaPath
    ? firstExistingFile(local2dSpriteCandidates(alpha.name, "shiny"))
    : "";
  const alphaPath = shalphaPath
    || generatedShalphaPath
    || firstExistingFile(local2dSpriteCandidates(alpha.name, "alpha"))
    || firstExistingFile(local2dSpriteCandidates(alpha.name, "normal"));
  const isShalpha = Boolean(shalphaPath || generatedShalphaPath);

  if (alphaPath) {
    const fileName = isShalpha ? "shalpha-sprite.gif" : "alpha-sprite.gif";
    return {
      isShalpha,
      thumbnailUrl: `attachment://${fileName}`,
      attachment: {
        filePath: alphaPath,
        fileName,
      },
    };
  }

  return {
    isShalpha: false,
    thumbnailUrl: showdownSpriteUrl(alpha.name),
    attachment: null,
  };
};

const formatMaleRatio = (maleRatio) => {
  const text = cleanDiscordText(maleRatio);
  if (!text) {
    return "Unknown";
  }

  return /^n\/?a$/i.test(text) || text.endsWith("%") ? text : `${text}%`;
};

const buildAlphaDiscordPayload = (alpha, spawnDetails, spriteInfo, alphaContext = {}) => {
  const nextAlphaWindow = alphaContext?.nextAlphaWindow || getNextAlphaWindow(alpha.startedAtMs);
  const titlePrefix = spriteInfo?.isShalpha ? "Shalpha" : "Alpha";
  const routeSummary = [
    `**Region:** ${spawnDetails?.region || alpha.region || "Unknown"}`,
    `**Location:** ${spawnDetails?.location || alpha.location || "Unknown"}`,
    spawnDetails?.locationNotes ? `**Location Note:** ${spawnDetails.locationNotes}` : "",
    `**HMs Required:** ${spawnDetails?.hms?.length ? spawnDetails.hms.join(", ") : "None"}`,
  ].filter(Boolean).join("\n");
  const information = [
    `**Male Ratio:** ${formatMaleRatio(spawnDetails?.maleRatio)}`,
    `**Egg Group:** ${spawnDetails?.eggGroups?.length ? spawnDetails.eggGroups.join(", ") : "Unknown"}`,
    `**Ability:** ${spawnDetails?.ability || "Unknown"}`,
    `**Despawns approximately:** ${formatDiscordTimestamp(alpha.expiresAtMs)} (${formatDiscordClock(alpha.expiresAtMs)})`,
  ].join("\n");
  const trackerLine = [
    `**Shiny Tier:** ${spawnDetails?.tier ?? "Unknown"}`,
    `**Reported:** ${formatDiscordTimestamp(alpha.startedAtMs)} (${formatDiscordClock(alpha.startedAtMs)})`,
    `**Next Alpha:** ${formatAlphaWindow(nextAlphaWindow)}`,
  ].join("\n");

  return {
    username: "Nynx",
    content: "",
    embeds: [
      {
        title: `${titlePrefix} ${alpha.name}`,
        url: alpha.href || "https://alpha.pokemmotools.org",
        color: spriteInfo?.isShalpha ? 0xffd34d : 0xff4f6d,
        thumbnail: spriteInfo?.thumbnailUrl ? { url: spriteInfo.thumbnailUrl } : undefined,
        description: routeSummary,
        fields: [
          {
            name: "Information",
            value: truncateDiscordText(information),
            inline: false,
          },
          {
            name: "Moveset",
            value: spawnDetails?.moveset?.length
              ? truncateDiscordText(spawnDetails.moveset.map((move) => `- ${move}`).join("\n"))
              : "Unknown",
            inline: false,
          },
          {
            name: "Tracker",
            value: truncateDiscordText(trackerLine),
            inline: false,
          },
          ...(spawnDetails?.notes?.length
            ? [
                {
                  name: "Notes",
                  value: truncateDiscordText(spawnDetails.notes.map((note) => `- ${note}`).join("\n")),
                  inline: false,
                },
              ]
            : []),
        ],
        footer: { text: `Source: Alphapedia | Published by ${alpha.caller || "unknown"}` },
        timestamp: new Date().toISOString(),
      },
    ],
  };
};

const getAlphaDiscordKey = (alpha) =>
  [
    "alpha",
    alpha?.startedAtMs || alpha?.time || "unknown-time",
  ].join("|").toLowerCase();

const notifyDiscordWorldEvent = async (feed) => {
  const settings = loadDiscordAlertStore();
  const alpha = feed?.alpha;

  if (!settings.enabled || !settings.alertAlpha || !isDiscordWebhookUrl(settings.webhookUrl) || !alpha?.name) {
    return { ok: false, skipped: true };
  }

  const now = Date.now();
  const isActive =
    Number.isFinite(alpha.startedAtMs) &&
    Number.isFinite(alpha.expiresAtMs) &&
    alpha.startedAtMs > 0 &&
    alpha.expiresAtMs > 0 &&
    now >= alpha.startedAtMs &&
    now <= alpha.expiresAtMs;

  if (settings.onlyActiveAlpha && !isActive) {
    return { ok: false, skipped: true };
  }

  const eventKey = getAlphaDiscordKey(alpha);
  if (settings.lastSent?.alpha === eventKey) {
    return { ok: false, skipped: true };
  }

  const alphaContext = await getAlphaDiscordContext(alpha, null);
  const spriteInfo = resolveAlphaDiscordSprite(alpha);
  await postDiscordWebhook(
    settings.webhookUrl,
    buildAlphaDiscordPayload(alpha, alphaContext.spawnDetails, spriteInfo, alphaContext),
    spriteInfo.attachment,
  );
  saveDiscordAlertStore({
    ...settings,
    lastSent: {
      ...settings.lastSent,
      alpha: eventKey,
    },
  });

  return { ok: true, sent: true };
};

const testDiscordWebhook = async (options = {}) => {
  const settings = loadDiscordAlertStore();

  if (!isDiscordWebhookUrl(settings.webhookUrl)) {
    throw new Error("Save a Discord webhook before testing.");
  }

  const statusPayload = await fetchAlphaTrackerJson("landing-status");
  const alpha = parseLatestAlphaForDiscord(statusPayload);

  if (!alpha?.name) {
    throw new Error("No latest alpha report loaded.");
  }

  const alphaContext = await getAlphaDiscordContext(alpha, statusPayload);
  const spriteInfo = resolveAlphaDiscordSprite(alpha, { forceShalpha: options?.forceShalpha === true });
  await postDiscordWebhook(
    settings.webhookUrl,
    buildAlphaDiscordPayload(alpha, alphaContext.spawnDetails, spriteInfo, alphaContext),
    spriteInfo.attachment,
  );

  return { ok: true, pokemon: alpha.name, shalpha: spriteInfo.isShalpha };
};

const appStaticMimeTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".gif", "image/gif"],
  [".webp", "image/webp"],
  [".svg", "image/svg+xml"],
  [".ico", "image/x-icon"],
  [".txt", "text/plain; charset=utf-8"],
]);

const getStaticCachePolicy = (pathname) => {
  const extension = path.extname(pathname).toLowerCase();
  // Generated ROM manifests and indexes change between desktop builds. Keeping
  // either the data or its rendered image for a day can pair two different map
  // revisions and make every event overlay appear displaced.
  if (extension === ".json" || /^maps\//.test(pathname.replaceAll("\\", "/"))) {
    return "no-cache";
  }
  const isHeavyAsset =
    /^(assets|map-items|maps|previews|sprites)\//.test(pathname) ||
    [".gif", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".ico"].includes(extension);

  return isHeavyAsset ? "public, max-age=86400" : "no-cache";
};

const isStaticAssetPath = (pathname) =>
  /^(assets|data|desktop-wallpaper|map-items|maps|previews|sprites|world-events)\//.test(pathname);

const sendStaticText = (response, statusCode, message) => {
  response.writeHead(statusCode, {
    "cache-control": "no-store, no-cache, must-revalidate",
    "content-type": "text/plain; charset=utf-8",
  });
  response.end(message);
};

const resolveStaticFile = (root, pathname) => {
  const decodedPath = decodeURIComponent(pathname.replace(/^\/+/, "")) || "index.html";
  const candidate = path.resolve(root, decodedPath);
  const relative = path.relative(root, candidate);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return { forbidden: true, path: candidate, pathname: decodedPath };
  }

  return { forbidden: false, path: candidate, pathname: decodedPath };
};

const getStaticAssetDedupeRedirects = (root) => {
  if (staticAssetDedupeRedirects !== undefined) {
    return staticAssetDedupeRedirects;
  }

  try {
    const manifest = JSON.parse(readFileSync(path.join(root, "asset-dedupe-manifest.json"), "utf8"));
    staticAssetDedupeRedirects = manifest?.redirects && typeof manifest.redirects === "object"
      ? manifest.redirects
      : {};
  } catch {
    staticAssetDedupeRedirects = {};
  }

  return staticAssetDedupeRedirects;
};

const resolveOptimizedStaticFile = (root, resolved, acceptsBrotli) => {
  let physicalPath = resolved.path;
  if (!existsSync(physicalPath) || !statSync(physicalPath).isFile()) {
    const canonicalPathname = getStaticAssetDedupeRedirects(root)[resolved.pathname.replaceAll("\\", "/")];
    if (typeof canonicalPathname === "string" && canonicalPathname) {
      const canonical = resolveStaticFile(root, canonicalPathname);
      if (!canonical.forbidden) {
        physicalPath = canonical.path;
      }
    }
  }

  const brotliPath = `${physicalPath}.br`;
  const hasOriginal = existsSync(physicalPath) && statSync(physicalPath).isFile();
  const hasBrotli = existsSync(brotliPath) && statSync(brotliPath).isFile();
  if (hasBrotli && (acceptsBrotli || !hasOriginal)) {
    return { path: brotliPath, contentEncoding: "br" };
  }

  return hasOriginal ? { path: physicalPath, contentEncoding: "" } : null;
};

const resolveOptional3dSpriteFile = (pathname) => {
  const normalizedPathname = pathname.replaceAll("\\", "/");
  if (!/^sprites\/3d\/(?:normal|shiny)\/[^/]+\.(?:gif|png)$/i.test(normalizedPathname)) {
    return null;
  }

  const settings = loadSpritePackSettings();
  if (settings.source !== "pack" || !settings.packRoot) return null;
  const relativeSpritePath = normalizedPathname.replace(/^sprites\//i, "");
  const candidate = path.resolve(settings.packRoot, relativeSpritePath);
  const relative = path.relative(settings.packRoot, candidate);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
  return existsSync(candidate) && statSync(candidate).isFile()
    ? { path: candidate, contentEncoding: "" }
    : null;
};

let online2dSpriteCache;
let online3dSpriteCache;
const handleAppStaticRequest = async (request, response) => {
  if (request.method !== "GET") {
    sendStaticText(response, 405, "Method not allowed");
    return;
  }

  const root = distRootPath();
  const requestUrl = new URL(request.url ?? "/", "http://127.0.0.1");
  const wallpaperMatch = requestUrl.pathname.match(/^\/desktop-wallpaper\/([^/]+)$/);

  if (wallpaperMatch) {
    const fileName = decodeURIComponent(wallpaperMatch[1]);
    const candidate = path.resolve(wallpaperDirPath(), fileName);
    const relative = path.relative(wallpaperDirPath(), candidate);

    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      sendStaticText(response, 403, "Forbidden");
      return;
    }

    if (!existsSync(candidate) || !statSync(candidate).isFile()) {
      sendStaticText(response, 404, "Missing wallpaper file");
      return;
    }

    const fileStats = statSync(candidate);
    response.writeHead(200, {
      "access-control-allow-origin": "*",
      "cache-control": "no-cache",
      "etag": `"wallpaper-${fileStats.size}-${Math.round(fileStats.mtimeMs)}"`,
      "last-modified": fileStats.mtime.toUTCString(),
      "content-type": appStaticMimeTypes.get(path.extname(candidate).toLowerCase()) ?? "application/octet-stream",
    });
    createReadStream(candidate).pipe(response);
    return;
  }

  let resolved = resolveStaticFile(root, requestUrl.pathname);

  if (resolved.forbidden) {
    sendStaticText(response, 403, "Forbidden");
    return;
  }

  const isImportedMapPath = usesLocalMapImport && /^(?:maps|map-items)\//.test(resolved.pathname);
  let optimizedFile = isImportedMapPath ? getLocalMapCache().resolveAsset(resolved.pathname) : resolveOptional3dSpriteFile(resolved.pathname) || resolveOptimizedStaticFile(
    root,
    resolved,
    /(?:^|,)\s*br\s*(?:,|$)/i.test(String(request.headers["accept-encoding"] ?? "")),
  );
  if (!optimizedFile && /^sprites\/2d\/(normal|shiny)\//i.test(resolved.pathname)) {
    online2dSpriteCache ??= require("./spriteCache.cjs").createSpriteCache(path.join(app.getPath("userData"), "sprite-cache", "2d"));
    optimizedFile = await online2dSpriteCache(resolved.pathname);
  }
  if (!optimizedFile && /^sprites\/3d\/(normal|shiny)\//i.test(resolved.pathname) && loadSpritePackSettings().source === "online") {
    online3dSpriteCache ??= require("./spriteCache.cjs").createSpriteCache(path.join(app.getPath("userData"), "sprite-cache", "3d"), fetch, '3d');
    optimizedFile = await online3dSpriteCache(resolved.pathname);
  }
  if (!optimizedFile) {
    if (isStaticAssetPath(resolved.pathname)) {
      sendStaticText(response, 404, "Missing app file");
      return;
    }

    resolved = {
      forbidden: false,
      path: path.join(root, "index.html"),
      pathname: "index.html",
    };
    optimizedFile = resolveOptimizedStaticFile(root, resolved, true);
    if (!optimizedFile) {
      sendStaticText(response, 404, "Missing app entry file");
      return;
    }
  }

  const fileStats = statSync(optimizedFile.path);
  const etag = `"${fileStats.size}-${Math.round(fileStats.mtimeMs)}"`;
  const cacheHeaders = {
    "access-control-allow-origin": "*",
    "cache-control": getStaticCachePolicy(resolved.pathname),
    "etag": etag,
    "last-modified": fileStats.mtime.toUTCString(),
    "content-type": appStaticMimeTypes.get(path.extname(resolved.pathname).toLowerCase()) ?? "application/octet-stream",
    "vary": "accept-encoding",
  };
  if (optimizedFile.contentEncoding) {
    cacheHeaders["content-encoding"] = optimizedFile.contentEncoding;
  }

  if (request.headers["if-none-match"] === etag) {
    response.writeHead(304, cacheHeaders);
    response.end();
    return;
  }

  response.writeHead(200, cacheHeaders);
  createReadStream(optimizedFile.path).pipe(response);
};

const startAppStaticServer = () =>
  new Promise((resolve) => {
    if (appStaticServer && appStaticBaseUrl) {
      resolve(appStaticBaseUrl);
      return;
    }

    let nextPort = APP_STATIC_START_PORT;

    const tryPort = () => {
      const server = http.createServer((request, response) => {
        void handleAppStaticRequest(request, response).catch(() => {
          if (!response.headersSent) sendStaticText(response, 500, "App file unavailable");
          else response.destroy();
        });
      });

      server.once("error", (error) => {
        try {
          server.close();
        } catch {
          // The failed listener may not have reached a closable state yet.
        }

        if (error.code === "EADDRINUSE" && nextPort !== 0) {
          nextPort = nextPort < APP_STATIC_END_PORT ? nextPort + 1 : 0;
          tryPort();
          return;
        }

        console.warn("Desktop app local file server unavailable:", error.message);
        appStaticServer = undefined;
        appStaticBaseUrl = "";
        resolve("");
      });

      server.listen(nextPort, APP_STATIC_HOST, () => {
        const address = server.address();
        const activePort = typeof address === "object" && address ? address.port : nextPort;
        appStaticServer = server;
        appStaticBaseUrl = `http://${APP_STATIC_HOST}:${activePort}`;
        console.log(`Desktop app files are served from ${appStaticBaseUrl}/`);
        resolve(appStaticBaseUrl);
      });
    };

    tryPort();
  });

const stopAppStaticServer = () => {
  if (!appStaticServer) {
    return;
  }

  appStaticServer.close();
  appStaticServer = undefined;
  appStaticBaseUrl = "";
  staticAssetDedupeRedirects = undefined;
};

const getAppPageUrl = (filename) =>
  appStaticBaseUrl ? `${appStaticBaseUrl}/${filename}` : "";

const getAppPageUrlWithQuery = (filename, query = {}) => {
  const baseUrl = getAppPageUrl(filename);
  if (!baseUrl) {
    return "";
  }

  const url = new URL(baseUrl);
  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, String(value));
  }
  return url.toString();
};

const handleLiveBridgeRequest = async (request, response) => {
  const requestUrl = new URL(request.url ?? "/", `http://127.0.0.1:${LIVE_BRIDGE_PORT}`);

  if (request.method === "OPTIONS") {
    response.writeHead(204, liveBridgeHeaders);
    response.end();
    return;
  }

  if (request.method !== "GET") {
    sendLiveBridgeJson(response, 405, { error: "Method not allowed" });
    return;
  }

  const match = requestUrl.pathname.match(/^\/api\/alpha-tools\/([^/]+)$/);
  const kind = match ? decodeURIComponent(match[1]) : "";
  if (!alphaTrackerEndpoints.has(kind)) {
    sendLiveBridgeJson(response, 404, { error: "Unknown live tracker endpoint" });
    return;
  }

  try {
    const data = await fetchAlphaTrackerJson(kind);
    sendLiveBridgeJson(response, 200, data);
  } catch (error) {
    const cached = readCachedAlphaTrackerJson(kind);
    if (cached) {
      sendLiveBridgeJson(response, 200, require("./trackerCacheResponse.cjs").trackerCacheResponse(kind, cached, alphaTrackerCache.get(kind)?.receivedAt));
      return;
    }

    sendLiveBridgeJson(response, 502, {
      error: "Live tracker unavailable",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
};

const startLiveBridgeServer = () => {
  if (liveBridgeServer) {
    return;
  }

  liveBridgeServer = http.createServer((request, response) => {
    handleLiveBridgeRequest(request, response).catch((error) => {
      sendLiveBridgeJson(response, 500, {
        error: "Live bridge failed",
        detail: error instanceof Error ? error.message : String(error),
      });
    });
  });

  liveBridgeServer.on("error", (error) => {
    console.warn("Live bridge unavailable:", error.message);
    liveBridgeServer = undefined;
  });

  liveBridgeServer.listen(LIVE_BRIDGE_PORT, "127.0.0.1", () => {
    console.log(`Alpha live bridge is running at http://127.0.0.1:${LIVE_BRIDGE_PORT}/`);
  });
};

const stopLiveBridgeServer = () => {
  if (!liveBridgeServer) {
    return;
  }

  liveBridgeServer.close();
  liveBridgeServer = undefined;
};

function createMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
    return mainWindow;
  }

  const splash = require('./startupSplash.cjs').createStartupSplash({ BrowserWindow, icon: getWindowIconPath(app) });
  mainWindow = new BrowserWindow({
    icon: getWindowIconPath(app),
    width: 1280,
    height: 900,
    minWidth: 720,
    minHeight: 520,
    show: false,
    title: APP_NAME,
    backgroundColor: "#030713",
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  attachMacWindowControls(mainWindow);
  attachWindowDiagnostics(mainWindow, "main window");
  require("./externalLinks.cjs").attachExternalLinks(mainWindow.webContents, url => shell.openExternal(url));

  mainWindow.once("ready-to-show", () => {
    splash.close();
    logStartup("main window ready-to-show");
    if (!mainWindow || mainWindow.isDestroyed()) {
      return;
    }

    mainWindow.show();
  });
  mainWindow.once('closed', () => splash.close());
  mainWindow.webContents.once('did-fail-load', () => splash.close());

  mainWindow.on("close", () => {
    logStartup(`main window close isQuitting=${isQuitting}`);
    const overlayIsOpen = overlayWindow && !overlayWindow.isDestroyed();
    if (!isQuitting && !overlayIsOpen) {
      isQuitting = true;
      app.quit();
    }
  });

  mainWindow.on("closed", () => {
    logStartup("main window closed");
    mainWindow = undefined;
  });

  const appEntry = mainEntryFile();
  const appUrl = getAppPageUrl(appEntry);
  const preparedMapHash = isGraphitePreview ? '/home' : preparedMapCacheRoot && localMapImportConfig.startPage === 'black2'
    ? '/map?region=Unova&preview=black2' : '';
  logStartup(`main window load ${appUrl || mainHtmlPath(appEntry)}`);
  if (appUrl) {
    mainWindow.loadURL(preparedMapHash ? `${appUrl.split('#')[0]}#${preparedMapHash}` : appUrl);
  } else {
    mainWindow.loadFile(mainHtmlPath(appEntry), preparedMapHash ? { hash: preparedMapHash } : undefined);
  }
  return mainWindow;
}

function createOverlayWindow() {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    if (state.overlay.visible) {
      overlayWindow.showInactive();
    }
    return overlayWindow;
  }

  overlayWindow = new BrowserWindow({
    icon: getWindowIconPath(app),
    ...getWindowBounds(),
    minWidth: eyeTest ? eyeSizes[eyeShape][0] : 240,
    minHeight: eyeTest ? eyeSizes[eyeShape][1] : 160,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: true,
    movable: true,
    skipTaskbar: false,
    show: false,
    title: "NYNX VISION",
    backgroundColor: "#00000000",
    webPreferences: {
      additionalArguments: visionArguments(),
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  if (eyeTest) {
    applyEyeShape(overlayWindow);
    // The pointed sides leave the corners available to the game underneath.
    let regionKey = "";
    const fitEye = () => {
      if (process.platform !== "win32" || !overlayWindow || overlayWindow.isDestroyed()) return;
      const [w,h] = overlayWindow.getSize();
      const key = eyeShape === "eye" ? w+"x"+h : "rect";
      // Windows may synchronously notify resize from setShape itself.
      if (key === regionKey) return;
      const previous = regionKey;
      regionKey = key;
      if (key === "rect") {
        if (previous) overlayWindow.setShape([]);
        return;
      }
      const rows = [];
      for(let y=0;y<h;y+=2) {
        const d=Math.max(0,Math.abs((y+1)/h*2-1)-.035);
        const x=Math.max(0,Math.floor(w*(1-Math.sqrt(1-d))*.5)-3);
        rows.push({x,y,width:w-2*x,height:2});
      }
      overlayWindow.setShape(rows);
    };
    overlayWindow.on("vision-shape",fitEye);
    fitEye();
    overlayWindow.on('resize',fitEye);
  }
  overlayWindow.setMenuBarVisibility(false);
  attachWindowDiagnostics(overlayWindow, "overlay window");
  require("./externalLinks.cjs").attachExternalLinks(overlayWindow.webContents, url => shell.openExternal(url));
  overlayWindow.setAlwaysOnTop(true, "screen-saver", 1);
  showOnAllWorkspaces(overlayWindow);

  overlayWindow.once("ready-to-show", () => {
    applyWindowInteraction();
    if (state.overlay.visible) {
      overlayWindow.showInactive();
      applyWindowInteraction();
    }
  });

  overlayWindow.on("show", applyWindowInteraction);
  overlayWindow.on("focus", applyWindowInteraction);
  overlayWindow.on("blur", applyWindowInteraction);
  overlayWindow.on("move", rememberWindowBounds);
  overlayWindow.on("resize", rememberWindowBounds);
  overlayWindow.on("closed", () => {
    flushWindowBounds();
    encounterWindow?.close();
    overlayWindow = undefined;
    stopKeepOnTopGuard();
  });

  startKeepOnTopGuard();
  const overlayEntry = overlayEntryFile();
  const overlayUrl = getAppPageUrl(overlayEntry);
  if (overlayUrl) {
    overlayWindow.loadURL(overlayUrl);
  } else {
    overlayWindow.loadFile(overlayHtmlPath(overlayEntry));
  }
  return overlayWindow;
}

function createOverlaySettingsWindow() {
  if (overlaySettingsWindow && !overlaySettingsWindow.isDestroyed()) {
    overlaySettingsWindow.show();
    applyWindowInteraction();
    applyOverlaySettingsInteraction({ focus: true });
    broadcastState();
    return overlaySettingsWindow;
  }

  overlaySettingsWindow = new BrowserWindow({
    icon: getWindowIconPath(app, "vision"),
    width: 1180,
    height: 820,
    minWidth: 860,
    minHeight: 620,
    show: false,
    alwaysOnTop: false,
    title: "NYNX VISION Manager",
    backgroundColor: "#06101b",
    webPreferences: {
      additionalArguments: visionArguments(),
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: eyeTest,
    },
  });

  overlaySettingsWindow.setMenuBarVisibility(false);
  attachMacWindowControls(overlaySettingsWindow);
  attachWindowDiagnostics(overlaySettingsWindow, "overlay settings window");
  require("./externalLinks.cjs").attachExternalLinks(overlaySettingsWindow.webContents, url => shell.openExternal(url));
  overlaySettingsWindow.setAlwaysOnTop(false);
  showOnAllWorkspaces(overlaySettingsWindow);

  overlaySettingsWindow.once("ready-to-show", () => {
    if (!overlaySettingsWindow || overlaySettingsWindow.isDestroyed()) {
      return;
    }

    overlaySettingsWindow.show();
    applyWindowInteraction();
    applyOverlaySettingsInteraction({ focus: true });
    broadcastState();
  });

  overlaySettingsWindow.on("show", () => {
    applyWindowInteraction();
    applyOverlaySettingsInteraction();
  });
  overlaySettingsWindow.on("focus", () => applyOverlaySettingsInteraction());

  overlaySettingsWindow.on("closed", () => {
    activeGamepadCaptureKey = "";
    syncGamepadPoller();
    overlayInteractionWindowId = 0;
    overlayInteractionLeaseUntil = 0;
    overlaySettingsWindow = undefined;
    applyWindowInteraction();
  });

  const overlayEntry = overlayEntryFile();
  const settingsUrl = getAppPageUrlWithQuery(overlayEntry, { manager: "1" });
  if (settingsUrl) {
    overlaySettingsWindow.loadURL(settingsUrl);
  } else {
    overlaySettingsWindow.loadFile(overlayHtmlPath(overlayEntry), {
      query: { manager: "1" },
    });
  }
  return overlaySettingsWindow;
}

const installIpc = () => {
  if (!eyeTest) {
    const particleLaunchId = `${process.pid}:${Date.now()}`;
    ipcMain.on("desktop:particle-launch-id", event => { event.returnValue = particleLaunchId; });
    ipcMain.handle("desktop:open-supply-overlay", () => showOverlayWindow());
    ipcMain.handle('desktop:local-map-status', (_event, game) => usesLocalMapImport ? getLocalMapCache().status(game) : null);
    ipcMain.handle('desktop:import-local-map', (_event, game) => {
      if (!usesLocalMapImport) throw new Error('Local map import is available in the asset import test build.');
      return getLocalMapCache().importRom(game);
    });
  }
  ipcMain.handle("supply-overlay:open-settings", () => {
    createOverlaySettingsWindow();
    return true;
  });
  if (!eyeTest) {
    ipcMain.handle("supply-overlay:open-active-hunts", async (event) => {
      const sender = BrowserWindow.fromWebContents(event.sender);
      if (isOverlayOnlyDistribution || (sender !== overlayWindow && sender !== overlaySettingsWindow)) return false;
      const target = createMainWindow();
      if (target.webContents.isLoadingMainFrame()) {
        try { await new Promise((resolve, reject) => {
          const loaded = () => { target.webContents.removeListener("destroyed", closed); resolve(); };
          const closed = () => reject(new Error("The main window closed."));
          target.webContents.once("did-stop-loading", loaded);
          target.webContents.once("destroyed", closed);
        }); } catch { return false; }
      }
      if (target.isDestroyed()) return false;
      target.webContents.send("desktop:show-active-hunts");
      return true;
    });
  }
  ipcMain.handle("supply-overlay:test-shortcut", (event, shortcut) => {
    if (BrowserWindow.fromWebContents(event.sender) !== overlaySettingsWindow) return "unavailable";
    if (!["toggleOverlay", "resetSession", "captureScreenshot"].includes(shortcut)) return "unavailable";
    const accelerator = state.overlay.shortcuts[shortcut];
    if (!accelerator || registeredAccelerators.get(`global:${shortcut}`) !== accelerator) return "unavailable";
    overlayShortcutTest?.finish("cancelled");
    return new Promise(resolve => {
      const sender = event.sender;
      const close = () => finish("cancelled");
      const finish = status => {
        clearTimeout(timeout);
        sender.removeListener("destroyed", close);
        overlayShortcutTest = null;
        resolve(status);
      };
      const timeout = setTimeout(() => finish("timeout"), 8000);
      overlayShortcutTest = { key: `global:${shortcut}`, finish };
      sender.once("destroyed", close);
    });
  });
  ipcMain.on("supply-overlay:prepare-menu-interaction", (event) => {
    const targetWindow = BrowserWindow.fromWebContents(event.sender);
    beginOverlayInteraction(targetWindow);
  });
  ipcMain.on("supply-overlay:finish-menu-interaction", (event) => {
    finishOverlayInteraction(BrowserWindow.fromWebContents(event.sender));
  });
  ipcMain.handle("supply-overlay:get-window-priority-state", (event) => {
    const targetWindow = BrowserWindow.fromWebContents(event.sender);
    const settingsVisible = Boolean(
      overlaySettingsWindow
      && !overlaySettingsWindow.isDestroyed()
      && overlaySettingsWindow.isVisible(),
    );
    return {
      target: targetWindow === overlaySettingsWindow ? "settings" : targetWindow === overlayWindow ? "overlay" : "other",
      interactionActive: isOverlayInteractionActive(targetWindow),
      settingsVisible,
      overlayAlwaysOnTop: Boolean(overlayWindow && !overlayWindow.isDestroyed() && overlayWindow.isAlwaysOnTop()),
      settingsAlwaysOnTop: Boolean(
        overlaySettingsWindow
        && !overlaySettingsWindow.isDestroyed()
        && overlaySettingsWindow.isAlwaysOnTop(),
      ),
    };
  });

  ipcMain.handle("desktop:get-environment", () => ({
    isElectron: true,
    isPackaged: app.isPackaged,
    platform: process.platform,
  }));
  if (!eyeTest) {
    ipcMain.handle("desktop:get-update-state", () => updateManager?.getState());
    ipcMain.handle("desktop:check-for-updates", () => updateManager?.check());
    ipcMain.handle("desktop:open-update-download", () => updateManager?.openDownload());
    ipcMain.handle("desktop:install-update", () => updateManager?.install() ?? false);
  }
  ipcMain.handle("desktop:get-3d-sprite-pack-status", () => get3dSpritePackStatus());
  ipcMain.handle("desktop:request-3d-sprite-mode", (event) =>
    request3dSpriteMode(BrowserWindow.fromWebContents(event.sender)));
  ipcMain.handle("desktop:get-hardware-acceleration", () => ({
    mode: shouldDisableHardwareAcceleration ? "software" : "hardware",
    configuredMode: loadHardwareAccelerationMode(),
  }));
  ipcMain.handle("desktop:set-hardware-acceleration", (_event, mode) => {
    const configuredMode = saveHardwareAccelerationMode(mode);
    return {
      configuredMode,
      restartRequired: configuredMode !== (shouldDisableHardwareAcceleration ? "software" : "hardware"),
    };
  });
  ipcMain.handle("desktop:restart-app", () => {
    setTimeout(() => {
      app.relaunch();
      app.exit(0);
    }, 120);
    return true;
  });

  if (!eyeTest) {
    ipcMain.handle("desktop:fetch-alpha-tracker", async (_event, kind) => {
      const normalizedKind = String(kind);
      try {
        return await fetchAlphaTrackerJson(normalizedKind);
      } catch (error) {
        const cached = readCachedAlphaTrackerJson(normalizedKind);
        if (cached) {
          return require("./trackerCacheResponse.cjs").trackerCacheResponse(normalizedKind, cached, alphaTrackerCache.get(normalizedKind)?.receivedAt);
        }

        throw error;
      }
    });

    

    

    
  
    ipcMain.handle("desktop:load-shiny-tracker-data", () => loadShinyTrackerStore());
  
    ipcMain.handle("desktop:save-shiny-tracker-data", (_event, payload) => saveShinyTrackerStore(payload));
    ipcMain.handle('desktop:open-shiny-image-folder',async()=>{
      try{
        const result=await queueShinyImages(loadShinyTrackerStore()?.entries);
        const error=await shell.openPath(result.folder);
        return {...result,ok:!error,error:error||undefined};
      }catch(error){return {ok:false,error:error instanceof Error?error.message:'Could not open shiny images.'};}
    });
  
    ipcMain.handle("desktop:load-discord-alert-settings", () => getDiscordAlertSettingsForRenderer());
  
    ipcMain.handle("desktop:save-discord-alert-settings", (_event, payload) =>
      saveDiscordAlertSettings(payload),
    );
  
    ipcMain.handle("desktop:test-discord-webhook", (_event, options) => testDiscordWebhook(options));
  
    ipcMain.handle("desktop:notify-discord-world-event", (_event, feed) => notifyDiscordWorldEvent(feed));
  }
  ipcMain.handle("vision:wallpaper-url", (_, name) => {
    if (typeof name !== "string" || !/^(?:vision-[a-f0-9]{64}|current)\.(png|jpe?g|gif|webp)$/i.test(name)) return "";
    const file = path.join(wallpaperDirPath(), name);
    return existsSync(file) ? require("node:url").pathToFileURL(file).href : "";
  });
  ipcMain.handle("vision:encounters", async (event) => {
    if (!eyeTest || event.sender !== overlayWindow?.webContents) return false;
    if (encounterWindow && !encounterWindow.isDestroyed()) {
      encounterWindow.show(); encounterWindow.focus(); return true;
    }
    const win = new BrowserWindow({width:900,height:680,minWidth:510,minHeight:400,
      autoHideMenuBar:true,show:false,title:"NYNX Vision · Encounters",backgroundColor:"#0b0e16",
      icon:getWindowIconPath(app,"vision"),webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false}
    });
    encounterWindow=win;
    win.once("closed",()=>{encounterWindow=undefined;});
    const page=overlayEntryFile();
    const url=getAppPageUrlWithQuery(page,{encounters:"1"});
    try {
      if (url) await win.loadURL(url);
      else await win.loadFile(overlayHtmlPath(page),{query:{encounters:"1"}});
      win.show();
      return true;
    } catch { if (!win.isDestroyed()) win.destroy(); return false; }
  });
  ipcMain.handle("desktop:save-wallpaper-image", (_event, payload) => saveWallpaperImage(payload));

  if (!eyeTest) {
    ipcMain.handle("desktop:backup-user-data", (_event, payload) => backupUserData(payload));
    ipcMain.handle('desktop:downloaded-cache',(_event,clear)=>require('./downloadedCache.cjs').downloadedCache(app,clear === true));

    ipcMain.handle("desktop:restore-user-data", async (event,payload) => {
      const result = await restoreUserData(payload);
      if (result.restoreToken) {
        const rollback = () => {
          if (pendingRestore?.token === result.restoreToken) {
            try { finishBackupRestore(result.restoreToken,false); }
            catch (error) { logStartup('Restore rollback failed; recovery backup retained',error); }
          }
        };
        const events = ['destroyed','render-process-gone','did-start-navigation'];
        for (const name of events) event.sender.once(name,rollback);
        if (pendingRestore?.token === result.restoreToken) pendingRestore.cleanup = () => {
          for (const name of events) event.sender.removeListener(name,rollback);
        };
      }
      return result;
    });
    ipcMain.handle('desktop:finish-backup-restore',(_event,token,success)=>finishBackupRestore(token,success === true));

    ipcMain.handle("desktop:open-user-backup-folder", async () => openUserBackupFolder());
  }
  ipcMain.handle("desktop:scan-shiny-image", async (_event, imageDataUrl) => scanImageWithWindowsOcr(imageDataUrl));

  ipcMain.handle("desktop:get-ocr-displays", () => getOcrDisplays());

  ipcMain.handle("desktop:capture-ocr-region", async (event, options) => captureOcrRegion(options, event.sender));

  ipcMain.handle("desktop:capture-last-ocr-region", async () => captureLastOcrRegion());

  ipcMain.handle("supply-overlay:get-state", () => cloneState());

  ipcMain.handle("supply-overlay:capture-screenshot", captureOverlayScreenshotToClipboard);

  ipcMain.handle("desktop:copy-text", (_event, value) => {
    const text = typeof value === "string" ? value.slice(0, 4000) : "";
    if (!text) return { ok: false, error: "Nothing to copy." };
    clipboard.writeText(text);
    return { ok: true };
  });

  ipcMain.handle("supply-overlay:save-state", (_event, nextState, baseState) => {
    const previousShortcutSignature = getShortcutStateSignature(state);
    const candidate = normalizeState(baseState ? mergeStateChanges(state, baseState, nextState) : nextState);
    if (eyeTest) candidate.overlay.bounds = state.overlay.bounds;
    saveState(app,candidate);
    const next = updateState(candidate, { persist: false, register: false, interaction: false });
    if (previousShortcutSignature !== getShortcutStateSignature(state)) registerShortcuts();
    return next;
  });

  ipcMain.handle("supply-overlay:adjust-supply", (_event, id, delta) =>
    adjustSupply(id, Number(delta) || 0),
  );

  ipcMain.handle("supply-overlay:reset-supply", (_event, id) => resetSupply(id));

  ipcMain.handle("supply-overlay:reset-session", () => resetSession());
  ipcMain.handle("supply-overlay:undo-session-reset", () => undoSessionReset());

  if (eyeTest) require("./visionArrival.cjs")(ipcMain, () => overlayWindow);
  ipcMain.handle("supply-overlay:resize-eye", (event, step) => {
    if (!eyeTest || !overlayWindow || overlayWindow.isDestroyed() || event.sender !== overlayWindow.webContents) return;
    if(step==="current")return eyeShape;
    const change = typeof step==="string" && Object.hasOwn(eyeSizes,step);
    const drag = typeof step==="object" && step && Number.isFinite(step.width) && Number.isFinite(step.height);
    if(!change && !drag && ![-1,0,1].includes(step))return;
    const old = overlayWindow.getBounds();
    const area = screen.getDisplayMatching(old).workArea;
    if(change){
      eyeShape=step;
      writeFileSync(path.join(app.getPath("userData"),"iris-shape"),step);
      applyEyeShape(overlayWindow);
    }
    const {width,height}=eyeDimensions(area,
      drag ? step.width : change || !step ? 0 : old.width + step*60,
      drag ? step.height : change || !step ? 0 : old.height + step*30);
    if(drag){
      if (old.width !== width || old.height !== height) overlayWindow.setBounds({...old,width,height});
      return;
    }
    const x = Math.max(area.x,Math.min(area.x+area.width-width,Math.round(old.x+(old.width-width)/2)));
    const y = Math.max(area.y,Math.min(area.y+area.height-height,Math.round(old.y+(old.height-height)/2)));
    overlayWindow.setBounds({x,y,width,height});
    if(change)overlayWindow.emit("vision-shape");
    rememberWindowBounds();
    return eyeShape;
  });
  ipcMain.handle("supply-overlay:set-locked", (_event, locked) =>
    updateState(
      (current) => ({
        ...current,
        overlay: {
          ...current.overlay,
          locked: Boolean(locked),
        },
      }),
      { register: false },
    ),
  );

  ipcMain.handle("supply-overlay:set-gamepad-capture", (_event, key) => {
    activeGamepadCaptureKey = typeof key === "string" ? key : "";
    if (!activeGamepadCaptureKey) syncGamepadPoller();
    if (activeGamepadCaptureKey) {
      startGamepadPoller();
    }
    return true;
  });

  ipcMain.handle("supply-overlay:hide", () => {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.hide();
    }

    return updateState(
      (current) => ({
        ...current,
        overlay: {
          ...current.overlay,
          visible: false,
        },
      }),
      { register: false },
    );
  });

  ipcMain.on("supply-overlay:quit", () => {
    const mainIsOpen = mainWindow && !mainWindow.isDestroyed();
    if (mainIsOpen) {
      if (overlaySettingsWindow && !overlaySettingsWindow.isDestroyed()) {
        overlaySettingsWindow.close();
      }
      if (overlayWindow && !overlayWindow.isDestroyed()) {
        overlayWindow.close();
      }
      updateState(
        (current) => ({
          ...current,
          overlay: {
            ...current.overlay,
            visible: false,
          },
        }),
        { register: false },
      );
      return;
    }

    isQuitting = true;
    app.quit();
  });
};

app.setName(isOverlayOnlyDistribution ? "NYNX VISION" : APP_NAME);
configureMacRuntimePaths(app);

// Opt-in desktop smoke-test hook. Production launches never set this value,
// so the remote debugging endpoint remains closed for normal users.
const testDebugPort = process.env.POKEMMO_DEX_TEST_DEBUG_PORT;
if (/^\d{2,5}$/.test(testDebugPort ?? "")) {
  app.commandLine.appendSwitch("remote-debugging-port", testDebugPort);
}

if (
  process.platform !== "darwin" &&
  app.isPackaged &&
  !process.argv.some((argument) => argument.startsWith("--user-data-dir"))
) {
  const profileName = eyeTest ? "NYNX Vision Iris Eye Trial" : isFieldLayoutPreview ? "Nynx Field Layout Trial" : isGraphitePreview ? "Nynx Graphite Trial" : preparedMapCacheRoot ? "Nynx Black 2 Personal Preview" : isLocalPreview ? "Nynx Local Preview" : isOverlayOnlyDistribution ? OVERLAY_ONLY_PROFILE_NAME : RELEASE_PROFILE_NAME;
  const profilePath = path.join(app.getPath("appData"), profileName);
  if (!isLocalPreview && isVersionedReleaseDistribution && !existsSync(profilePath)) {
    const legacyProfilePath = path.join(app.getPath("appData"), LEGACY_OPTIMIZATION_PROFILE_NAME);
    if (existsSync(legacyProfilePath)) {
      try {
        cpSync(legacyProfilePath, profilePath, { recursive: true, errorOnExist: false });
      } catch (error) {
        logStartup("legacy settings migration failed", error);
      }
    }
  }
  app.setPath(
    "userData",
    profilePath,
  );
} else if (
  process.platform !== "darwin" &&
  !app.isPackaged &&
  !process.argv.some((argument) => argument.startsWith("--user-data-dir"))
) {
  app.setPath("userData", devUserDataPath());
}

const shouldDisableHardwareAcceleration =
  process.env.POKEMMO_DEX_DISABLE_GPU === "1" ||
  process.argv.includes("--disable-hardware-acceleration") ||
  loadHardwareAccelerationMode() === "software";

if (shouldDisableHardwareAcceleration) {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch("disable-gpu");
  app.commandLine.appendSwitch("disable-gpu-compositing");
  app.commandLine.appendSwitch("disable-gpu-rasterization");
  app.commandLine.appendSwitch("disable-gpu-sandbox");
  app.commandLine.appendSwitch("disable-accelerated-2d-canvas");
  app.commandLine.appendSwitch("disable-accelerated-video-decode");
  app.commandLine.appendSwitch("disable-features", "UseSkiaRenderer,Vulkan,CanvasOopRasterization");
} else {
  app.commandLine.appendSwitch("enable-gpu-rasterization");
}

if (process.platform === "win32") {
  app.setAppUserModelId(
    isOverlayOnlyDistribution
      ? "com.pokemmo.dexoverlay"
      : "com.pokemmo.dexcompanion",
  );
}

app.on("child-process-gone", (_event, details) => {
  logStartup(`child process gone type=${details.type} reason=${details.reason} exitCode=${details.exitCode}`);
});

const allowMultipleInstances = process.argv.includes("--allow-multiple-instances");
const singleInstanceLock = allowMultipleInstances || app.requestSingleInstanceLock();
const commandLineRequestsOverlay = (commandLine) =>
  isOverlayOnlyDistribution || commandLine.includes("--overlay");

const openLaunchTarget = (commandLine) => {
  if (commandLineRequestsOverlay(commandLine)) {
    showOverlayWindow();
    return;
  }

  createMainWindow();
};

if (!singleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, commandLine) => {
    if (!app.isReady() || !state) {
      pendingSecondInstanceArgs = commandLine;
      return;
    }

    openLaunchTarget(commandLine);
  });
}

if (singleInstanceLock) app.whenReady().then(async () => {
  installMacWindowBehavior({ app, Menu: require('electron').Menu, BrowserWindow, ipcMain,
    getMainWindow: () => mainWindow, getSettingsWindow: () => overlaySettingsWindow, openMainWindow: createMainWindow });
  pruneOldLogs();
  logStartup(`ready app=${APP_NAME} version=${app.getVersion()} packaged=${app.isPackaged} overlayOnly=${isOverlayOnlyDistribution} log=${currentLogFile()} argv=${process.argv.join(" ")}`);
  state = loadState(app, { applyStandalonePalette: isOverlayOnlyDistribution });
  if (eyeTest && !existsSync(path.join(app.getPath("userData"),"iris-started"))) {
    Object.assign(state.overlay,{managerPanel:"appearance",visualStyle:"iris-dark",interfaceEffects:true,buttonColors:{},matchMainApp:false,bounds:{width:720,height:360},visible:true});
    persistState();
    writeFileSync(path.join(app.getPath("userData"),"iris-started"),"1");
  }
  if (eyeTest) {
    const shapePath=path.join(app.getPath("userData"),"iris-shape");
    if(existsSync(shapePath)){
      const saved=readFileSync(shapePath,"utf8");
      if(Object.hasOwn(eyeSizes,saved))eyeShape=saved;
    }
    const marker=path.join(app.getPath("userData"),"iris-resizable-v1");
    if (!existsSync(marker)) {
      if (state.overlay.bounds.width === 900) {
        state.overlay.bounds = {...state.overlay.bounds,width:720,height:360};
        persistState();
      }
      writeFileSync(marker,"1");
    }
  }
  if (!isOverlayOnlyDistribution) state.overlay = require('./particleStartup.cjs').quietVisionParticles(state.overlay);
  else state.overlay.matchMainApp = false;
  logStartup("state loaded");
  if (!eyeTest) updateManager = require("./updateManager.cjs").createUpdateManager({
    app,
    BrowserWindow,
    Notification,
    shell,
    log: logStartup,
    isVersionedReleaseDistribution,
    isOverlayOnlyDistribution,
  });
  installIpc();
  logStartup("ipc installed");
  
  await startAppStaticServer();
  logStartup(`static server ${appStaticBaseUrl || "missing"}`);
  if (!eyeTest) {
    startLiveBridgeServer();
    logStartup("live bridge start requested");
  }

  if (commandLineRequestsOverlay(process.argv)) {
    logStartup("opening overlay window");
    if (isOverlayOnlyDistribution) {
      await require('./startupSplash.cjs').showVisionStartupSplash({ BrowserWindow, icon: getWindowIconPath(app, 'vision'), openHud: showOverlayWindow });
    } else {
      showOverlayWindow();
    }
  } else {
    logStartup("opening main window");
    createMainWindow();
  }

  if (pendingSecondInstanceArgs) {
    const commandLine = pendingSecondInstanceArgs;
    pendingSecondInstanceArgs = undefined;
    openLaunchTarget(commandLine);
  }

  updateManager?.start();

  registerShortcuts();
  if (state.overlay.gamepadEnabled || (!eyeTest && hasGamepadBindings(state))) {
    gamepadPollerStartTimer = setTimeout(() => {
      gamepadPollerStartTimer = undefined;
      syncGamepadPoller();
    }, 500);
  }

  app.on("activate", () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      createMainWindow();
      return;
    }

    mainWindow.show();
    mainWindow.focus();
  });
});

app.on("before-quit", () => {
  isQuitting = true;
  flushWindowBounds();
  captureOcrRegion.cancelActive();
  updateManager?.stop();
  unregisterOverlayShortcuts();
  stopKeepOnTopGuard();
  stopGamepadPoller();
  stopAppStaticServer();
  stopLiveBridgeServer();
  
});

app.on("will-quit", () => {
  updateManager?.stop();
  unregisterOverlayShortcuts();
  stopKeepOnTopGuard();
  stopGamepadPoller();
  stopAppStaticServer();
  stopLiveBridgeServer();
  
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
