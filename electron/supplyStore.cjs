const legacyTypeColors = require('./legacyTypeColors.json');
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { normalizeVisualEffects, normalizeEffectPresets } = require("./visualEffects.cjs");
const { normalizePremiumVfx } = require("./premiumVfx.cjs");
const visionLayoutDefaults = require('./visionLayoutDefaults.json');

const STORE_FILE_NAME = "supply-overlay-store.json";
const VISION_PALETTE_MARKER = "standalone-vision-button-palette-v1";
const PREVIOUS_VISION_BUTTON_COLORS = { swarms: "#f5c889", roamers: "#94dcd2" };
const SUPPLY_THEMES = [
  "violet",
  "blue",
  "clean",
  "emerald",
  "ember",
  "gold",
  "rose",
  "frost",
  "obsidian",
  "toxic",
];
const HUD_VIEW_ORDER = ["alpha", "swarms", "roamers"];
const HUD_LAYOUT_MODES = ["auto", "grid", "stack", "spotlight", "sidebar", "ribbon"];
const interfacePresets = require("./interfacePresets.json");
const normalizeVisualStyle = value => Object.prototype.hasOwnProperty.call(interfacePresets.presets, value)
  || Object.prototype.hasOwnProperty.call(interfacePresets.originals, value)
  ? value : Object.prototype.hasOwnProperty.call(interfacePresets.legacy, value) ? interfacePresets.legacy[value] : "nyx";
const legacyParticleEffects = require("./legacyParticleEffects.json");
const PARTICLE_COLORS = ["#ffd166", "#ff88c2", "#b18cff", "#41daff", "#70a7ff", "#67ffb0", "#ffae57", "#ff536f"];
const defaultTierParticles = () => PARTICLE_COLORS.map((color, tier) => ({
  tier,
  enabled: true,
  effect: ["heavenly", "type-ghost", "type-dragon", "type-psychic", "type-water", "type-grass", "type-electric", "type-fire"][tier],
  color,
  textColor: color,
  boxColor: color,
  speed: 100,
}));
const POKEMON_TYPES = [
  "Normal", "Fire", "Water", "Electric", "Grass", "Ice", "Fighting", "Poison", "Ground",
  "Flying", "Psychic", "Bug", "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy",
];
const PARTICLE_EFFECTS = new Set(["heavenly", ...POKEMON_TYPES.map(type => `type-${type.toLowerCase()}`)]);
const sanitizeParticleEffect = (value, fallback) => {
  if (typeof value !== "string") return fallback;
  const effect = Object.hasOwn(legacyParticleEffects, value) ? legacyParticleEffects[value] : value;
  return PARTICLE_EFFECTS.has(effect) ? effect : fallback;
};
const typePalette = require('./pokemonTypePalette.json');
const TYPE_COLORS = POKEMON_TYPES.map(type => typePalette[type][0]);
const defaultTypeParticles = () => POKEMON_TYPES.map((type, index) => ({
  type,
  enabled: false,
  effect: `type-${type.toLowerCase()}`,
  color: TYPE_COLORS[index],
}));
const TOP_BUTTON_ORDER = ["sprite", "items", "alpha", "swarms", "roamers", "hazards", "screenshot", "lock"];
const EVENT_ALERT_KIND_ORDER = ["alpha", "swarms", "roamerReset"];
const MANAGER_PANELS = ["trackers", "hotkeys", "presets", "appearance", "audio", "events", "clock"];

const createSupply = ({
  id,
  name,
  icon,
  iconImage = "",
  iconImageFit = "contain",
  iconImagePositionX = 50,
  iconImagePositionY = 50,
  hotkey,
  decrementHotkey = "",
  gamepadButton = "",
  decrementGamepadButton = "",
  count = 0,
  startingAmount = 0,
  mode = "used",
  category = "",
  hidden = false,
  order = 0,
}) => ({
  id,
  name,
  icon,
  iconImage,
  iconImageFit,
  iconImagePositionX,
  iconImagePositionY,
  hotkey,
  decrementHotkey,
  gamepadButton,
  decrementGamepadButton,
  count,
  startingAmount,
  mode,
  category,
  hidden,
  order,
});

