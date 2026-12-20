import type { SupplyOverlayState, SupplyTracker } from "./types";
import { normalizeVisualEffects } from "../utils/visualEffects";
import { DEFAULT_PREMIUM_VFX } from "../vfx/settings";
import { DEFAULT_EVENT_TIER_PARTICLES, DEFAULT_EVENT_TYPE_PARTICLES } from "../components/EventTierParticles";
import visionLayoutDefaults from '../../electron/visionLayoutDefaults.json';

export const DEFAULT_VISIBLE_TOP_BUTTONS=visionLayoutDefaults.visibleTopButtons as SupplyOverlayState['overlay']['visibleTopButtons'];
export const DEFAULT_HUD_VIEWS=visionLayoutDefaults.hudViews as SupplyOverlayState['overlay']['hudViews'];

export const makeSupplyId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `supply-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const createSupply = (order: number): SupplyTracker => ({
  id: makeSupplyId(),
  name: "New Supply",
  icon: "IT",
  iconImage: "",
  iconImageFit: "contain",
  iconImagePositionX: 50,
  iconImagePositionY: 50,
  hotkey: "",
  decrementHotkey: "",
  gamepadButton: "",
  decrementGamepadButton: "",
  count: 0,
  startingAmount: 0,
  mode: "used",
  category: "",
  hidden: false,
  order,
});

export const fallbackState = (): SupplyOverlayState => ({
  version: 1,
  session: {
    startedAt: Date.now(),
  },
  overlay: {
    locked: false,
    visible: true,
    compact: true,
    gamepadEnabled: false,
    opacity: 100,
    scale: 100,
    buttonScale: visionLayoutDefaults.buttonScale,
    buttonColors: { ...visionLayoutDefaults.buttonColors },
    theme: "violet",
    visualStyle: "nyx",
    interfaceColors: { accent: "", trim: "", surface: "", background: "" },
    interfaceEffects: false,
    matchMainApp: true,
    tierParticlesEnabled: visionLayoutDefaults.pokemonParticles,
    visualEffects: normalizeVisualEffects(null),
    effectPresets: [],
    accentColor: "",
    borderColor: "",
    panelColor: "",
    settingsAccentColor: "",
    settingsPanelColor: "",
    textColor: "",
    headingTextColor: "",
    mutedTextColor: "",
    valueTextColor: "",
    textScale: 100,
    glow: 25,
    brightness: 100,
    panelBlur: visionLayoutDefaults.panelBlur,
    panelOpacity: visionLayoutDefaults.panelOpacity,
    wallpaperImage: "",
    wallpaperDim: 55,
    eyeMotion: true,
    transparentBackground: false,
    alphaPopup: true,
    swarmPopup: true,
    hiddenSwarmTiers: [],
    wallpaperFit: "cover",
    alphaAlertEnabled: false,
    alphaAlertVolume: 50,
    eventAlertVolumes: {},
    alphaAlertSoundName: "",
    alphaAlertSoundDataUrl: "",
    swarmAlertSoundName: "",
    swarmAlertSoundDataUrl: "",
    
    
    roamerResetAlertSoundName: "",
    roamerResetAlertSoundDataUrl: "",
    eventAlertKinds: ["alpha", "swarms", "roamerReset"],
    eventAlertAllTiers: true,
    eventAlertTiers: [1, 2, 3, 4],
    eventAlertPokemonNames: [],
    shinyAlphaSprites: false,
    shinySwarmSprites: false,
    alphaTierEffectsEnabled: visionLayoutDefaults.pokemonParticles,
    alphaBoxGlowEnabled: true,
    eventTierParticles: DEFAULT_EVENT_TIER_PARTICLES.map((entry) => ({ ...entry })),
    premiumVfx: { ...DEFAULT_PREMIUM_VFX },
    eventTypeParticles: DEFAULT_EVENT_TYPE_PARTICLES.map((entry) => ({ ...entry })),
    eventPokemonParticles: [],
    alphaBoxColor: "",
    shinyAlphaBoxColor: "",
    alphaHeadingColor: "",
    swarmHeadingColor: "",
    
    roamerHeadingColor: "",
    itemHeadingColor: "",
    shinyRoamerSprites: false,
    
    visibleTopButtons: [...DEFAULT_VISIBLE_TOP_BUTTONS],
    hudViews: [...DEFAULT_HUD_VIEWS],
    hudPanelOrder: ["alpha", "swarms", "roamers"],
    hudLayoutMode: "stack",
    managerPanel: "trackers",
    spriteStyle: "gen5",
    bounds: {
      width: 360,
      height: 520,
    },
    shortcuts: {
      toggleOverlay: "Ctrl+Alt+O",
      resetSession: "Ctrl+Alt+R",
      captureScreenshot: "",
    },
  },
  supplies: [
    {
      id: "poke-ball",
      name: "Poke Ball",
      icon: "PB",
      iconImage: "",
      iconImageFit: "contain",
      iconImagePositionX: 50,
      iconImagePositionY: 50,
      hotkey: "Ctrl+Alt+1",
      decrementHotkey: "",
      gamepadButton: "",
      decrementGamepadButton: "",
      count: 0,
      startingAmount: 0,
      mode: "used",
      category: "Balls",
      hidden: false,
      order: 0,
    },
    {
      id: "great-ball",
      name: "Great Ball",
      icon: "GB",
      iconImage: "",
      iconImageFit: "contain",
      iconImagePositionX: 50,
      iconImagePositionY: 50,
      hotkey: "Ctrl+Alt+2",
      decrementHotkey: "",
      gamepadButton: "",
      decrementGamepadButton: "",
      count: 0,
      startingAmount: 0,
      mode: "used",
      category: "Balls",
      hidden: false,
      order: 1,
    },
    {
      id: "ultra-ball",
      name: "Ultra Ball",
      icon: "UB",
      iconImage: "",
      iconImageFit: "contain",
      iconImagePositionX: 50,
      iconImagePositionY: 50,
      hotkey: "Ctrl+Alt+3",
      decrementHotkey: "",
      gamepadButton: "",
      decrementGamepadButton: "",
      count: 0,
      startingAmount: 0,
      mode: "used",
      category: "Balls",
      hidden: false,
      order: 2,
    },
    {
      id: "leppa-berry",
      name: "Leppa Berry",
      icon: "LB",
      iconImage: "",
      iconImageFit: "contain",
      iconImagePositionX: 50,
      iconImagePositionY: 50,
      hotkey: "F6",
      decrementHotkey: "",
      gamepadButton: "",
      decrementGamepadButton: "",
      count: 0,
      startingAmount: 0,
      mode: "used",
      category: "Supplies",
      hidden: false,
      order: 3,
    },
    {
      id: "repel",
      name: "Repel",
      icon: "RP",
      iconImage: "",
      iconImageFit: "contain",
      iconImagePositionX: 50,
      iconImagePositionY: 50,
      hotkey: "F7",
      decrementHotkey: "",
      gamepadButton: "",
      decrementGamepadButton: "",
      count: 0,
      startingAmount: 0,
      mode: "used",
      category: "Supplies",
      hidden: false,
      order: 4,
    },
  ],
  shortcutWarnings: {},
  presets: [],
});

export const formatDuration = (startedAt: number, now: number) => {
  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1000));
  const hours = Math.floor(elapsed / 3600);
  const minutes = Math.floor((elapsed % 3600) / 60);
  const seconds = elapsed % 60;

  return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
};

export const sortSupplies = (supplies: SupplyTracker[]) =>
  [...supplies].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

export const getDisplayCount = (supply: SupplyTracker) =>
  supply.mode === "remaining" ? Math.max(0, supply.startingAmount - supply.count) : supply.count;

export const resetSupplyCounts = (supplies: SupplyTracker[]) =>
  sortSupplies(supplies).map((supply, index) => ({
    ...supply,
    count: 0,
    order: index,
  }));
