import type { SupplyOverlayApi } from "./types";

interface DesktopEnvironment {
  isElectron: boolean;
  isPackaged: boolean;
  platform: string;
}

type DesktopUpdateStatus = "idle" | "checking" | "available" | "downloading" | "downloaded" | "current" | "error";

interface DesktopUpdateState {
  status: DesktopUpdateStatus;
  currentVersion: string;
  latestVersion: string;
  progress: number;
  supportsAutoInstall: boolean;
  distribution: "development" | "installed" | "desktop-zip" | "overlay";
  releaseUrl: string;
  downloadUrl: string;
  message: string;
}

interface OcrDisplayTarget {
  id: string;
  label: string;
  bounds: { x: number; y: number; width: number; height: number };
  scaleFactor: number;
}

interface PokeMMODesktopApi {
  localMapStatus?: (game: string) => Promise<{ ready: boolean; progress?: { percent: number; stage: string }; presentations?: ("overhead" | "3d")[]; experimental?: boolean; source?: {title: string; gameCode: string; fileName: string; fileSize: number; verifiedAt: string; revision?: number} } | null>;
  importLocalMap?: (game: string) => Promise<{ ready?: boolean; canceled?: boolean; error?: string; presentations?: ("overhead" | "3d")[]; experimental?: boolean; source?: {title: string; gameCode: string; fileName: string; fileSize: number; verifiedAt: string; revision?: number} }>;
  isElectron: boolean;
  getEnvironment: () => Promise<DesktopEnvironment>;
  isStandaloneVision?: boolean;
  getUpdateState?: () => Promise<DesktopUpdateState | undefined>;
  checkForUpdates?: () => Promise<DesktopUpdateState | undefined>;
  openUpdateDownload?: () => Promise<DesktopUpdateState | undefined>;
  installUpdate?: () => Promise<boolean>;
  onUpdateState?: (callback: (state: DesktopUpdateState) => void) => () => void;
  get3dSpritePackStatus?: () => Promise<{
    enabled: boolean;
    source: "pack" | "online" | "ask";
    packName: string;
  }>;
  request3dSpriteMode?: () => Promise<{
    enabled: boolean;
    source: "pack" | "online" | "ask";
    packName: string;
  }>;
  getHardwareAcceleration?: () => Promise<{
    mode: "hardware" | "software";
    configuredMode: "hardware" | "software";
  }>;
  setHardwareAcceleration?: (mode: "hardware" | "software") => Promise<{
    configuredMode: "hardware" | "software";
    restartRequired: boolean;
  }>;
  restartApp?: () => Promise<boolean>;
  openSupplyOverlay: () => Promise<unknown>;
  fetchAlphaTracker: (
    kind: "landing-status" | "pheno-spawn-data" | "alpha-spawn-data",
  ) => Promise<unknown>;
  
  
  
  
  loadDiscordAlertSettings?: () => Promise<{
    enabled: boolean;
    alertAlpha: boolean;
    onlyActiveAlpha: boolean;
    hasWebhook: boolean;
    updatedAt?: string;
  }>;
  saveDiscordAlertSettings?: (payload: {
    enabled: boolean;
    alertAlpha: boolean;
    onlyActiveAlpha: boolean;
    webhookUrl?: string;
  }) => Promise<{
    enabled: boolean;
    alertAlpha: boolean;
    onlyActiveAlpha: boolean;
    hasWebhook: boolean;
    updatedAt?: string;
  }>;
  testDiscordWebhook?: (options?: { forceShalpha?: boolean }) => Promise<{
    ok: boolean;
    pokemon?: string;
    shalpha?: boolean;
  }>;
  notifyDiscordWorldEvent?: (feed: unknown) => Promise<unknown>;
  visionWallpaperURL?: (name:string)=>Promise<string>;
  openEncounters?: ()=>Promise<boolean>;
  saveWallpaperImage?: (payload: { visionOverlay?: boolean; dataUrl: string; name?: string; type?: string }) => Promise<{
    url: string;
    mimeType: string;
    size: number;
  }>;
  backupUserData?: (payload: { localStorage: Record<string, string> }) => Promise<{
    ok: boolean;
    path: string;
    folder: string;
  }>;
  finishBackupRestore?: (token:string,success:boolean) => Promise<{ok:boolean}>;
  downloadedCache?: (clear?:boolean) => Promise<{bytes:number;files:number;cleared:number}>;
  restoreUserData?: (payload?:{localStorage:Record<string,string>}) => Promise<{
    ok: boolean;
    canceled?: boolean;
    path?: string;
    localStorage?: Record<string, string>;
    restoredWallpapers?: number;
    restoreToken?: string;
    recoveryPath?: string;
  }>;
  openUserBackupFolder?: () => Promise<{
    ok: boolean;
    folder: string;
    error?: string;
  }>;
  copyText?: (value: string) => Promise<{ ok: boolean; error?: string }>;
  loadShinyTrackerData?: () => Promise<unknown>;
  saveShinyTrackerData?: (payload: unknown) => Promise<unknown>;
  openShinyImageFolder?: () => Promise<{ok:boolean;folder?:string;copied?:number;skipped?:number;error?:string}>;
  scanShinyImage: (imageDataUrl: string) => Promise<{ text: string; lines: string[]; words?: {text:string;x:number;y:number;w:number;h:number}[] }>;
  getOcrDisplays?: () => Promise<OcrDisplayTarget[]>;
  captureOcrRegion?: (options?: { displayId?: string }) => Promise<{ imageDataUrl: string }>;
  captureLastOcrRegion?: () => Promise<{ imageDataUrl: string }>;
  onOcrRegionCaptured?: (
    callback: (payload: { imageDataUrl?: string; error?: string }) => void,
  ) => () => void;
}

declare global {
  interface Window {
    pokemmoDesktop?: PokeMMODesktopApi;
    screenRegionSelector?: {
      complete: (rect: { x: number; y: number; width: number; height: number }) => void;
      cancel: () => void;
    };
    supplyOverlay?: SupplyOverlayApi;
  }
}

export {};