const defaultState = () => ({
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
    eventAlertKinds: [...EVENT_ALERT_KIND_ORDER],
    eventAlertAllTiers: true,
    eventAlertTiers: [1, 2, 3, 4],
    eventAlertPokemonNames: [],
    shinyAlphaSprites: false,
    shinySwarmSprites: false,
    alphaTierEffectsEnabled: visionLayoutDefaults.pokemonParticles,
    alphaBoxGlowEnabled: true,
    eventTierParticles: defaultTierParticles(),
    premiumVfx: normalizePremiumVfx(null),
    eventTypeParticles: defaultTypeParticles(),
    eventPokemonParticles: [],
    alphaBoxColor: "",
    shinyAlphaBoxColor: "",
    alphaHeadingColor: "",
    swarmHeadingColor: "",
    
    roamerHeadingColor: "",
    itemHeadingColor: "",
    shinyRoamerSprites: false,
    
    visibleTopButtons: [...visionLayoutDefaults.visibleTopButtons],
    hudViews: [...visionLayoutDefaults.hudViews],
    hudPanelOrder: [...HUD_VIEW_ORDER],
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
    createSupply({
      id: "poke-ball",
      name: "Poke Ball",
      icon: "PB",
      hotkey: "Ctrl+Alt+1",
      order: 0,
    }),
    createSupply({
      id: "great-ball",
      name: "Great Ball",
      icon: "GB",
      hotkey: "Ctrl+Alt+2",
      order: 1,
    }),
    createSupply({
      id: "ultra-ball",
      name: "Ultra Ball",
      icon: "UB",
      hotkey: "Ctrl+Alt+3",
      order: 2,
    }),
    createSupply({
      id: "leppa-berry",
      name: "Leppa Berry",
      icon: "LB",
      hotkey: "F6",
      order: 3,
    }),
    createSupply({
      id: "repel",
      name: "Repel",
      icon: "RP",
      hotkey: "F7",
      order: 4,
    }),
  ],
  shortcutWarnings: {},
  presets: [],
});

const clampNumber = (value, fallback, min, max) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.max(min, Math.min(max, Math.round(parsed)));
};

const sanitizeText = (value, fallback = "") => {
  if (typeof value !== "string") {
    return fallback;
  }

  return value.trim().slice(0, 80);
};

const sanitizeHotkey = (value) => sanitizeText(value).replace(/\s+/g, "");

const sanitizeImageDataUrl = (value) => {
  if (typeof value !== "string" || value.length > 2_000_000) {
    return "";
  }

  return /^data:image\/(?:png|jpe?g|gif|webp);base64,/i.test(value) ? value : "";
};

const sanitizeWallpaperDataUrl = (value) => {
  if (typeof value !== "string" || value.length > 8_000_000) {
    return "";
  }

  return /^data:image\/(?:png|jpe?g|gif|webp);base64,/i.test(value) ? value : "";
};

const sanitizeWallpaperImageSource = (value) => {
  if (typeof value !== "string") {
    return "";
  }

  if (/^\/desktop-wallpaper\/[\w.%~-]+\.(?:png|jpe?g|gif|webp)\?v=\d+$/i.test(value)) {
    return value.slice(0, 260);
  }

  return sanitizeWallpaperDataUrl(value);
};

const sanitizeImageSource = (value) => {
  if (typeof value !== "string") {
    return "";
  }

  if (value.startsWith("/map-items/items/") && /^[\w./-]+\.png$/i.test(value)) {
    return value.slice(0, 180);
  }

  return sanitizeImageDataUrl(value);
};

const sanitizeAudioDataUrl = (value) => {
  if (typeof value !== "string" || value.length > 5_000_000) {
    return "";
  }

  return /^data:audio\/(?:mpeg|mp3|wav|x-wav|ogg|webm|aac|mp4);base64,/i.test(value) ? value : "";
};

const sanitizeColor = (value) =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim() : "";

const sanitizeWallpaperFit = (value) =>
  value === "contain" || value === "stretch" || value === "cover" ? value : "cover";

const sanitizeEventAlertTiers = (value, fallback) => {
  if (!Array.isArray(value)) {
    return fallback;
  }

  return [...new Set(value
    .map((tier) => Number(tier))
    .filter((tier) => Number.isInteger(tier) && tier >= 0 && tier <= 9))]
    .sort((left, right) => left - right);
};

