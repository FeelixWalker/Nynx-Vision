import type { VisualEffectsSettings, SavedEffectPreset } from "../utils/visualEffects";
export type SupplyMode = "used" | "remaining";
export type SupplyTheme =
  | "violet"
  | "blue"
  | "clean"
  | "emerald"
  | "ember"
  | "gold"
  | "rose"
  | "frost"
  | "obsidian"
  | "toxic";
export type SupplyIconImageFit = "contain" | "cover" | "stretch";
export type OverlayHudView = "alpha" | "swarms" | "roamers";
export type OverlayEventAlertKind = "alpha" | "swarms" | "roamerReset";
export type OverlayManagerPanel = "trackers" | "hotkeys" | "presets" | "appearance" | "audio" | "events" | "clock";
export type OverlaySpriteStyle = "gen5" | "ani";
export type OverlayHudLayoutMode = "auto" | "grid" | "stack" | "spotlight" | "sidebar" | "ribbon";
export type OverlayVisualStyle = import("../utils/interfacePresets").InterfacePresetId;
export type OverlayTopButton = "sprite" | "items" | "alpha" | "swarms" | "roamers" | "hazards" | "screenshot" | "lock";
export type OverlayButtonColorKey = Exclude<OverlayTopButton, "sprite"> | "2d" | "3d" | "settings" | "close";

export interface SupplyTracker {
  id: string;
  name: string;
  icon: string;
  iconImage: string;
  iconImageFit: SupplyIconImageFit;
  iconImagePositionX: number;
  iconImagePositionY: number;
  hotkey: string;
  decrementHotkey: string;
  gamepadButton: string;
  decrementGamepadButton: string;
  count: number;
  startingAmount: number;
  mode: SupplyMode;
  category: string;
  hidden: boolean;
  order: number;
}

export interface OverlayShortcuts {
  toggleOverlay: string;
  resetSession: string;
  captureScreenshot: string;
}

export interface OverlayBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
}

export interface OverlaySettings {
  premiumVfx: import("../vfx/settings").PremiumVfxSettings;
  locked: boolean;
  visible: boolean;
  compact: boolean;
  gamepadEnabled: boolean;
  opacity: number;
  scale: number;
  theme: SupplyTheme;
  visualStyle: OverlayVisualStyle;
  interfaceColors: import("../utils/interfacePresets").InterfaceColors;
  interfaceEffects: boolean;
  matchMainApp: boolean;
  tierParticlesEnabled: boolean;
  visualEffects: VisualEffectsSettings;
  effectPresets: SavedEffectPreset[];
  accentColor: string;
  borderColor: string;
  panelColor: string;
  settingsAccentColor: string;
  settingsPanelColor: string;
  textColor: string;
  headingTextColor: string;
  mutedTextColor: string;
  valueTextColor: string;
  textScale: number;
  glow: number;
  brightness: number;
  panelBlur: number;
  panelOpacity: number;
  wallpaperImage: string;
  wallpaperDim: number;
  eyeMotion: boolean;
  transparentBackground: boolean;
  alphaPopup: boolean;
  swarmPopup: boolean;
  hiddenSwarmTiers: number[];
  wallpaperFit: "cover" | "contain" | "stretch";
  alphaAlertEnabled: boolean;
  alphaAlertVolume: number;
  eventAlertVolumes: Partial<Record<OverlayEventAlertKind, number>>;
  alphaAlertSoundName: string;
  alphaAlertSoundDataUrl: string;
  swarmAlertSoundName: string;
  swarmAlertSoundDataUrl: string;
  
  
  roamerResetAlertSoundName: string;
  roamerResetAlertSoundDataUrl: string;
  eventAlertKinds: OverlayEventAlertKind[];
  eventAlertAllTiers: boolean;
  eventAlertTiers: number[];
  eventAlertPokemonNames: string[];
  shinyAlphaSprites: boolean;
  shinySwarmSprites: boolean;
  alphaTierEffectsEnabled: boolean;
  alphaBoxGlowEnabled: boolean;
  eventTierParticles: EventTierParticleSetting[];
  eventTypeParticles: EventTypeParticleSetting[];
  eventPokemonParticles: EventPokemonParticleSetting[];
  alphaBoxColor: string;
  shinyAlphaBoxColor: string;
  alphaHeadingColor: string;
  swarmHeadingColor: string;
  
  roamerHeadingColor: string;
  itemHeadingColor: string;
  shinyRoamerSprites: boolean;
  
  visibleTopButtons: OverlayTopButton[];
  buttonScale: number;
  buttonColors: Partial<Record<OverlayButtonColorKey, string>>;
  hudViews: OverlayHudView[];
  hudPanelOrder: OverlayHudView[];
  hudLayoutMode: OverlayHudLayoutMode;
  managerPanel: OverlayManagerPanel;
  spriteStyle: OverlaySpriteStyle;
  bounds: OverlayBounds;
  shortcuts: OverlayShortcuts;
}

export interface SupplyOverlayState {
  version: 1;
  session: {
    startedAt: number;
  };
  overlay: OverlaySettings;
  supplies: SupplyTracker[];
  shortcutWarnings: Record<string, string>;
  presets: SupplyPreset[];
}

export interface SupplyPreset {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  supplies: SupplyTracker[];
}

export interface SupplyOverlayApi {
  getState: () => Promise<SupplyOverlayState>;
  saveState: (state: SupplyOverlayState, baseState?: SupplyOverlayState) => Promise<SupplyOverlayState>;
  adjustSupply: (id: string, delta: number) => Promise<SupplyOverlayState>;
  resetSupply: (id: string) => Promise<SupplyOverlayState>;
  resetSession: () => Promise<SupplyOverlayState>;
  visionArrival?: (data:
    | {action:"show"; id:number; kind:"alpha"|"swarm"; name:string; location:string; sprite:string}
    | {action:"dock"; id:number; x:number; y:number; size:number}
    | {action:"cancel"; id:number}
  ) => Promise<boolean>;
  resizeEye?: (step: -1 | 0 | 1 | "current" | "eye" | "square" | "rectangle" | {width:number;height:number}) => Promise<"eye" | "square" | "rectangle">;
  setLocked: (locked: boolean) => Promise<SupplyOverlayState>;
  setGamepadCapture: (key: string) => Promise<boolean>;
  prepareMenuInteraction: () => void;
  finishMenuInteraction: () => void;
  getWindowPriorityState: () => Promise<{
    target: "settings" | "overlay" | "other";
    interactionActive: boolean;
    settingsVisible: boolean;
    overlayAlwaysOnTop: boolean;
    settingsAlwaysOnTop: boolean;
  }>;
  openSettings: () => Promise<boolean>;
  openActiveHunts?: () => Promise<boolean>;
  undoSessionReset?: () => Promise<boolean>;
  testShortcut?: (shortcut: keyof OverlayShortcuts) => Promise<"received" | "cancelled" | "timeout" | "unavailable">;
  captureScreenshot: () => Promise<{ ok: boolean; copied?: boolean; error?: string }>;
  hide: () => Promise<SupplyOverlayState>;
  quit: () => void;
  onState: (callback: (state: SupplyOverlayState) => void) => () => void;
  onGamepadCaptured: (callback: (payload: { key: string; button: string }) => void) => () => void;
}
import type { EventPokemonParticleSetting, EventTierParticleSetting, EventTypeParticleSetting } from "../components/EventTierParticles";