const sanitizeEventAlertPokemonNames = (value) => {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set();
  const names = [];
  for (const entry of value) {
    const name = sanitizeText(entry, "");
    const key = name.toLocaleLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    names.push(name);
    if (names.length >= 100) break;
  }
  return names;
};

const sanitizeTierParticles = (value) => {
  const supplied = Array.isArray(value) ? value : [];
  return defaultTierParticles().map((fallback) => {
    const candidate = supplied.find((entry) => Number(entry?.tier) === fallback.tier) ?? {};
    return {
      tier: fallback.tier,
      enabled: typeof candidate.enabled === "boolean" ? candidate.enabled : fallback.enabled,
      effect: sanitizeParticleEffect(candidate.effect, fallback.effect),
      color: sanitizeColor(candidate.color) || fallback.color,
      textColor: sanitizeColor(candidate.textColor) || fallback.textColor,
      boxColor: sanitizeColor(candidate.boxColor) || fallback.boxColor,
      speed: clampNumber(candidate.speed, fallback.speed, 25, 300),
    };
  });
};

const sanitizeTypeParticles = (value) => {
  const supplied = Array.isArray(value) ? value : [];
  return defaultTypeParticles().map((fallback) => {
    const candidate = supplied.find((entry) => entry?.type === fallback.type) ?? {};
    return {
      type: fallback.type,
      enabled: typeof candidate.enabled === "boolean" ? candidate.enabled : fallback.enabled,
      effect: fallback.effect,
      color: candidate.color?.toLowerCase?.() === legacyTypeColors[fallback.type].toLowerCase() ? fallback.color : sanitizeColor(candidate.color) || fallback.color,
    };
  });
};

const sanitizePokemonParticles = (value) => {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const normalized = [];
  for (const candidate of value) {
    const pokemon = sanitizeText(candidate?.pokemon, "");
    const key = pokemon.toLocaleLowerCase();
    if (!pokemon || seen.has(key)) continue;
    seen.add(key);
    const tier = clampNumber(candidate?.tier, 0, 0, 7);
    const fallback = defaultTierParticles()[tier];
    normalized.push({
      pokemon,
      enabled: candidate?.enabled !== false,
      tier,
      effect: sanitizeParticleEffect(candidate?.effect, fallback.effect),
      color: sanitizeColor(candidate?.color) || fallback.color,
      textColor: sanitizeColor(candidate?.textColor) || fallback.textColor,
      boxColor: sanitizeColor(candidate?.boxColor) || fallback.boxColor,
    });
    if (normalized.length >= 700) break;
  }
  return normalized;
};

const sanitizeVisibleTopButtons = (value, addItemTracker = false) => {
  if (!Array.isArray(value)) return [...visionLayoutDefaults.visibleTopButtons];
  return TOP_BUTTON_ORDER.filter((button) => value.includes(button) || (addItemTracker && button === "items"));
};

const sanitizeHudPanelOrder = (value) => {
  const supplied = Array.isArray(value) ? value : [];
  return [
    ...supplied.filter((view, index) => HUD_VIEW_ORDER.includes(view) && supplied.indexOf(view) === index),
    ...HUD_VIEW_ORDER.filter((view) => !supplied.includes(view)),
  ];
};

const sanitizeSupply = (entry, index) => {
  const fallback = createSupply({
    id: `supply-${Date.now()}-${index}`,
    name: `Supply ${index + 1}`,
    icon: "IT",
    hotkey: "",
    order: index,
  });

  const id = sanitizeText(entry?.id, fallback.id) || fallback.id;
  const name = sanitizeText(entry?.name, fallback.name) || fallback.name;
  const mode = entry?.mode === "remaining" ? "remaining" : "used";

  return {
    id,
    name,
    icon: sanitizeText(entry?.icon, "").slice(0, 6),
    iconImage: sanitizeImageSource(entry?.iconImage),
    iconImageFit: ["contain", "cover", "stretch"].includes(entry?.iconImageFit)
      ? entry.iconImageFit
      : "contain",
    iconImagePositionX: clampNumber(entry?.iconImagePositionX, 50, 0, 100),
    iconImagePositionY: clampNumber(entry?.iconImagePositionY, 50, 0, 100),
    hotkey: sanitizeHotkey(entry?.hotkey),
    decrementHotkey: sanitizeHotkey(entry?.decrementHotkey),
    gamepadButton: sanitizeGamepadButton(entry?.gamepadButton),
    decrementGamepadButton: sanitizeGamepadButton(entry?.decrementGamepadButton),
    count: clampNumber(entry?.count, 0, 0, 999999),
    startingAmount: clampNumber(entry?.startingAmount, 0, 0, 999999),
    mode,
    category: sanitizeText(entry?.category, ""),
    hidden: Boolean(entry?.hidden),
    order: clampNumber(entry?.order, index, 0, 9999),
  };
};

const sanitizeGamepadButton = (value) => {
  const text = sanitizeText(value);
  return /^B\d{1,2}$/.test(text) ? text : "";
};

const sanitizePreset = (entry, index) => {
  const now = Date.now();
  const fallbackId = `preset-${now}-${index}`;
  const supplies = Array.isArray(entry?.supplies) ? entry.supplies : [];

  return {
    id: sanitizeText(entry?.id, fallbackId) || fallbackId,
    name: sanitizeText(entry?.name, `Preset ${index + 1}`) || `Preset ${index + 1}`,
    createdAt: clampNumber(entry?.createdAt, now, 0, now),
    updatedAt: clampNumber(entry?.updatedAt, now, 0, now),
    supplies: supplies.map(sanitizeSupply).sort((a, b) => a.order - b.order),
  };
};

const normalizeState = (candidate, options = {}) => {
  const fallback = defaultState();
  const overlay = candidate?.overlay ?? {};
  const shortcuts = overlay.shortcuts ?? {};
  const bounds = overlay.bounds ?? {};
  const supplies = Array.isArray(candidate?.supplies) ? candidate.supplies : fallback.supplies;
  const visible = options.resetVisible ? true : overlay.visible !== false;
  const needsRoamerResetAlertMigration = !Object.prototype.hasOwnProperty.call(
    overlay,
    "roamerResetAlertSoundName",
  );
  const needsItemTrackerButtonMigration = !Object.prototype.hasOwnProperty.call(overlay, "visualStyle");

  return {
    version: 1,
    session: {
      startedAt: clampNumber(candidate?.session?.startedAt, fallback.session.startedAt, 0, Date.now()),
    },
    overlay: {
      locked: Boolean(overlay.locked),
      visible,
      compact: true,
      gamepadEnabled: Boolean(overlay.gamepadEnabled),
      opacity: clampNumber(overlay.opacity, fallback.overlay.opacity, 25, 100),
      scale: clampNumber(overlay.scale, fallback.overlay.scale, 70, 140),
      buttonScale: clampNumber(overlay.buttonScale, visionLayoutDefaults.buttonScale, 60, 100),
      buttonColors: Object.fromEntries(["2d", "3d", "items", "alpha", "swarms", "roamers", "hazards", "add", "settings", "screenshot", "lock", "close"].flatMap(key => {
        const color = sanitizeColor(overlay.buttonColors?.[key]);
        return color ? [[key, color]] : [];
      })),
      theme: SUPPLY_THEMES.includes(overlay.theme) ? overlay.theme : "violet",
      visualStyle: normalizeVisualStyle(overlay.visualStyle),
      interfaceColors: Object.fromEntries(["accent", "trim", "surface", "background"].map(key => [key, sanitizeColor(overlay.interfaceColors?.[key])])),
      interfaceEffects: overlay.interfaceEffects === true,
      matchMainApp: overlay.matchMainApp !== false,
      tierParticlesEnabled: overlay.tierParticlesEnabled === true,
      visualEffects: normalizeVisualEffects(overlay.visualEffects),
      effectPresets: normalizeEffectPresets(overlay.effectPresets),
      accentColor: sanitizeColor(overlay.accentColor),
      borderColor: sanitizeColor(overlay.borderColor),
      panelColor: sanitizeColor(overlay.panelColor),
      settingsAccentColor: sanitizeColor(overlay.settingsAccentColor),
      settingsPanelColor: sanitizeColor(overlay.settingsPanelColor),
      textColor: sanitizeColor(overlay.textColor),
      headingTextColor: sanitizeColor(overlay.headingTextColor),
      mutedTextColor: sanitizeColor(overlay.mutedTextColor),
      valueTextColor: sanitizeColor(overlay.valueTextColor),
      textScale: clampNumber(overlay.textScale, fallback.overlay.textScale, 80, 150),
      glow: clampNumber(overlay.glow, fallback.overlay.glow, 0, 200),
      brightness: clampNumber(overlay.brightness, fallback.overlay.brightness, 60, 140),
      panelBlur: clampNumber(overlay.panelBlur, fallback.overlay.panelBlur, 0, 28),
      panelOpacity: clampNumber(overlay.panelOpacity, fallback.overlay.panelOpacity, 0, 100),
      wallpaperImage: sanitizeWallpaperImageSource(overlay.wallpaperImage),
      eyeMotion: overlay.eyeMotion !== false,
      transparentBackground: overlay.transparentBackground === true,
      alphaPopup: overlay.alphaPopup !== false,
      swarmPopup: overlay.swarmPopup !== false,
      hiddenSwarmTiers: Array.isArray(overlay.hiddenSwarmTiers)
        ? [...new Set(overlay.hiddenSwarmTiers.filter(t => Number.isInteger(t) && t >= 0 && t <= 7))]
        : [],
      wallpaperDim: clampNumber(overlay.wallpaperDim, 55, 0, 100),
      wallpaperFit: sanitizeWallpaperFit(overlay.wallpaperFit),
      alphaAlertEnabled: Boolean(overlay.alphaAlertEnabled),
      alphaAlertVolume: clampNumber(overlay.alphaAlertVolume, fallback.overlay.alphaAlertVolume, 0, 100),
      eventAlertVolumes: Object.fromEntries(EVENT_ALERT_KIND_ORDER.filter(kind => Number.isFinite(overlay.eventAlertVolumes?.[kind])).map(kind => [kind, clampNumber(overlay.eventAlertVolumes[kind], 50, 0, 100)])),
      alphaAlertSoundName: sanitizeText(overlay.alphaAlertSoundName, ""),
      alphaAlertSoundDataUrl: sanitizeAudioDataUrl(overlay.alphaAlertSoundDataUrl),
      swarmAlertSoundName: sanitizeText(overlay.swarmAlertSoundName, ""),
      swarmAlertSoundDataUrl: sanitizeAudioDataUrl(overlay.swarmAlertSoundDataUrl),
      
      
      roamerResetAlertSoundName: sanitizeText(overlay.roamerResetAlertSoundName, ""),
      roamerResetAlertSoundDataUrl: sanitizeAudioDataUrl(overlay.roamerResetAlertSoundDataUrl),
      eventAlertKinds: EVENT_ALERT_KIND_ORDER.filter((kind) =>
        Array.isArray(overlay.eventAlertKinds)
          ? overlay.eventAlertKinds.includes(kind) || (kind === "roamerReset" && needsRoamerResetAlertMigration)
          : fallback.overlay.eventAlertKinds.includes(kind)),
      eventAlertAllTiers: overlay.eventAlertAllTiers !== false,
      eventAlertTiers: sanitizeEventAlertTiers(overlay.eventAlertTiers, fallback.overlay.eventAlertTiers),
      eventAlertPokemonNames: sanitizeEventAlertPokemonNames(overlay.eventAlertPokemonNames),
      shinyAlphaSprites: Boolean(overlay.shinyAlphaSprites),
      shinySwarmSprites: Boolean(overlay.shinySwarmSprites),
      alphaTierEffectsEnabled: overlay.alphaTierEffectsEnabled === true,
      alphaBoxGlowEnabled: overlay.alphaBoxGlowEnabled !== false,
      eventTierParticles: sanitizeTierParticles(overlay.eventTierParticles),
      premiumVfx: normalizePremiumVfx(overlay.premiumVfx),
      eventTypeParticles: sanitizeTypeParticles(overlay.eventTypeParticles),
      eventPokemonParticles: sanitizePokemonParticles(overlay.eventPokemonParticles),
      alphaBoxColor: sanitizeColor(overlay.alphaBoxColor),
      shinyAlphaBoxColor: sanitizeColor(overlay.shinyAlphaBoxColor),
      alphaHeadingColor: sanitizeColor(overlay.alphaHeadingColor),
      swarmHeadingColor: sanitizeColor(overlay.swarmHeadingColor),
      
      roamerHeadingColor: sanitizeColor(overlay.roamerHeadingColor),
      itemHeadingColor: sanitizeColor(overlay.itemHeadingColor),
      shinyRoamerSprites: Boolean(overlay.shinyRoamerSprites),
      
      visibleTopButtons: sanitizeVisibleTopButtons(overlay.visibleTopButtons, needsItemTrackerButtonMigration),
      hudViews: HUD_VIEW_ORDER.filter((view) => (Array.isArray(overlay.hudViews) ? overlay.hudViews : visionLayoutDefaults.hudViews).includes(view)),
      hudPanelOrder: sanitizeHudPanelOrder(overlay.hudPanelOrder),
      hudLayoutMode: HUD_LAYOUT_MODES.includes(overlay.hudLayoutMode) ? overlay.hudLayoutMode : "stack",
      managerPanel: MANAGER_PANELS.includes(overlay.managerPanel) ? overlay.managerPanel : fallback.overlay.managerPanel,
      spriteStyle: overlay.spriteStyle === "ani" ? "ani" : "gen5",
      bounds: {
        x: Number.isFinite(Number(bounds.x)) ? Math.round(Number(bounds.x)) : undefined,
        y: Number.isFinite(Number(bounds.y)) ? Math.round(Number(bounds.y)) : undefined,
        width: clampNumber(bounds.width, fallback.overlay.bounds.width, 240, 900),
        height: clampNumber(bounds.height, fallback.overlay.bounds.height, 160, 900),
      },
      shortcuts: {
        toggleOverlay: sanitizeHotkey(shortcuts.toggleOverlay) || fallback.overlay.shortcuts.toggleOverlay,
        resetSession: sanitizeHotkey(shortcuts.resetSession) || fallback.overlay.shortcuts.resetSession,
        captureScreenshot: sanitizeHotkey(shortcuts.captureScreenshot),
      },
    },
    supplies: supplies.map(sanitizeSupply).sort((a, b) => a.order - b.order),
    shortcutWarnings:
      candidate?.shortcutWarnings && typeof candidate.shortcutWarnings === "object"
        ? candidate.shortcutWarnings
        : {},
    presets: Array.isArray(candidate?.presets)
      ? candidate.presets.map(sanitizePreset).sort((a, b) => b.updatedAt - a.updatedAt)
      : [],
  };
};

const getStorePath = (app) => path.join(app.getPath("userData"), STORE_FILE_NAME);

const loadState = (app, { applyStandalonePalette = false } = {}) => {
  const storePath = getStorePath(app);
  let state;
  try {
    state = normalizeState(JSON.parse(readFileSync(storePath, "utf8")), {
      resetVisible: true,
    });
  } catch {
    state = normalizeState(defaultState());
    if (applyStandalonePalette) state.supplies = [];
  }
  if (!applyStandalonePalette) return state;
  const marker = path.join(app.getPath("userData"), VISION_PALETTE_MARKER);
  if (existsSync(marker)) return state;

  const colors = { ...state.overlay.buttonColors };
  for (const [key, color] of Object.entries(visionLayoutDefaults.buttonColors)) {
    const current = colors[key]?.toLowerCase();
    if (!current || current === PREVIOUS_VISION_BUTTON_COLORS[key]) colors[key] = color;
  }
  state.overlay.buttonColors = colors;
  try {
    saveState(app, state);
    writeFileSync(marker, "applied\n", "utf8");
  } catch {
    // The current session can still use the palette if the profile is temporarily read-only.
  }
  return state;
};

const saveState = (app, state) => {
  const storePath = getStorePath(app);
  const persistedState = normalizeState({
    ...state,
    overlay: {
      ...state.overlay,
      visible: true,
    },
  });

  mkdirSync(path.dirname(storePath), { recursive: true });
  writeFileSync(storePath, `${JSON.stringify(persistedState, null, 2)}\n`, "utf8");
};

module.exports = {
  defaultState,
  loadState,
  normalizeState,
  saveState,
};
