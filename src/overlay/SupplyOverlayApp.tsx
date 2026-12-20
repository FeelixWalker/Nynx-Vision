import { EncounterGraph, VisionItems } from "./VisionTools";
import { ChartColumn } from "lucide-react";
import { VisionWallpaper } from "./VisionWallpaper";
declare const __VISION_EYE_TEST__: boolean;
import { PremiumVfxContext, normalizePremiumVfx } from "../vfx/settings";
import { VisionSettingsNav, visionPages } from "./VisionSettingsNav";
import { VisionGlobe } from "./VisionGlobe";
import { OpticCatch } from "./OpticCatch";
import { OpticFeed, OpticReadout, useSwarmVisibility } from "./OpticFeed";
import { VisionGameTime, VisionTimeLabel } from './VisionTimeLabel';
import { findVisionSettings } from './settingsSearch';
import { useVisionLanguage } from '../hooks/useVisionLanguage';
import { Bell, Backpack, Camera, ChevronDown, ChevronUp, Eye, EyeOff, FolderOpen, Image as ImageIcon, Minus, Plus, RotateCcw, Save, Trash2, X } from "lucide-react";
import type { CSSProperties } from "react";
import { visionPreset } from "../utils/interfacePresets";
import { usePresetPreviewUpdates } from "../hooks/usePresetPreviewUpdates";
import { getInterfacePreset, interfaceFrame, interfacePresetStyle, isOriginalInterfacePreset, normalizeInterfaceColors, normalizeInterfacePreset, readableText } from "../utils/interfacePresets";
import { IrisAtmosphere } from "./IrisAtmosphere";
import { irisType } from "./irisTypes";
import { ThemeAtmosphere } from "../components/ThemeAtmosphere";
import { VisionEmblem, VisionHudMark } from './VisionEmblem';

import { VisionControlIcon } from "./VisionControlIcon";
import { useNynxMaterialLight } from "../utils/nynxMaterialLight";
import { mainAppAppearanceChanges, MAIN_DISPLAY_CHANGED } from "../utils/mainAppAppearance";
import { isStandaloneVision } from "./personalNtfy";
import { VisualEffectsRoot } from "../components/VisualEffectsRoot";
import { normalizeVisualEffects, normalizeEffectPresets } from "../utils/visualEffects";
import { LegalNotice } from "../components/LegalNotice";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { normalizeButtonColors, normalizeButtonScale } from "./buttonAppearance";
import { DEFAULT_VISIBLE_TOP_BUTTONS, DEFAULT_HUD_VIEWS } from './state';
import {
  findGamepadButtonOwner,
  formatGamepadButton,
  gamepadButtonValue,
  getGamepadDuplicateWarnings,
} from "./gamepad";
import {
  eventToAccelerator,
  findAcceleratorOwner,
  getDuplicateWarnings,
} from "./hotkeys";
import { createSupply, fallbackState, getDisplayCount, resetSupplyCounts, sortSupplies } from "./state";
import type {
  OverlayEventAlertKind,
  OverlayHudView,
  OverlayHudLayoutMode,
  OverlayManagerPanel,
  OverlayShortcuts,
  OverlayTopButton,
  OverlayButtonColorKey,
  OverlayVisualStyle,
  SupplyIconImageFit,
  SupplyOverlayState,
  SupplyTracker,
} from "./types";
import { EventParticlesEnabled, normalizeEventTierParticleSettings, normalizeEventTypeParticleSettings, normalizeEventPokemonParticleSettings } from "../components/EventTierParticles";
import {
  AUDIO_STORAGE_KEY,
  defaultAudioSettings,
  installInterfaceAudio,
  readInterfaceAudioSettings,
  type InterfaceAudioSettings,
} from "../utils/interfaceAudio";
import {
  loadSpriteStylePreference,
  saveSpriteStylePreference,
  SPRITE_STYLE_STORAGE_KEY,
  type SpriteStyle,
} from "../utils/sprite";
import { TrackerHudLayout, type TrackerHudLayoutId } from "./TrackerHudLayout";
import { normalizeEventAlertVolumes, playEventAlertSound } from "./alertAudio";
import { PokeMmoTimeAlertSettings } from "../components/PokeMmoTimeAlertSettings";
import { OverlayEventSettings } from "./OverlayEventSettings";
import { EventAlertMonitor } from "./EventAlertMonitor";
import { usePokeMmoTimeAlerts } from "../hooks/usePokeMmoTimeAlerts";
import { OverlayHazardPanel } from "./OverlayHazardPanel";
import { AdvancedAppearanceSettings } from "./OverlayAppearanceSettings";
import { useSettingsHistory } from "../utils/useSettingsHistory";
import { SettingsHistoryControls } from "../components/SettingsHistoryControls";

type Panel = OverlayManagerPanel;
type HudView = OverlayHudView;

const lidColors = {swarms:"#43aaff", roamers:"#ff923b", hazards:"#ffe248"};
const HUD_VIEW_ORDER: HudView[] = ["alpha", "swarms", "roamers"];
const TOP_BUTTON_ORDER: OverlayTopButton[] = ["sprite", "items", "alpha", "swarms", "roamers", "hazards", "screenshot", "lock"];
const HUD_LAYOUT_OPTIONS: Array<{ value: OverlayHudLayoutMode; label: string; description: string }> = [
  { value: "auto", label: "Adaptive", description: "Balances panels for the current window." },
  { value: "grid", label: "Grid", description: "Equal two-column cards." },
  { value: "stack", label: "Stack", description: "One full-width panel per row." },
  { value: "spotlight", label: "Spotlight", description: "The first panel spans the top." },
  { value: "sidebar", label: "Sidebar", description: "The first panel stays large on the left." },
  { value: "ribbon", label: "Ribbon", description: "All panels share one horizontal row." },
];

interface QuickAddDraft {
  name: string;
  icon: string;
  category: string;
  hotkey: string;
}

interface SupplyItemIconOption {
  id: string;
  name: string;
  category: string;
  icon: string;
  image: string;
}

const defaultQuickAddDraft = (): QuickAddDraft => ({
  name: "",
  icon: "IT",
  category: "",
  hotkey: "",
});

const LOCAL_STORAGE_KEY = "pokemmo-supply-overlay-preview-v1";
const SUPPLY_ITEM_CATALOG_URL = `${import.meta.env.BASE_URL}data/supply-item-icons.json`;



const normalizeSupplyItemCatalog = (value: unknown): SupplyItemIconOption[] => {
  const items =
    value && typeof value === "object" && Array.isArray((value as { items?: unknown[] }).items)
      ? (value as { items: unknown[] }).items
      : [];

  return items
    .map((item) => {
      const candidate = item as Partial<SupplyItemIconOption>;
      return {
        id: typeof candidate.id === "string" ? candidate.id : "",
        name: typeof candidate.name === "string" ? candidate.name : "",
        category: typeof candidate.category === "string" ? candidate.category : "Items",
        icon: typeof candidate.icon === "string" ? candidate.icon : "IT",
        image: typeof candidate.image === "string" ? candidate.image : "",
      };
    })
    .filter((item) => item.id && item.name && item.image.startsWith("/map-items/items/"));
};

const normalizeOverlayState = (state: SupplyOverlayState): SupplyOverlayState => {
  const fallback = fallbackState();
  const needsItemTrackerButtonMigration = !Object.prototype.hasOwnProperty.call(state.overlay ?? {}, "visualStyle");
  const hudViews = HUD_VIEW_ORDER.filter((view) => (Array.isArray(state.overlay?.hudViews) ? state.overlay.hudViews : DEFAULT_HUD_VIEWS).includes(view));
  const savedPanelOrder = Array.isArray(state.overlay?.hudPanelOrder) ? state.overlay.hudPanelOrder : [];
  const hudPanelOrder = [
    ...savedPanelOrder.filter((view, index): view is HudView => HUD_VIEW_ORDER.includes(view as HudView) && savedPanelOrder.indexOf(view) === index),
    ...HUD_VIEW_ORDER.filter((view) => !savedPanelOrder.includes(view)),
  ];
  const visibleTopButtons = TOP_BUTTON_ORDER.filter((button) => (
    Array.isArray(state.overlay?.visibleTopButtons)
      ? state.overlay.visibleTopButtons.includes(button) || (needsItemTrackerButtonMigration && button === "items")
      : DEFAULT_VISIBLE_TOP_BUTTONS.includes(button)
  ));
  const hudLayoutMode: OverlayHudLayoutMode = HUD_LAYOUT_OPTIONS.some((option) => option.value === state.overlay?.hudLayoutMode)
    ? state.overlay.hudLayoutMode as OverlayHudLayoutMode
    : "stack";
  const visualStyle: OverlayVisualStyle = isStandaloneVision() ? visionPreset(state.overlay?.visualStyle) : normalizeInterfacePreset(state.overlay?.visualStyle);
  const managerPanel: Panel = ["trackers", "hotkeys", "presets", "appearance", "audio", "events", "clock"].includes(
    state.overlay?.managerPanel,
  )
    ? state.overlay.managerPanel
    : fallback.overlay.managerPanel;
  const spriteStyle: SpriteStyle = state.overlay?.spriteStyle === "ani"
    ? "ani"
    : state.overlay?.spriteStyle === "gen5"
      ? "gen5"
      : loadSpriteStylePreference();

  return {
    ...fallback,
    ...state,
    session: {
      ...fallback.session,
      ...state.session,
    },
    overlay: {
      ...fallback.overlay,
      ...state.overlay,
      compact: true,
      visualStyle,
      interfaceColors: normalizeInterfaceColors(state.overlay?.interfaceColors),
      interfaceEffects: state.overlay?.interfaceEffects === true,
      matchMainApp: !isStandaloneVision() && state.overlay?.matchMainApp !== false,
      tierParticlesEnabled: state.overlay?.tierParticlesEnabled === true,
      visualEffects: normalizeVisualEffects(state.overlay?.visualEffects),
      effectPresets: normalizeEffectPresets(state.overlay?.effectPresets),
      eventAlertVolumes: normalizeEventAlertVolumes(state.overlay?.eventAlertVolumes),
      hudViews,
      hudPanelOrder: isStandaloneVision() ? fallback.overlay.hudPanelOrder : hudPanelOrder,
      hudLayoutMode: isStandaloneVision() ? "stack" : hudLayoutMode,
      scale: isStandaloneVision() ? 100 : state.overlay?.scale ?? fallback.overlay.scale,
      eventTierParticles: normalizeEventTierParticleSettings(state.overlay?.eventTierParticles),
      premiumVfx: normalizePremiumVfx(state.overlay?.premiumVfx),
      eventTypeParticles: normalizeEventTypeParticleSettings(state.overlay?.eventTypeParticles),
      eventPokemonParticles: normalizeEventPokemonParticleSettings(state.overlay?.eventPokemonParticles),
      visibleTopButtons,
      buttonScale: isStandaloneVision() ? fallback.overlay.buttonScale : normalizeButtonScale(state.overlay?.buttonScale),
      panelOpacity: typeof state.overlay?.panelOpacity === 'number' && Number.isFinite(state.overlay.panelOpacity) ? Math.max(0, Math.min(100, state.overlay.panelOpacity)) : fallback.overlay.panelOpacity,
      buttonColors: normalizeButtonColors(state.overlay?.buttonColors),
      managerPanel: isStandaloneVision() && managerPanel === "presets" ? "trackers" : managerPanel,
      eyeMotion: state.overlay?.eyeMotion !== false,
      transparentBackground: state.overlay?.transparentBackground === true,
      alphaPopup: state.overlay?.alphaPopup !== false,
      swarmPopup: state.overlay?.swarmPopup !== false,
      hiddenSwarmTiers: Array.isArray(state.overlay?.hiddenSwarmTiers) ? state.overlay.hiddenSwarmTiers : [],
      wallpaperDim: Math.max(0, Math.min(100, state.overlay?.wallpaperDim ?? 55)),
      spriteStyle,
      bounds: {
        ...fallback.overlay.bounds,
        ...state.overlay?.bounds,
      },
      shortcuts: {
        ...fallback.overlay.shortcuts,
        ...state.overlay?.shortcuts,
      },
    },
    supplies: Array.isArray(state.supplies) ? state.supplies : fallback.supplies,
    shortcutWarnings: state.shortcutWarnings ?? {},
    presets: Array.isArray(state.presets) ? state.presets : [],
  };
};

const loadPreviewState = () => {
  const fresh = () => {
    const state = fallbackState();
    if (isStandaloneVision()) state.supplies=[];
    return state;
  };
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? normalizeOverlayState(JSON.parse(raw) as SupplyOverlayState) : fresh();
  } catch {
    return fresh();
  }
};


const clampCount = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(999999, Math.floor(parsed))) : 0;
};

const displayHotkey = (value: string) => value || "Set";

const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read that file."));
      }
    };
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });

const loadDataUrlImage = (dataUrl: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load that image."));
    image.src = dataUrl;
  });

const normalizeSupplyIconImage = async (file: File) => {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }

  const dataUrl = await readFileAsDataUrl(file);
  const image = await loadDataUrlImage(dataUrl);
  const maxSide = 512;
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Could not prepare that image.");
  }

  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const webpDataUrl = canvas.toDataURL("image/webp", 0.82);
  return webpDataUrl.startsWith("data:image/webp") ? webpDataUrl : canvas.toDataURL("image/png");
};

const normalizeOverlayWallpaper = async (file: File, desktopSaver?: NonNullable<Window["pokemmoDesktop"]>["saveWallpaperImage"]) => {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }

  const source=URL.createObjectURL(file);
  let image:HTMLImageElement;
  try { image=await loadDataUrlImage(source); }
  finally { URL.revokeObjectURL(source); }
  const dataUrl = await readFileAsDataUrl(file);
  if (desktopSaver) return (await desktopSaver({dataUrl, name:file.name, type:file.type, visionOverlay:true})).url;
  if (file.type === "image/gif" || file.type === "image/webp") return dataUrl;
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Could not prepare that wallpaper.");
  }

  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const webpDataUrl = canvas.toDataURL("image/webp", 0.84);
  return webpDataUrl.startsWith("data:image/webp") ? webpDataUrl : canvas.toDataURL("image/png");
};

const normalizeOverlayAlertSound = async (file: File) => {
  const supportedExtension = /\.(mp3|wav|ogg|webm|m4a|aac)$/i.test(file.name);
  if (!file.type.startsWith("audio/") && !supportedExtension) {
    throw new Error("Choose an MP3, WAV, OGG, WEBM, M4A, or AAC file.");
  }

  if (file.size > 5_000_000) {
    throw new Error("Use an alert sound under 5 MB.");
  }

  return readFileAsDataUrl(file);
};

const getSupplyImageFit = (fit: SupplyTracker["iconImageFit"] | undefined) =>
  fit === "cover" || fit === "stretch" ? fit : "contain";

const getSupplyImagePosition = (value: number | undefined) =>
  Number.isFinite(value) ? Math.max(0, Math.min(100, Number(value))) : 50;

const getSupplyIconImageStyle = (supply: SupplyTracker) => {
  const fit = getSupplyImageFit(supply.iconImageFit);
  const objectFit: CSSProperties["objectFit"] = fit === "stretch" ? "fill" : fit;

  return {
    objectFit,
    objectPosition: `${getSupplyImagePosition(supply.iconImagePositionX)}% ${getSupplyImagePosition(
      supply.iconImagePositionY,
    )}%`,
  } satisfies CSSProperties;
};

function HotkeyCapture({
  value,
  warning,
  onChange,
}: {
  value: string;
  warning?: string;
  onChange: (value: string) => void;
}) {
  const [capturing, setCapturing] = useState(false);

  return (
    <div className="hotkey-capture">
      <button
        type="button"
        className={`hotkey-button ${capturing ? "is-capturing" : ""} ${warning ? "has-warning" : ""}`}
        onClick={() => setCapturing(true)}
        onBlur={() => setCapturing(false)}
        onKeyDown={(event) => {
          if (!capturing) {
            return;
          }

          event.preventDefault();
          event.stopPropagation();
          if(event.key==="Escape"){setCapturing(false);return;}
          const accelerator = eventToAccelerator(event);
          if (accelerator === null) {
            return;
          }

          onChange(accelerator);
          setCapturing(false);
        }}
        title="Click, then press a hotkey. Backspace clears it."
      >
        {capturing ? "Press keys" : displayHotkey(value)}
      </button>
      {warning ? <small>{warning}</small> : null}
    </div>
  );
}

function GamepadCapture({
  value,
  warning,
  captureKey,
  activeCaptureKey,
  onCapture,
  onClear,
}: {
  value: string;
  warning?: string;
  captureKey: string;
  activeCaptureKey: string;
  onCapture: (key: string) => void;
  onClear: () => void;
}) {
  const capturing = activeCaptureKey === captureKey;

  return (
    <div className="hotkey-capture">
      <button
        type="button"
        className={`hotkey-button ${capturing ? "is-capturing" : ""} ${warning ? "has-warning" : ""}`}
        onClick={() => onCapture(captureKey)}
        onBlur={() => {
          if (capturing) {
            onCapture("");
          }
        }}
        title="Click, then press a controller button."
      >
        {capturing ? "Press pad" : formatGamepadButton(value)}
      </button>
      <button type="button" className="clear-binding-button" onClick={onClear} title="Clear controller button">
        Clear
      </button>
      {warning ? <small>{warning}</small> : null}
    </div>
  );
}

function SupplyTile({
  supply,
  locked,
  onAdjust,
  onReset,
}: {
  supply: SupplyTracker;
  locked: boolean;
  onAdjust: (id: string, delta: number) => void;
  onReset: (id: string) => void;
}) {
  const displayCount = getDisplayCount(supply);
  const modeLabel = supply.mode === "remaining" ? "left" : "used";
  const hasCustomImage = Boolean(supply.iconImage);

  return (
    <article className="supply-tile">
      <button
        type="button"
        className="supply-hit-button"
        onClick={() => onAdjust(supply.id, 1)}
        disabled={locked}
        title={locked ? supply.name : `Add one ${supply.name}`}
      >
        <span className={`supply-icon ${hasCustomImage ? "has-custom-image" : ""}`}>
          {hasCustomImage ? (
            <img src={supply.iconImage} alt="" aria-hidden="true" style={getSupplyIconImageStyle(supply)} />
          ) : (
            supply.icon || supply.name.slice(0, 2).toUpperCase()
          )}
        </span>
        <span className="supply-name-block">
          <strong>{supply.name}</strong>
          {supply.category ? <small>{supply.category}</small> : null}
        </span>
        <span className="supply-count">
          <b>{displayCount.toLocaleString()}</b>
          <small>{modeLabel}</small>
        </span>
      </button>
      {!locked ? (
        <div className="supply-tile-actions">
          <button type="button" onClick={() => onAdjust(supply.id, -1)} title="Subtract one">
            <Minus size={14} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => onAdjust(supply.id, 1)} title="Add one">
            <Plus size={14} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => onReset(supply.id)} title="Reset item">
            <RotateCcw size={14} aria-hidden="true" />
          </button>
        </div>
      ) : null}
      <div className="supply-hotkey-strip">
        {supply.hotkey ? <kbd>{supply.hotkey}</kbd> : <span>No hotkey</span>}
        {supply.decrementHotkey ? <kbd>- {supply.decrementHotkey}</kbd> : null}
        {supply.gamepadButton ? <kbd>Pad {formatGamepadButton(supply.gamepadButton)}</kbd> : null}
        {supply.decrementGamepadButton ? (
          <kbd>- Pad {formatGamepadButton(supply.decrementGamepadButton)}</kbd>
        ) : null}
      </div>
    </article>
  );
}

function TrackerEditor({
  state,
  warnings,
  itemIconOptions,
  onUpdateSupply,
  onDeleteSupply,
  onMoveSupply,
  onSetHotkey,
  onSetGamepadButton,
  activeGamepadCaptureKey,
  onStartGamepadCapture,
  onNotice,
}: {
  state: SupplyOverlayState;
  warnings: Record<string, string>;
  itemIconOptions: SupplyItemIconOption[];
  onUpdateSupply: (id: string, changes: Partial<SupplyTracker>) => void;
  onDeleteSupply: (id: string) => void;
  onMoveSupply: (id: string, direction: -1 | 1) => void;
  onSetHotkey: (key: string, value: string) => void;
  onSetGamepadButton: (key: string, value: string) => void;
  activeGamepadCaptureKey: string;
  onStartGamepadCapture: (key: string) => void;
  onNotice: (message: string) => void;
}) {
  const sorted = sortSupplies(state.supplies);
  const itemIconGroups = useMemo(() => {
    const groups = new Map<string, SupplyItemIconOption[]>();
    for (const option of itemIconOptions) {
      const group = option.category || "Items";
      groups.set(group, [...(groups.get(group) ?? []), option]);
    }

    return [...groups.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([category, options]) => ({
        category,
        options: options.sort((left, right) => left.name.localeCompare(right.name)),
      }));
  }, [itemIconOptions]);

  const handleImageUpload = async (supply: SupplyTracker, file?: File) => {
    if (!file) {
      return;
    }

    try {
      const iconImage = await normalizeSupplyIconImage(file);
      onUpdateSupply(supply.id, {
        iconImage,
        iconImageFit: getSupplyImageFit(supply.iconImageFit),
        iconImagePositionX: getSupplyImagePosition(supply.iconImagePositionX),
        iconImagePositionY: getSupplyImagePosition(supply.iconImagePositionY),
      });
      onNotice(`${supply.name} image updated.`);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not use that image.");
    }
  };

  const handlePresetImageSelect = (supply: SupplyTracker, itemId: string) => {
    const option = itemIconOptions.find((item) => item.id === itemId);
    if (!option) {
      return;
    }

    onUpdateSupply(supply.id, {
      name: option.name,
      icon: option.icon.slice(0, 6),
      category: option.category,
      iconImage: option.image,
      iconImageFit: "contain",
      iconImagePositionX: 50,
      iconImagePositionY: 50,
    });
    onNotice(`${option.name} preset image applied.`);
  };

  return (
    <section className="overlay-panel tracker-editor" aria-label="Tracker editor">
      <div className="panel-grid-heading">
        <span>Item</span>
        <span>Hotkeys</span>
        <span>Count</span>
      </div>
      {sorted.map((supply, index) => (
        <article className={`tracker-row ${supply.hidden ? "is-hidden" : ""}`} key={supply.id}>
          <div className="tracker-order-actions">
            <button
              type="button"
              onClick={() => onMoveSupply(supply.id, -1)}
              disabled={index === 0}
              title="Move up"
            >
              <ChevronUp size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onMoveSupply(supply.id, 1)}
              disabled={index === sorted.length - 1}
              title="Move down"
            >
              <ChevronDown size={14} aria-hidden="true" />
            </button>
          </div>
          <label className="tracker-name-field">
            <span>Name</span>
            <input
              value={supply.name}
              onChange={(event) => onUpdateSupply(supply.id, { name: event.target.value })}
            />
          </label>
          <label className="tracker-icon-field">
            <span>Icon</span>
            <input
              value={supply.icon}
              maxLength={6}
              onChange={(event) => onUpdateSupply(supply.id, { icon: event.target.value })}
            />
          </label>
          <div className="tracker-image-field">
            <span>Image</span>
            <div className="tracker-image-controls">
              <label className="tracker-image-preset">
                <span>Preset</span>
                <select value="" onChange={(event) => handlePresetImageSelect(supply, event.target.value)}>
                  <option value="">
                    {itemIconOptions.length ? "Choose item image" : "No item images loaded"}
                  </option>
                  {itemIconGroups.map((group) => (
                    <optgroup key={group.category} label={group.category}>
                      {group.options.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              <label className="tracker-image-upload">
                <ImageIcon size={14} aria-hidden="true" />
                Upload
                <input
                  type="file"
                  accept="image/*"
                  onChange={(event) => {
                    void handleImageUpload(supply, event.target.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              {supply.iconImage ? (
                <>
                  <span className="tracker-image-preview" aria-hidden="true">
                    <img src={supply.iconImage} alt="" style={getSupplyIconImageStyle(supply)} />
                  </span>
                  <label className="tracker-image-fit-field">
                    <span>Fit</span>
                    <select
                      value={getSupplyImageFit(supply.iconImageFit)}
                      onChange={(event) =>
                        onUpdateSupply(supply.id, {
                          iconImageFit: event.target.value as SupplyIconImageFit,
                        })
                      }
                    >
                      <option value="contain">Fit</option>
                      <option value="cover">Crop</option>
                      <option value="stretch">Stretch</option>
                    </select>
                  </label>
                  <label className="tracker-image-range">
                    <span>X</span>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={getSupplyImagePosition(supply.iconImagePositionX)}
                      disabled={getSupplyImageFit(supply.iconImageFit) === "stretch"}
                      onChange={(event) =>
                        onUpdateSupply(supply.id, { iconImagePositionX: Number(event.target.value) })
                      }
                    />
                  </label>
                  <label className="tracker-image-range">
                    <span>Y</span>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={getSupplyImagePosition(supply.iconImagePositionY)}
                      disabled={getSupplyImageFit(supply.iconImageFit) === "stretch"}
                      onChange={(event) =>
                        onUpdateSupply(supply.id, { iconImagePositionY: Number(event.target.value) })
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="tracker-image-clear"
                    onClick={() => onUpdateSupply(supply.id, { iconImage: "" })}
                  >
                    Clear
                  </button>
                </>
              ) : null}
            </div>
          </div>
          <label className="tracker-category-field">
            <span>Category</span>
            <input
              value={supply.category}
              placeholder="Balls, route, PP"
              onChange={(event) => onUpdateSupply(supply.id, { category: event.target.value })}
            />
          </label>
          <label className="tracker-mode-field">
            <span>Mode</span>
            <select
              value={supply.mode}
              onChange={(event) =>
                onUpdateSupply(supply.id, {
                  mode: event.target.value === "remaining" ? "remaining" : "used",
                })
              }
            >
              <option value="used">Used</option>
              <option value="remaining">Remaining</option>
            </select>
          </label>
          <label className="tracker-start-field">
            <span>Start</span>
            <input
              inputMode="numeric"
              value={supply.startingAmount}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) =>
                onUpdateSupply(supply.id, { startingAmount: clampCount(event.target.value) })
              }
            />
          </label>
          <label className="tracker-count-field">
            <span>Used</span>
            <input
              inputMode="numeric"
              value={supply.count}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => onUpdateSupply(supply.id, { count: clampCount(event.target.value) })}
            />
          </label>
          <div className="tracker-hotkey-fields">
            <label>
              <span>Add</span>
              <HotkeyCapture
                value={supply.hotkey}
                warning={warnings[`item:${supply.id}:increment`]}
                onChange={(value) => onSetHotkey(`item:${supply.id}:increment`, value)}
              />
            </label>
            <label>
              <span>Subtract</span>
              <HotkeyCapture
                value={supply.decrementHotkey}
                warning={warnings[`item:${supply.id}:decrement`]}
                onChange={(value) => onSetHotkey(`item:${supply.id}:decrement`, value)}
              />
            </label>
            <label>
              <span>Pad Add</span>
              <GamepadCapture
                value={supply.gamepadButton}
                warning={warnings[`item:${supply.id}:gamepad-increment`]}
                captureKey={`item:${supply.id}:gamepad-increment`}
                activeCaptureKey={activeGamepadCaptureKey}
                onCapture={onStartGamepadCapture}
                onClear={() => onSetGamepadButton(`item:${supply.id}:gamepad-increment`, "")}
              />
            </label>
            <label>
              <span>Pad Subtract</span>
              <GamepadCapture
                value={supply.decrementGamepadButton}
                warning={warnings[`item:${supply.id}:gamepad-decrement`]}
                captureKey={`item:${supply.id}:gamepad-decrement`}
                activeCaptureKey={activeGamepadCaptureKey}
                onCapture={onStartGamepadCapture}
                onClear={() => onSetGamepadButton(`item:${supply.id}:gamepad-decrement`, "")}
              />
            </label>
          </div>
          <div className="tracker-row-actions">
            <button
              type="button"
              onClick={() => onUpdateSupply(supply.id, { hidden: !supply.hidden })}
              title={supply.hidden ? "Show item" : "Hide item"}
            >
              {supply.hidden ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}
            </button>
            <button type="button" onClick={() => onUpdateSupply(supply.id, { count: 0 })} title="Reset item">
              <RotateCcw size={15} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => onDeleteSupply(supply.id)} title="Delete item">
              <Trash2 size={15} aria-hidden="true" />
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}

function HotkeySettings({
  state,
  warnings,
  onSetGlobalHotkey,
  onUpdateOverlay,
}: {
  state: SupplyOverlayState;
  warnings: Record<string, string>;
  onSetGlobalHotkey: (key: keyof OverlayShortcuts, value: string) => void;
  onUpdateOverlay: (changes: Partial<SupplyOverlayState["overlay"]>) => void;
}) {
  const [testKey, setTestKey] = useState<keyof OverlayShortcuts>("toggleOverlay");
  const [testMessage, setTestMessage] = useState("");
  const [testing, setTesting] = useState(false);
  const testShortcut = window.supplyOverlay?.testShortcut;
  return (
    <section className="overlay-panel hotkey-settings" aria-label="Hotkey settings">
      <label className="toggle-row">
        <input
          type="checkbox"
          checked={state.overlay.gamepadEnabled}
          onChange={(event) => onUpdateOverlay({ gamepadEnabled: event.target.checked })}
        />
        <span>Controller mode</span>
      </label>
      <label>
        <span>Show / hide overlay</span>
        <HotkeyCapture
          value={state.overlay.shortcuts.toggleOverlay}
          warning={warnings["global:toggleOverlay"]}
          onChange={(value) => onSetGlobalHotkey("toggleOverlay", value)}
        />
      </label>
      <label>
        <span>Reset session</span>
        <HotkeyCapture
          value={state.overlay.shortcuts.resetSession}
          warning={warnings["global:resetSession"]}
          onChange={(value) => onSetGlobalHotkey("resetSession", value)}
        />
      </label>
      <label>
        <span>Copy overlay screenshot</span>
        <HotkeyCapture
          value={state.overlay.shortcuts.captureScreenshot}
          warning={warnings["global:captureScreenshot"]}
          onChange={(value) => onSetGlobalHotkey("captureScreenshot", value)}
        />
      </label>
      {testShortcut && <div className="overlay-shortcut-test">
        <label>Shortcut to test<select value={testKey} disabled={testing} onChange={event => { setTestKey(event.target.value as keyof OverlayShortcuts); setTestMessage(""); }}>
          <option value="toggleOverlay">Show / hide overlay</option>
          <option value="resetSession">Reset session</option>
          <option value="captureScreenshot">Copy overlay screenshot</option>
        </select></label>
        <button type="button" disabled={testing || !state.overlay.shortcuts[testKey] || Boolean(warnings[`global:${testKey}`])} onClick={async () => {
          setTesting(true);
          setTestMessage(`Press ${state.overlay.shortcuts[testKey]} within 8 seconds. The shortcut action is paused during the test.`);
          try {
            const result = await testShortcut(testKey);
            setTestMessage(result === "received" ? "Shortcut received." : result === "timeout" ? "No shortcut received. Try again." : "Shortcut test is unavailable.");
          } catch { setTestMessage("Could not start the shortcut test."); }
          finally { setTesting(false); }
        }}>Test shortcut</button>
        <p role="status">{testMessage}</p>
      </div>}
    </section>
  );
}


function OverlayAudioSettings({
  state,
  audioSettings,
  onUpdateOverlay,
  onUpdateAudio,
  onNotice,
}: {
  state: SupplyOverlayState;
  audioSettings: InterfaceAudioSettings;
  onUpdateOverlay: (changes: Partial<SupplyOverlayState["overlay"]>) => void;
  onUpdateAudio: (changes: Partial<InterfaceAudioSettings>) => void;
  onNotice: (message: string) => void;
}) {
  const updateEventAlertSound = async (kind: OverlayEventAlertKind, file: File | undefined) => {
    if (!file) return;
    try {
      const soundDataUrl = await normalizeOverlayAlertSound(file);
      if (kind === "swarms") {
        onUpdateOverlay({ swarmAlertSoundDataUrl: soundDataUrl, swarmAlertSoundName: file.name });
      } else if (kind === "roamerReset") {
        onUpdateOverlay({ roamerResetAlertSoundDataUrl: soundDataUrl, roamerResetAlertSoundName: file.name });
      } else {
        onUpdateOverlay({ alphaAlertSoundDataUrl: soundDataUrl, alphaAlertSoundName: file.name });
      }
      onNotice("Event alert sound updated.");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not use that alert sound.");
    }
  };

  const clearEventAlertSound = (kind: OverlayEventAlertKind) => {
    if (kind === "swarms") {
      onUpdateOverlay({ swarmAlertSoundDataUrl: "", swarmAlertSoundName: "" });
    } else if (kind === "roamerReset") {
      onUpdateOverlay({ roamerResetAlertSoundDataUrl: "", roamerResetAlertSoundName: "" });
    } else {
      onUpdateOverlay({ alphaAlertSoundDataUrl: "", alphaAlertSoundName: "" });
    }
  };

  const eventSounds: Array<{
    kind: OverlayEventAlertKind;
    label: string;
    description: string;
    soundName: string;
    hasCustomSound: boolean;
  }> = [
    { kind: "alpha", label: "Alpha", description: "Rising alert", soundName: state.overlay.alphaAlertSoundName, hasCustomSound: Boolean(state.overlay.alphaAlertSoundDataUrl) },
    { kind: "swarms", label: "Swarm", description: "Quick triple alert", soundName: state.overlay.swarmAlertSoundName, hasCustomSound: Boolean(state.overlay.swarmAlertSoundDataUrl) },
    { kind: "roamerReset", label: "Roamer reset", description: "Rotation bell", soundName: state.overlay.roamerResetAlertSoundName, hasCustomSound: Boolean(state.overlay.roamerResetAlertSoundDataUrl) },
  ];

  return (
    <section className="overlay-panel appearance-settings overlay-audio-settings" aria-label="Sound and alert settings">
      <div className="overlay-settings-section-heading"><strong>Interface sounds</strong><small>Controls used by the overlay itself.</small></div>
      <label className="toggle-row"><input type="checkbox" checked={audioSettings.interfaceSoundsEnabled} onChange={(event) => onUpdateAudio({ interfaceSoundsEnabled: event.target.checked })} /><span>Interface sounds</span></label>
      <label><span>Interface volume</span><input type="range" min={0} max={100} value={audioSettings.interfaceVolume} onChange={(event) => onUpdateAudio({ interfaceVolume: Number(event.target.value) })} /></label>
      <label>
        <span>Interface sound</span>
        <select value={audioSettings.interfaceSoundPreset} disabled={!audioSettings.interfaceSoundsEnabled} onChange={(event) => onUpdateAudio({ interfaceSoundPreset: event.target.value === "crystal" || event.target.value === "soft" || event.target.value === "arcade" || event.target.value === "glass" ? event.target.value : "dex" })}>
          <option value="dex">Dex</option><option value="crystal">Crystal</option><option value="soft">Soft</option><option value="arcade">Arcade</option><option value="glass">Glass</option>
        </select>
      </label>
      <div className="overlay-settings-section-heading"><strong>Live event sound alerts</strong><small>Use a different built-in or uploaded sound for each event.</small></div>
      <label className="toggle-row"><input type="checkbox" checked={state.overlay.alphaAlertEnabled} onChange={(event) => onUpdateOverlay({ alphaAlertEnabled: event.target.checked })} /><span>Live event alert sound</span></label>
      <div className="event-sound-grid">
        {eventSounds.map((sound) => (
          <article className="event-sound-card" key={sound.kind} data-event-sound={sound.kind}>
            <header><strong>{sound.label}</strong><small>{sound.description}</small></header>
            <label><span>Volume · {state.overlay.eventAlertVolumes[sound.kind] ?? state.overlay.alphaAlertVolume}%</span><input aria-label={`${sound.label} alert volume`} type="range" min={0} max={100} value={state.overlay.eventAlertVolumes[sound.kind] ?? state.overlay.alphaAlertVolume} onChange={event => onUpdateOverlay({ eventAlertVolumes: { ...state.overlay.eventAlertVolumes, [sound.kind]: Number(event.target.value) } })} /></label>
            <label className="appearance-file-field">
              <span>Custom sound</span>
              <input
                type="file"
                aria-label={`${sound.label} custom alert sound`}
                accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/webm,audio/aac,audio/mp4"
                onChange={(event) => { void updateEventAlertSound(sound.kind, event.target.files?.[0]); event.currentTarget.value = ""; }}
              />
            </label>
            <div className="appearance-action-stack">
              <span>{sound.soundName || "Built-in tone"}</span>
              <button type="button" aria-label={`Test ${sound.label} alert sound`} onClick={() => playEventAlertSound(state.overlay, sound.kind, true)}>Test</button>
              {sound.hasCustomSound ? <button type="button" onClick={() => clearEventAlertSound(sound.kind)}>Clear upload</button> : null}
            </div>
          </article>
        ))}
      </div>
      <button type="button" onClick={() => { onUpdateOverlay({ alphaAlertEnabled: false, alphaAlertVolume: 50, eventAlertVolumes: {}, alphaAlertSoundName: "", alphaAlertSoundDataUrl: "", swarmAlertSoundName: "", swarmAlertSoundDataUrl: "",   roamerResetAlertSoundName: "", roamerResetAlertSoundDataUrl: "" }); onUpdateAudio(defaultAudioSettings); onNotice("Overlay sounds reset."); }}>Reset sounds</button>
    </section>
  );
}

function PresetSettings({
  state,
  presetName,
  selectedPresetId,
  onPresetNameChange,
  onSelectedPresetChange,
  onSavePreset,
  onLoadPreset,
  onDeletePreset,
}: {
  state: SupplyOverlayState;
  presetName: string;
  selectedPresetId: string;
  onPresetNameChange: (value: string) => void;
  onSelectedPresetChange: (value: string) => void;
  onSavePreset: () => void;
  onLoadPreset: () => void;
  onDeletePreset: () => void;
}) {
  return (
    <section className="overlay-panel preset-settings" aria-label="Preset settings">
      <label>
        <span>Preset name</span>
        <input
          value={presetName}
          placeholder="Catching route, payday, berry run"
          onChange={(event) => onPresetNameChange(event.target.value)}
        />
      </label>
      <button type="button" onClick={onSavePreset}>
        <Save size={15} aria-hidden="true" />
        Save
      </button>
      <label>
        <span>Load preset</span>
        <select value={selectedPresetId} onChange={(event) => onSelectedPresetChange(event.target.value)}>
          <option value="">Choose preset</option>
          {state.presets.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={onLoadPreset} disabled={!selectedPresetId}>
        <FolderOpen size={15} aria-hidden="true" />
        Load
      </button>
      <button type="button" onClick={onDeletePreset} disabled={!selectedPresetId}>
        <Trash2 size={15} aria-hidden="true" />
        Delete
      </button>
    </section>
  );
}

export function SupplyOverlayApp() {
  const [state, setState] = useState<SupplyOverlayState | null>(null);
  useVisionLanguage(Boolean(state));
  const [saveStatus, setSaveStatus] = useState('Settings ready');
  useNynxMaterialLight(state?.overlay.visualStyle === "nynx" && state.overlay.interfaceEffects);
  const [notice, setNotice] = useState("");
  const [settingsSearch, setSettingsSearch] = useState("");
  const [overlayActionNotice, setOverlayActionNotice] = useState("");
  const [presetName, setPresetName] = useState("");
  const [selectedPresetId, setSelectedPresetId] = useState("");
  const [activeGamepadCaptureKey, setActiveGamepadCaptureKey] = useState("");
  const [audioSettings, setAudioSettings] = useState<InterfaceAudioSettings>(readInterfaceAudioSettings);
  const [itemIconOptions, setItemIconOptions] = useState<SupplyItemIconOption[]>([]);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  
  const [tool,setTool]=useState<"items"|"encounters"|null>(null);
  const [isHazardsOpen, setIsHazardsOpen] = useState(false);
  const [quickAddDraft, setQuickAddDraft] = useState<QuickAddDraft>(() => defaultQuickAddDraft());
  const timeAlertNotice = usePokeMmoTimeAlerts();
  const stateRef = useRef<SupplyOverlayState | null>(null);
  const pendingStateSaveRef = useRef<SupplyOverlayState | null>(null);
  const pendingBaseStateRef = useRef<SupplyOverlayState | null>(null);
  const stateSaveTimerRef = useRef<number | null>(null);
  const stateSaveGenerationRef = useRef(0);
  const stateSavesInFlightRef = useRef(0);
  const pressedGamepadButtonsRef = useRef(new Set<string>());
  const activeGamepadCaptureKeyRef = useRef("");

  const previewPreset = new URLSearchParams(location.search).get("presetPreview");
  const previewColors = useMemo(() => {
    try { return normalizeInterfaceColors(JSON.parse(new URLSearchParams(location.search).get("previewColors") ?? "{}")); }
    catch { return normalizeInterfaceColors(null); }
  }, []);
  const api = previewPreset ? undefined : window.supplyOverlay;
  usePresetPreviewUpdates(Boolean(previewPreset && state), ({ colors, effects, eyeMotion, transparentBackground, preset }) => setState(current => {
    if (!current) return current;
    const next = { ...current, overlay: { ...current.overlay, interfaceColors: colors, interfaceEffects: effects, eyeMotion, transparentBackground, visualStyle:(isStandaloneVision() ? visionPreset : normalizeInterfacePreset)(preset??previewPreset) } };
    stateRef.current = next;
    return next;
  }));
  const panel = state?.overlay.managerPanel ?? "trackers";
  const [searchVisit, setSearchVisit] = useState(0);
  const managerContent = useRef<HTMLDivElement>(null);
  useEffect(() => { managerContent.current?.scrollTo({ top: 0 }); }, [panel]);
  const visionBuild = typeof __VISION_EYE_TEST__ !== "undefined" && __VISION_EYE_TEST__;
  const optic = visionBuild && new URLSearchParams(location.search).get("manager")!=="1";
  useEffect(() => {
    if (!optic || !api?.resizeEye) return;
    const resize = (e:KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || !["-", "=", "+", "0"].includes(e.key)) return;
      e.preventDefault();
      void api.resizeEye?.(e.key === "0" ? 0 : e.key === "-" ? -1 : 1);
    };
    window.addEventListener("keydown",resize);
    return () => window.removeEventListener("keydown",resize);
  }, [api,optic]);
  const showSwarm = useSwarmVisibility(state?.overlay.hiddenSwarmTiers);
  const activeHudViews = state?.overlay.hudViews ?? [];
  const spriteStyle = state?.overlay.spriteStyle ?? "gen5";
  const isHudDashboardView = activeHudViews.length > 0;
  const activeHudPanelKey = HUD_VIEW_ORDER.filter((view) => activeHudViews.includes(view)).join("-");
  
  const [shape,setShape] = useState<"eye"|"square"|"rectangle">("eye");
  useEffect(()=>{
    if(optic && api?.resizeEye) void api.resizeEye("current").then(value=>setShape(value || "eye"));
  },[optic,api]);
  const changeShape = () => {
    const next = shape==="eye" ? "square" : shape==="square" ? "rectangle" : "eye";
    setShape(next);
    void api?.resizeEye?.(next);
  };
  const startStretch = (e:React.PointerEvent<HTMLButtonElement>) => {
    const grip=e.currentTarget;
    grip.setPointerCapture(e.pointerId);
    const x=e.screenX, y=e.screenY, w=innerWidth, h=innerHeight;
    let frame=0, busy=false;
    let pending: {width:number;height:number} | undefined;
    // Backpressure: send only the latest pointer position while Windows
    // handles the previous size. Never drop the last move on release.
    const schedule=()=>{
      if (!busy && !frame && pending) frame=requestAnimationFrame(send);
    };
    const send=async()=>{
      frame=0;
      if (!pending || !grip.isConnected) return;
      const size=pending;
      pending=undefined;
      busy=true;
      try { await api?.resizeEye?.(size); }
      catch { setNotice("Could not resize the overlay."); }
      finally { busy=false; schedule(); }
    };
    grip.onpointermove=move=>{
      pending={width:w+move.screenX-x,height:h+move.screenY-y};
      schedule();
    };
    grip.onlostpointercapture=()=>{grip.onpointermove=null;grip.onlostpointercapture=null};
  };
  const [rates, setRates] = useState(false);

  const activeHudLayout = activeHudPanelKey as TrackerHudLayoutId;
  const forms = {eye:"Iris",square:"Core",rectangle:"Panorama"};
  const hasHudView = (view: HudView) => activeHudViews.includes(view);
  const showTopButton = (button: OverlayTopButton) => state?.overlay.visibleTopButtons.includes(button) ?? true;
  const isManagerWindow = useMemo(() => {
    if (typeof window === "undefined") {
      return false;
    }

    return new URLSearchParams(window.location.search).get("manager") === "1";
  }, []);
  useEffect(()=>{document.title=isManagerWindow?"NYNX VISION Manager":"NYNX VISION";},[isManagerWindow]);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    activeGamepadCaptureKeyRef.current = activeGamepadCaptureKey;
  }, [activeGamepadCaptureKey]);

  const scheduleStateSave = useCallback((next: SupplyOverlayState, base: SupplyOverlayState) => {
    if (previewPreset) return;
    if (!api) {
      try { localStorage.setItem(LOCAL_STORAGE_KEY,JSON.stringify(next)); setSaveStatus('Saved on this device'); } catch { setSaveStatus('Save failed'); }
      return;
    }
    setSaveStatus('Unsaved changes');
    if (!pendingStateSaveRef.current) pendingBaseStateRef.current = base;
    pendingStateSaveRef.current = next;
    const generation = ++stateSaveGenerationRef.current;
    if (stateSaveTimerRef.current !== null) window.clearTimeout(stateSaveTimerRef.current);
    stateSaveTimerRef.current = window.setTimeout(() => {
      stateSaveTimerRef.current = null;
      const snapshot = pendingStateSaveRef.current;
      const baseState = pendingBaseStateRef.current;
      pendingStateSaveRef.current = null;
      if (!snapshot) return;
      stateSavesInFlightRef.current += 1;
      setSaveStatus('Saving...');
      void api.saveState(snapshot, baseState ?? undefined)
        .then((saved) => {
          if (generation !== stateSaveGenerationRef.current) return;
          setSaveStatus('Saved on this device');
          const normalized = normalizeOverlayState(saved);
          stateRef.current = normalized;
          setState(normalized);
        })
        .catch(() => {
          if (generation === stateSaveGenerationRef.current) setNotice("Could not save changes.");
          if (generation === stateSaveGenerationRef.current) setSaveStatus('Save failed');
        })
        .finally(() => {
          stateSavesInFlightRef.current = Math.max(0, stateSavesInFlightRef.current - 1);
          if (!pendingStateSaveRef.current && generation === stateSaveGenerationRef.current) void api.getState().then(latest => {
            if (!pendingStateSaveRef.current && generation === stateSaveGenerationRef.current) { const normalized = normalizeOverlayState(latest); stateRef.current = normalized; setState(normalized); }
          }).catch(() => undefined);
        });
    }, 140);
  }, [api]);

  useEffect(() => () => {
    if (stateSaveTimerRef.current !== null) window.clearTimeout(stateSaveTimerRef.current);
    const pending = pendingStateSaveRef.current;
    pendingStateSaveRef.current = null;
    if (pending && api) void api.saveState(pending, pendingBaseStateRef.current ?? undefined).catch(() => undefined);
  }, [api]);

  useEffect(() => {
    if (!api?.prepareMenuInteraction) {
      return;
    }

    const interactiveSelector = [
      "button",
      "input",
      "select",
      "textarea",
      "[contenteditable='true']",
      "[role='button']",
      "[role='combobox']",
      "[role='listbox']",
      "[role='option']",
      "[aria-haspopup]",
    ].join(",");
    const prepareForMenu = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      if (target.closest(interactiveSelector)) {
        api.prepareMenuInteraction();
      } else if (!isManagerWindow && event.type === "pointerdown") {
        api.finishMenuInteraction?.();
      }
    };

    window.addEventListener("pointerdown", prepareForMenu, true);
    window.addEventListener("focusin", prepareForMenu, true);
    return () => {
      window.removeEventListener("pointerdown", prepareForMenu, true);
      window.removeEventListener("focusin", prepareForMenu, true);
      if (!isManagerWindow) {
        api.finishMenuInteraction?.();
      }
    };
  }, [api, isManagerWindow]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      const loaded = api ? await api.getState() : loadPreviewState();
      if (active) {
        const normalized = normalizeOverlayState(previewPreset ? { ...loaded, overlay: { ...loaded.overlay, visualStyle: normalizeInterfacePreset(previewPreset), interfaceColors: previewColors, interfaceEffects: new URLSearchParams(location.search).get("previewEffects") !== "false", matchMainApp: false, hudViews: ["alpha", "swarms", "roamers"] } } : loaded);
        stateRef.current = normalized;
        setState(normalized);
      }
    };

    void load();
    const unsubscribe = api?.onState((nextState) => {
      if (pendingStateSaveRef.current || stateSavesInFlightRef.current > 0) return;
      const normalized = normalizeOverlayState(nextState);
      stateRef.current = normalized;
      setState(normalized);
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [api]);


  useEffect(() => {
    if (!overlayActionNotice) return;
    const timer = window.setTimeout(() => setOverlayActionNotice(""), 4500);
    return () => window.clearTimeout(timer);
  }, [overlayActionNotice]);

  useEffect(() => {
    let active = true;

    void fetch(SUPPLY_ITEM_CATALOG_URL, {
      cache: "force-cache",
      headers: { Accept: "application/json" },
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((catalog) => {
        if (active) {
          setItemIconOptions(normalizeSupplyItemCatalog(catalog));
        }
      })
      .catch(() => {
        if (active) {
          setItemIconOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => installInterfaceAudio(readInterfaceAudioSettings), []);

  useEffect(() => {
    try {
      window.localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(audioSettings));
    } catch {
      // Audio preferences are optional for the overlay.
    }
  }, [audioSettings]);

  const commit = useCallback(
    (updater: (current: SupplyOverlayState) => SupplyOverlayState) => {
      const current = stateRef.current;
      if (!current) return;
      const next = normalizeOverlayState(updater(current));
      stateRef.current = next;
      setState(next);
      scheduleStateSave(next, current);
    },
    [scheduleStateSave],
  );

  const setPanel = useCallback((nextPanel: Panel) => {
    commit((current) => ({
      ...current,
      overlay: {
        ...current.overlay,
        managerPanel: nextPanel,
      },
    }));
  }, [commit]);

  const setActiveHudViews = useCallback((nextViews: HudView[]) => {
    commit((current) => ({
      ...current,
      overlay: {
        ...current.overlay,
        hudViews: HUD_VIEW_ORDER.filter((view) => nextViews.includes(view)),
      },
    }));
  }, [commit]);

  const commitSpriteStyle = useCallback((nextStyle: SpriteStyle) => {
    saveSpriteStylePreference(nextStyle);
    commit((current) => ({
      ...current,
      overlay: {
        ...current.overlay,
        spriteStyle: nextStyle,
      },
    }));
  }, [commit]);

  const setSpriteStyle = commitSpriteStyle;

  const toggleHudView = useCallback((view: HudView) => {
    setActiveHudViews(
      activeHudViews.includes(view)
        ? activeHudViews.filter((entry) => entry !== view)
        : [...activeHudViews, view],
    );
    setIsQuickAddOpen(false);
  }, [activeHudViews, setActiveHudViews]);

  useEffect(() => {
    saveSpriteStylePreference(spriteStyle);
  }, [spriteStyle]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === SPRITE_STYLE_STORAGE_KEY) {
        commitSpriteStyle(event.newValue === "ani" ? "ani" : "gen5");
      }
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [commitSpriteStyle]);

  const applyRemoteState = useCallback((nextState: Promise<SupplyOverlayState>) => {
    void nextState.then(setState).catch(() => setNotice("Overlay action failed."));
  }, []);

  const warnings = useMemo(() => {
    if (!state) {
      return {};
    }

    return {
      ...getDuplicateWarnings(state),
      ...getGamepadDuplicateWarnings(state),
      ...state.shortcutWarnings,
    };
  }, [state]);

  const sortedSupplies = useMemo(() => (state ? sortSupplies(state.supplies) : []), [state]);
  const visibleSupplies = useMemo(
    () => sortedSupplies.filter((supply) => !supply.hidden),
    [sortedSupplies],
  );

  const totalUsed = visibleSupplies.reduce((sum, supply) => sum + supply.count, 0);

  const wallpaperRequest = useRef(0);
  const updateOverlay = (changes: Partial<SupplyOverlayState["overlay"]>) => {
    if ("wallpaperImage" in changes) wallpaperRequest.current++;
    commit((current) => ({
      ...current,
      overlay: {
        ...current.overlay,
        ...changes,
      },
    }));
  };

  useEffect(() => {
    if (isStandaloneVision() || !state?.overlay.matchMainApp) return;
    const sync = () => {
      if (!localStorage.getItem("pokemmo-wallpaper-settings-v1")) return;
      try {
        const changes = mainAppAppearanceChanges(localStorage);
        const current = stateRef.current;
        if (!current?.overlay.matchMainApp) return;
        const target = normalizeOverlayState({ ...current, overlay: { ...current.overlay, ...changes } });
        if (Object.keys(changes).every(key => JSON.stringify(current.overlay[key as keyof typeof current.overlay]) === JSON.stringify(target.overlay[key as keyof typeof target.overlay]))) return;
        commit(previous => ({ ...previous, overlay: { ...previous.overlay, ...changes } }));
      } catch { /* Keep the last valid appearance if saved preferences are unavailable. */ }
    };
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(MAIN_DISPLAY_CHANGED, sync);
    return () => { window.removeEventListener("storage", sync); window.removeEventListener(MAIN_DISPLAY_CHANGED, sync); };
  }, [state?.overlay.matchMainApp, commit]);

  const settingsSnapshot = useMemo(() => {
    if (!state) return null;
    const { managerPanel: _panel, ...overlay } = state.overlay;
    return { overlay, audioSettings };
  }, [state?.overlay, audioSettings]);
  const settingsHistory = useSettingsHistory(settingsSnapshot, previous => {
    if (!previous) return;
    updateOverlay(previous.overlay);
    setAudioSettings(previous.audioSettings);
  });
  const historyStarted = useRef(false);
  useEffect(() => {
    if (isManagerWindow && settingsSnapshot && !historyStarted.current) {
      historyStarted.current = true;
      settingsHistory.begin();
    }
  }, [isManagerWindow, settingsSnapshot, settingsHistory]);

  const updateOverlayWallpaper = async (file: File | undefined) => {
    if (!file) return;

    try {
      const request = ++wallpaperRequest.current;
      const desktopSaver = window.pokemmoDesktop?.saveWallpaperImage;
      const wallpaperImage = await normalizeOverlayWallpaper(file,desktopSaver);
      if (request !== wallpaperRequest.current) return;
      updateOverlay({ wallpaperImage, transparentBackground:false });
      setNotice("Wallpaper updated.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not load wallpaper.");
    }
  };

  const updateSupply = (id: string, changes: Partial<SupplyTracker>) => {
    commit((current) => ({
      ...current,
      supplies: current.supplies.map((supply) =>
        supply.id === id
          ? {
              ...supply,
              ...changes,
            }
          : supply,
      ),
    }));
  };

  const deleteSupply = (id: string) => {
    commit((current) => ({
      ...current,
      supplies: current.supplies.filter((supply) => supply.id !== id),
    }));
  };

  const moveSupply = (id: string, direction: -1 | 1) => {
    commit((current) => {
      const supplies = sortSupplies(current.supplies);
      const index = supplies.findIndex((supply) => supply.id === id);
      const swapIndex = index + direction;
      if (index < 0 || swapIndex < 0 || swapIndex >= supplies.length) {
        return current;
      }

      const currentOrder = supplies[index].order;
      supplies[index] = {
        ...supplies[index],
        order: supplies[swapIndex].order,
      };
      supplies[swapIndex] = {
        ...supplies[swapIndex],
        order: currentOrder,
      };

      return {
        ...current,
        supplies,
      };
    });
  };

  const addSupply = () => {
    if (!visionBuild) setActiveHudViews([]);
    setPanel("trackers");
    commit((current) => ({
      ...current,
      supplies: [
        ...current.supplies,
        createSupply(Math.max(-1, ...current.supplies.map((supply) => supply.order)) + 1),
      ],
    }));
  };

  const addQuickSupply = () => {
    if (!state) {
      return;
    }

    const order = Math.max(-1, ...state.supplies.map((supply) => supply.order)) + 1;
    const nextSupply = {
      ...createSupply(order),
      name: quickAddDraft.name.trim() || "New Supply",
      icon: (quickAddDraft.icon.trim() || "IT").slice(0, 6),
      category: quickAddDraft.category.trim(),
      hotkey: quickAddDraft.hotkey.trim(),
    };
    const owner = findAcceleratorOwner(state, nextSupply.hotkey, `item:${nextSupply.id}:increment`);

    if (owner && nextSupply.hotkey) {
      setNotice(`That hotkey is already used by ${owner}.`);
      return;
    }

    commit((current) => ({
      ...current,
      supplies: [...current.supplies, nextSupply],
    }));
    setActiveHudViews([]);
    setPanel("trackers");
    setIsQuickAddOpen(false);
    setQuickAddDraft(defaultQuickAddDraft());
    setNotice(`${nextSupply.name} added.`);
  };

  const adjustSupply = (id: string, delta: number) => {
    if (api) {
      applyRemoteState(api.adjustSupply(id, delta));
      return;
    }

    commit((current) => ({
      ...current,
      supplies: current.supplies.map((supply) =>
        supply.id === id
          ? {
              ...supply,
              count: Math.max(0, supply.count + delta),
            }
          : supply,
      ),
    }));
  };

  const resetSupply = (id: string) => {
    if (api) {
      applyRemoteState(api.resetSupply(id));
      return;
    }

    updateSupply(id, { count: 0 });
  };

  const resetSession = () => {
    if (api) {
      applyRemoteState(api.resetSession());
      return;
    }

    commit((current) => ({
      ...current,
      session: {
        startedAt: Date.now(),
      },
      supplies: current.supplies.map((supply) => ({
        ...supply,
        count: 0,
      })),
    }));
  };

  const setLocked = (locked: boolean) => {
    if (api) {
      applyRemoteState(api.setLocked(locked));
      return;
    }

    updateOverlay({ locked });
  };

  const setGlobalHotkey = (key: keyof OverlayShortcuts, value: string) => {
    if (!state) {
      return;
    }

    const owner = findAcceleratorOwner(state, value, `global:${key}`);
    if (owner && value) {
      setNotice(`That hotkey is already used by ${owner}.`);
      return;
    }

    setNotice("");
    commit((current) => ({
      ...current,
      overlay: {
        ...current.overlay,
        shortcuts: {
          ...current.overlay.shortcuts,
          [key]: value,
        },
      },
    }));
  };

  const setSupplyHotkey = (key: string, value: string) => {
    if (!state) {
      return;
    }

    const owner = findAcceleratorOwner(state, value, key);
    if (owner && value) {
      setNotice(`That hotkey is already used by ${owner}.`);
      return;
    }

    setNotice("");
    const [, supplyId, direction] = key.split(":");
    updateSupply(supplyId, direction === "decrement" ? { decrementHotkey: value } : { hotkey: value });
  };

  const setSupplyGamepadButton = (key: string, value: string) => {
    const current = stateRef.current;
    if (!current) {
      return;
    }

    const owner = findGamepadButtonOwner(current, value, key);
    if (owner && value) {
      setNotice(`That controller button is already used by ${owner}.`);
      return;
    }

    setNotice("");
    const [, supplyId, direction] = key.split(":");
    if (value) {
      updateOverlay({ gamepadEnabled: true });
    }
    updateSupply(
      supplyId,
      direction === "gamepad-decrement"
        ? { decrementGamepadButton: value }
        : { gamepadButton: value },
    );
  };

  const startGamepadCapture = (key: string) => {
    if (activeGamepadCaptureKey === key) key = "";
    activeGamepadCaptureKeyRef.current=key;
    setActiveGamepadCaptureKey(key);
    void api?.setGamepadCapture(key);
  };

  useEffect(() => {
    if (visionBuild && !isManagerWindow) return;
    const unsubscribe = api?.onGamepadCaptured(({ key, button }) => {
      if (visionBuild && key!==activeGamepadCaptureKeyRef.current) return;
      if (!key || !button) {
        return;
      }

      setSupplyGamepadButton(key, button);
      setActiveGamepadCaptureKey("");
      void api.setGamepadCapture("");
    });

    return () => unsubscribe?.();
  }, [api]);

  const shouldPollBrowserGamepads = Boolean(
    (activeGamepadCaptureKey && !api)
    || (!api && !previewPreset && state && (
      state.overlay.gamepadEnabled
      || !visionBuild && state.supplies.some((supply) => supply.gamepadButton || supply.decrementGamepadButton)
    )),
  );

  useEffect(() => {
    if (!shouldPollBrowserGamepads) {
      pressedGamepadButtonsRef.current.clear();
      return;
    }

    const pollGamepads = () => {
      const gamepads = navigator.getGamepads?.() ?? [];
      const pressedNow = new Set<string>();

      for (const gamepad of gamepads) {
        if (!gamepad) {
          continue;
        }

        gamepad.buttons.forEach((button, index) => {
          if (!button.pressed && button.value < 0.55) {
            return;
          }

          const value = gamepadButtonValue(index);
          pressedNow.add(value);

          if (pressedGamepadButtonsRef.current.has(value)) {
            return;
          }

          const captureKey = activeGamepadCaptureKeyRef.current;
          if (captureKey) {
            setSupplyGamepadButton(captureKey, value);
            setActiveGamepadCaptureKey("");
            void api?.setGamepadCapture("");
            return;
          }

          if (api) {
            return;
          }

          const current = stateRef.current;
          const hasGamepadBindings = current?.supplies.some(
            (supply) => supply.gamepadButton || supply.decrementGamepadButton,
          );
          if (!current || (!current.overlay.gamepadEnabled && (visionBuild || !hasGamepadBindings))) {
            return;
          }

          const incrementSupply = current.supplies.find(
            (supply) => !supply.hidden && supply.gamepadButton === value,
          );
          if (incrementSupply) {
            updateSupply(incrementSupply.id, {
              count: Math.max(0, incrementSupply.count + 1),
            });
            return;
          }

          const decrementSupply = current.supplies.find(
            (supply) => !supply.hidden && supply.decrementGamepadButton === value,
          );
          if (decrementSupply) {
            updateSupply(decrementSupply.id, {
              count: Math.max(0, decrementSupply.count - 1),
            });
          }
        });
      }

      pressedGamepadButtonsRef.current = pressedNow;
    };

    const timer = window.setInterval(pollGamepads, 80);
    window.addEventListener("gamepadconnected", pollGamepads);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("gamepadconnected", pollGamepads);
    };
  }, [api, applyRemoteState, shouldPollBrowserGamepads]);

  useEffect(()=>{
    if(!tool)return;
    const close=(e:KeyboardEvent)=>{if(e.key==="Escape")setTool(null)};
    window.addEventListener("keydown",close);
    return ()=>window.removeEventListener("keydown",close);
  },[tool]);
  const openManagerWindow = () => {
    setIsHazardsOpen(false);
    setIsQuickAddOpen(false);
    if (api?.openSettings) {
      void api.openSettings().catch(() => setNotice("Could not open overlay manager."));
      return;
    }

    const managerUrl = new URL(window.location.href);
    managerUrl.searchParams.set("manager", "1");
    window.open(managerUrl.toString(), "pokemmo-overlay-manager", "width=1180,height=820");
  };

  const captureOverlayScreenshot = () => {
    if (!api?.captureScreenshot) {
      setOverlayActionNotice("Screenshots are available in the desktop overlay.");
      return;
    }
    void api.captureScreenshot()
      .then((result) => {
        setOverlayActionNotice(
          result.ok
            ? "Overlay screenshot copied to the clipboard."
            : result.error || "Could not copy the overlay screenshot.",
        );
      })
      .catch(() => setOverlayActionNotice("Could not copy the overlay screenshot."));
  };

  const savePreset = () => {
    if (!state) {
      return;
    }

    const name = presetName.trim();
    if (!name) {
      setNotice("Preset name is required.");
      return;
    }

    const nowTime = Date.now();
    const existing = state.presets.find((preset) => preset.id === selectedPresetId);
    const presetId = existing?.id ?? `preset-${nowTime}`;
    const nextPreset = {
      id: presetId,
      name,
      createdAt: existing?.createdAt ?? nowTime,
      updatedAt: nowTime,
      supplies: resetSupplyCounts(state.supplies),
    };

    commit((current) => ({
      ...current,
      presets: [
        nextPreset,
        ...current.presets.filter((preset) => preset.id !== presetId),
      ],
    }));
    setSelectedPresetId(presetId);
    setNotice("");
  };

  const loadPreset = () => {
    if (!state || !selectedPresetId) {
      return;
    }

    const preset = state.presets.find((item) => item.id === selectedPresetId);
    if (!preset) {
      setNotice("Choose a preset first.");
      return;
    }

    commit((current) => ({
      ...current,
      session: {
        startedAt: Date.now(),
      },
      supplies: resetSupplyCounts(preset.supplies),
    }));
    setPresetName(preset.name);
    setNotice("");
  };

  const deletePreset = () => {
    if (!selectedPresetId) {
      return;
    }

    commit((current) => ({
      ...current,
      presets: current.presets.filter((preset) => preset.id !== selectedPresetId),
    }));
    setSelectedPresetId("");
    setNotice("");
  };

  if (!state) {
    return <div className="supply-loading">Loading supply overlay</div>;
  }

  const element = irisType(state.overlay.visualStyle);
  const controlAccent=state.overlay.interfaceColors.accent || getInterfacePreset(state.overlay.visualStyle).accent;
  const buttonAccent=(key:OverlayButtonColorKey)=>state.overlay.buttonColors[key]||controlAccent;
  const buttonStyle=(key:OverlayButtonColorKey)=>({"--vision-button-accent":buttonAccent(key),"--vision-button-ink":readableText(buttonAccent(key))} as CSSProperties);
  const ordered = state.overlay.hudPanelOrder.filter(view=>hasHudView(view));
  const shellStyle = {
    "--stack-rows": ordered.map(view=>view==="swarms"?"minmax(0,1fr)":ordered.includes("swarms")?"auto":"minmax(0,1fr)").join(" "),
    "--vision-ui-size": state.overlay.buttonScale/85,
    "--vision-panel-ink": state.overlay.panelColor || "#080b12",
    "--vision-panel-alpha": state.overlay.panelOpacity/100,
    "--vision-text":state.overlay.textColor || "#f5f8ff",
    "--vision-muted":state.overlay.mutedTextColor || "#c7d1e4",
    "--vision-value":state.overlay.valueTextColor || state.overlay.textColor || "#f5f8ff",
    "--vision-heading":state.overlay.headingTextColor || controlAccent,
    "--vs-alpha":state.overlay.alphaHeadingColor || state.overlay.headingTextColor || controlAccent,
    "--vs-swarms":state.overlay.swarmHeadingColor || state.overlay.headingTextColor || "#68baff",
    "--vs-roamers":state.overlay.roamerHeadingColor || state.overlay.headingTextColor || "#ffa55b",
    "--vision-frame":state.overlay.accentColor || controlAccent,
    "--vision-outline":state.overlay.borderColor || "transparent",
    ...interfacePresetStyle(state.overlay.visualStyle, state.overlay.interfaceColors),
    "--console-accent": state.overlay.settingsAccentColor || controlAccent,
    "--console-base": state.overlay.settingsPanelColor || "#10131b",
    "--vision-emblem-accent": state.overlay.accentColor || controlAccent,
    "--vision-alpha-accent": buttonAccent("alpha"),
    "--vision-swarms-accent": buttonAccent("swarms"),
    "--vision-roamers-accent": buttonAccent("roamers"),
    "--overlay-opacity": `${state.overlay.opacity / 100}`,
    "--overlay-scale": state.overlay.scale / 100,
    "--tracker-content-scale": state.overlay.scale / 100,
    "--vision-requested-text": state.overlay.textScale / 100,
    "--overlay-text-scale": state.overlay.textScale / 100,
    "--vision-button-scale": state.overlay.buttonScale / 100,
    "--vision-key-count": state.overlay.visibleTopButtons.length + 2 + Number(showTopButton("sprite")),
    "--overlay-glow": state.overlay.glow / 100,
    "--overlay-brightness": state.overlay.brightness / 100,
    "--overlay-panel-blur": `${state.overlay.panelBlur ?? 1}px`,
    "--overlay-panel-alpha": `${state.overlay.panelOpacity}%`,
    "--overlay-panel-frost": "16%",
    ...(state.overlay.accentColor
      ? {
          "--overlay-frame-color": state.overlay.accentColor,
        }
      : {}),
    ...(state.overlay.borderColor
      ? {
          "--overlay-frame-border": state.overlay.borderColor,
        }
      : {}),
    ...(state.overlay.panelColor ? { "--overlay-panel-custom": state.overlay.panelColor } : {}),
    ...(isManagerWindow && state.overlay.settingsAccentColor ? {
      "--accent": state.overlay.settingsAccentColor,
      "--accent-2": state.overlay.settingsAccentColor,
      "--accent-line": state.overlay.settingsAccentColor,
    } : {}),
    ...(isManagerWindow && state.overlay.settingsPanelColor ? {
      "--panel": state.overlay.settingsPanelColor,
      "--panel-strong": state.overlay.settingsPanelColor,
      "--theme-bg-from": state.overlay.settingsPanelColor,
      "--theme-bg-to": state.overlay.settingsPanelColor,
    } : {}),
    ...(state.overlay.textColor
      ? {
          "--text": state.overlay.textColor,
        }
      : {}),
    ...(state.overlay.headingTextColor ? { "--overlay-heading-text": state.overlay.headingTextColor } : {}),
    ...(state.overlay.mutedTextColor ? { "--muted": state.overlay.mutedTextColor } : {}),
    ...(state.overlay.valueTextColor ? { "--overlay-value-text": state.overlay.valueTextColor } : {}),
    ...(state.overlay.alphaHeadingColor ? { "--alpha-heading-color": state.overlay.alphaHeadingColor } : {}),
    ...(state.overlay.swarmHeadingColor ? { "--swarm-heading-color": state.overlay.swarmHeadingColor } : {}),
    
    ...(state.overlay.roamerHeadingColor ? { "--roamer-heading-color": state.overlay.roamerHeadingColor } : {}),
    ...(state.overlay.itemHeadingColor ? { "--item-heading-color": state.overlay.itemHeadingColor } : {}),
    ...(state.overlay.wallpaperImage
      ? {
          "--overlay-wallpaper": `url(${JSON.stringify(state.overlay.wallpaperImage)})`,
          "--overlay-wallpaper-fit": state.overlay.wallpaperFit === "stretch" ? "100% 100%" : state.overlay.wallpaperFit,
        }
      : {}),
  } as CSSProperties;
  const activeWarnings = Object.entries(warnings)
    .filter(([key]) => (panel === "trackers" ? key.startsWith("item:") : panel === "hotkeys" ? key.startsWith("global:") : false))
    .map(([, warning]) => warning)
    .filter(Boolean);

  return (
    <EventParticlesEnabled.Provider value={state.overlay.tierParticlesEnabled && state.overlay.alphaTierEffectsEnabled}>
    <PremiumVfxContext.Provider value={state.overlay.premiumVfx}><VisualEffectsRoot settings={state.overlay.visualEffects} paletteKey={`${state.overlay.visualStyle}:${JSON.stringify(state.overlay.interfaceColors)}`} navigationKey={panel} headerClearance={isManagerWindow ? 0 : 42 * state.overlay.scale / 100}><main
      className={`supply-shell theme-${state.overlay.theme} style-${getInterfacePreset(state.overlay.visualStyle).overlayStyle || state.overlay.visualStyle} ${state.overlay.locked ? "is-locked" : ""} ${
        state.overlay.compact ? "is-compact" : ""
      } ${!isManagerWindow && isHudDashboardView ? "is-hud-dashboard-view" : ""} ${
        !isManagerWindow && hasHudView("alpha") ? "has-alpha-view" : ""
      } ${!isManagerWindow && hasHudView("swarms") ? "has-swarms-view" : ""} ${
        !isManagerWindow && hasHudView("roamers") ? "has-roamers-view" : ""
      } ${!isManagerWindow && isHudDashboardView ? `has-${activeHudViews.length}-hud-panels` : ""} ${
        isManagerWindow ? "is-manager-window" : ""
      } ${!visionBuild && state.overlay.wallpaperImage ? "has-wallpaper" : ""} ${state.overlay.panelColor ? "has-custom-panel-color" : ""}`}
      data-hud-panel-count={!isManagerWindow && isHudDashboardView ? activeHudViews.length : undefined}
      data-hud-panels={!isManagerWindow && isHudDashboardView ? activeHudPanelKey : undefined}
      data-hud-layout={!isManagerWindow && isHudDashboardView ? activeHudLayout : undefined}
      data-sprite-style={spriteStyle}
      data-visual-style={state.overlay.visualStyle}
      data-clear-panels={state.overlay.panelBlur === 0 || state.overlay.panelOpacity === 0 ? "true" : undefined}
      data-tier-particles={state.overlay.tierParticlesEnabled ? "on" : "off"}
      data-interface-preset={isOriginalInterfacePreset(state.overlay.visualStyle) ? undefined : state.overlay.visualStyle}
      data-interface-frame={element || isOriginalInterfacePreset(state.overlay.visualStyle) ? undefined : interfaceFrame(state.overlay.visualStyle)}
      data-transparent={optic && state.overlay.transparentBackground || undefined}
      data-shape={optic ? shape : undefined}  data-motion={optic && state.overlay.interfaceEffects || undefined} data-rates={optic && rates || undefined}
      data-console={visionBuild && isManagerWindow ? panel : undefined}
      data-optic={optic ? isHazardsOpen ? "hazards" : activeHudPanelKey || "idle" : undefined}
      data-iris={element}
      data-interface-effect={element ? undefined : getInterfacePreset(state.overlay.visualStyle).effect}
      style={shellStyle}
    >
      {optic && <>
        <OpticFeed showSwarm={showSwarm} enabled={!previewPreset && state.overlay.interfaceEffects && !rates && !isHazardsOpen} alpha={state.overlay.alphaPopup && hasHudView("alpha")} swarms={state.overlay.swarmPopup && hasHudView("swarms")}/>
        <div className="optic-metal" aria-hidden="true"/>
        {shape!=="eye" && !state.overlay.locked && <button className="optic-grip" title="Drag to resize" aria-label="Resize window" onPointerDown={startStretch} onKeyDown={e=>{if(e.key==="ArrowRight"||e.key==="ArrowLeft")void api?.resizeEye?.(e.key==="ArrowRight"?1:-1)}}>◢</button>}
        {!state.overlay.transparentBackground && state.overlay.eyeMotion && !state.overlay.wallpaperImage && state.overlay.interfaceEffects && <div className="optic-blink" aria-hidden="true" key={[shape,rates,isHazardsOpen,activeHudPanelKey].join(":")}/>} 
        {!state.overlay.transparentBackground && <div className="optic-iris" aria-hidden="true">
          {!state.overlay.wallpaperImage && <div className="optic-depth" data-motion-enabled={state.overlay.eyeMotion}>
            <VisionGlobe motion={state.overlay.interfaceEffects && state.overlay.eyeMotion} accent={controlAccent}/>
          </div>}
          {state.overlay.wallpaperImage && <VisionWallpaper key={state.overlay.wallpaperImage} overlay={state.overlay}/>}
        </div>}
        <div className="optic-atmosphere" aria-hidden="true"/>
        <div className="optic-lens" aria-hidden="true">
          {state.overlay.interfaceEffects && <i key={isHazardsOpen ? "hazards" : activeHudPanelKey}/>}
        </div>
        <button type="button" className="optic-name" aria-label="Reset eye size" title="Reset size (Ctrl+0)" onClick={()=>void api?.resizeEye?.(0)}>NYNX <b>VISION</b></button>
        <div className="vision-clock-slot" title="PokeMMO time (24-hour)"><VisionGameTime/></div>
        <button type="button" className="optic-size smaller" aria-label="Shrink eye" title="Shrink eye (Ctrl+−)" onClick={()=>void api?.resizeEye?.(-1)}><Minus size={18}/></button>
        <button type="button" className="optic-size larger" aria-label="Enlarge eye" title="Enlarge eye (Ctrl++)" onClick={()=>void api?.resizeEye?.(1)}><Plus size={18}/></button>
        <svg width="0" height="0" aria-hidden="true" style={{position:"absolute"}}><defs>
          <linearGradient id="litKey" x2="0" y2="1">
            <stop stopColor="var(--optic)" stopOpacity=".6"/><stop offset=".45" stopColor="#151925"/>
            <stop offset=".72" stopColor="var(--optic)" stopOpacity=".42"/><stop offset="1" stopColor="var(--optic)"/>
          </linearGradient>
          <linearGradient id="alloyKey" x2="0" y2="1">
            <stop stopColor="#979baa"/><stop offset=".2" stopColor="#505464"/><stop offset=".4" stopColor="#262932"/><stop offset=".72" stopColor="#090a10"/><stop offset=".96" stopColor="#363a47"/><stop offset="1" stopColor="#757783"/>
          </linearGradient>
        </defs></svg>
        <nav className="optic-switch" aria-label="Vision instruments">
          {(["alpha","swarms","roamers","hazards"] as const).map(key=>
            <button type="button" key={key} hidden={!showTopButton(key)} style={{"--key-color":state.overlay.buttonColors[key] || (key==="alpha"?controlAccent:lidColors[key])} as CSSProperties} title={key[0].toUpperCase()+key.slice(1)+" · "+((key==="hazards"?isHazardsOpen:hasHudView(key))?"On":"Off")} aria-label={key} aria-pressed={!tool && (key==="hazards" ? isHazardsOpen : hasHudView(key))}
              
              onClick={()=>{
                 if(tool && key!=="hazards"){setTool(null);setActiveHudViews([key]);return;}
                 setTool(null);setRates(false);
                if(key==="hazards") setIsHazardsOpen(open=>!open);
                else {
                  setIsHazardsOpen(false);
                  
                  toggleHudView(key);
                }
              }}>
              <svg className="lid-key" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path vectorEffect="non-scaling-stroke" d={key==="alpha" || key==="hazards"
                  ? "M7 10 Q50 24 94 31 Q98 32 98 37 V82 Q98 88 93 87 Q48 79 6 66 Q2 65 2 60 V15 Q2 9 7 10Z"
                  : "M7 32 Q50 39 93 39 Q98 39 98 44 V90 Q98 95 93 95 Q48 95 7 88 Q2 87 2 82 V37 Q2 31 7 32Z"}/>
              </svg>
              <span className="lid-label"><VisionControlIcon glyphOnly kind={key} accent={state.overlay.buttonColors[key] || (key==="alpha"?controlAccent:lidColors[key])}/></span>
            </button>)}
        </nav>
      </>}
      {visionBuild && (isManagerWindow || state.overlay.transparentBackground) ? null : element ? <IrisAtmosphere type={element} accent={controlAccent} trim={state.overlay.interfaceColors.trim || getInterfacePreset(state.overlay.visualStyle).secondary} enabled={state.overlay.interfaceEffects} /> : !isManagerWindow && <ThemeAtmosphere preset={state.overlay.visualStyle} enabled={state.overlay.interfaceEffects && !(state.overlay.visualEffects.enabled && state.overlay.visualEffects.particles)} />}
      <header className={`supply-titlebar ${state.overlay.locked ? "" : "is-draggable"}`}>
        <div className="drag-handle" title={state.overlay.locked ? "Unlock to move" : "Drag overlay"}>
          <div>
            <strong>
              {isManagerWindow ? (
                visionBuild ? <span className="console-mark"><VisionGlobe accent={state.overlay.settingsAccentColor || controlAccent} motion={state.overlay.interfaceEffects && state.overlay.eyeMotion}/></span> : <VisionEmblem color={state.overlay.accentColor || controlAccent}/>
              ) : (
                <button className="vision-emblem-button" type="button" onClick={openManagerWindow} aria-label="Settings from NYNX Vision emblem" title="Open Vision settings">
                  <VisionHudMark color={state.overlay.accentColor || controlAccent} />
                </button>
              )}
              {isManagerWindow ? <span className="vision-brand-name">{visionBuild ? <>NYNX <b>VISION</b></> : "NYNX VISION Manager"}</span> : null}
            </strong>
            {isManagerWindow && !visionBuild ? <VisionTimeLabel dashboard={isHudDashboardView} startedAt={state.session.startedAt} /> : null}
          </div>
        </div>
        <div className="titlebar-actions" role="group" aria-label="Vision controls">
          {!isManagerWindow ? (
            <>
              {optic && <>
                <button className="optic-form" onClick={changeShape} title={forms[shape]+" · switch to "+forms[shape==="eye"?"square":shape==="square"?"rectangle":"eye"]} aria-label={"Cycle window shape, currently "+forms[shape]}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    {shape==="eye"?<><path d="M1 12Q12 -2 23 12Q12 26 1 12Z"/><circle cx="12" cy="12" r="4"/></>:<rect x={shape==="square"?4:2} y={shape==="square"?4:6} width={shape==="square"?16:20} height={shape==="square"?16:12} rx="2"/>}
                  </svg>
                </button>
                <button className="optic-all" title="Show all three trackers" aria-pressed={!tool && !rates && !isHazardsOpen && activeHudViews.length===3}
                  onClick={()=>{setTool(null);setRates(false);setIsHazardsOpen(false);setActiveHudViews([...HUD_VIEW_ORDER])}}>ALL</button>
                <button className="optic-rates" disabled={!activeHudViews.length} title="Catch rates" aria-pressed={rates} onClick={()=>{setTool(null);setIsHazardsOpen(false);setRates(!rates)}}>%</button>
                {showTopButton("items") && <button style={buttonStyle("items")} className="optic-stock" aria-label="Items" aria-pressed={tool==="items"} title="Item tracker" onClick={()=>{setRates(false);setIsHazardsOpen(false);setTool(tool==="items"?null:"items")}}><Backpack size={15}/></button>}
                <button className="optic-stats" aria-label="Encounters" aria-pressed={tool==="encounters"} title="Scan encounters and view graph" onClick={()=>{setRates(false);setIsHazardsOpen(false);setTool(tool==="encounters"?null:"encounters")}}><ChartColumn size={15}/></button>
              </>}
              {showTopButton("sprite") ? <div className="titlebar-sprite-toggle" role="group" aria-label="HUD sprite style">
                <button
                  type="button"
                  className={spriteStyle === "gen5" ? "is-active" : ""}
                  style={buttonStyle("2d")}
                  onClick={() => setSpriteStyle("gen5")}
                  aria-pressed={spriteStyle === "gen5"}
                  title="Use 2D sprites in HUD"
                >
                  2D
                </button>
                <button
                  type="button"
                  className={spriteStyle === "ani" ? "is-active" : ""}
                  style={buttonStyle("3d")}
                  onClick={() => setSpriteStyle("ani")}
                  aria-pressed={spriteStyle === "ani"}
                  title="Use 3D sprites in HUD"
                >
                  3D
                </button>
              </div> : null}
              {showTopButton("items") ? <button
                type="button"
                className={`titlebar-items-button titlebar-hud-button ${!isHudDashboardView ? "is-active" : ""}`}
                style={buttonStyle("items")}
                onClick={() => { updateOverlay({ hudViews: [] }); setIsHazardsOpen(false); setIsQuickAddOpen(false); }}
                title="Show Item Tracker"
                aria-label="Show Item Tracker"
                aria-pressed={!isHudDashboardView}
              >
                <VisionControlIcon kind="items" accent={buttonAccent("items")} />
              </button> : null}
              {showTopButton("alpha") ? <button
                type="button"
                className={`titlebar-alpha-button titlebar-hud-button ${hasHudView("alpha") ? "is-active" : ""}`}
                style={buttonStyle("alpha")}
                onClick={() => toggleHudView("alpha")}
                title={hasHudView("alpha") ? "Hide Alpha" : "Show Alpha"}
                aria-label={hasHudView("alpha") ? "Hide Alpha" : "Show Alpha"}
                aria-pressed={hasHudView("alpha")}
                data-hud-view="alpha"
              >
                <VisionControlIcon kind="alpha" accent={buttonAccent("alpha")} />
              </button> : null}
              {showTopButton("swarms") ? <button
                type="button"
                className={`titlebar-hud-button ${hasHudView("swarms") ? "is-active" : ""}`}
                style={buttonStyle("swarms")}
                onClick={() => toggleHudView("swarms")}
                title={hasHudView("swarms") ? "Hide Swarms" : "Show Swarms"}
                aria-label={hasHudView("swarms") ? "Hide Swarms" : "Show Swarms"}
                aria-pressed={hasHudView("swarms")}
                data-hud-view="swarms"
              >
                <VisionControlIcon kind="swarms" accent={buttonAccent("swarms")} />
              </button> : null}
              {showTopButton("roamers") ? <button
                type="button"
                className={`titlebar-hud-button ${hasHudView("roamers") ? "is-active" : ""}`}
                style={buttonStyle("roamers")}
                onClick={() => toggleHudView("roamers")}
                title={hasHudView("roamers") ? "Hide Roamers" : "Show Roamers"}
                aria-label={hasHudView("roamers") ? "Hide Roamers" : "Show Roamers"}
                aria-pressed={hasHudView("roamers")}
                data-hud-view="roamers"
              >
                <VisionControlIcon kind="roamers" accent={buttonAccent("roamers")} />
              </button> : null}
              
              {showTopButton("hazards") ? <button
                type="button"
                className={`titlebar-hazards-button ${isHazardsOpen ? "is-active" : ""}`}
                style={buttonStyle("hazards")}
                onClick={() => setIsHazardsOpen((current) => !current)}
                title="Show Pokemon move hazards"
                aria-label="Show Hazards"
                aria-pressed={isHazardsOpen}
              >
                <VisionControlIcon kind="hazards" accent={buttonAccent("hazards")} />
              </button> : null}
              <button
                type="button"
                className="titlebar-manager-button"
                style={buttonStyle("settings")}
                onClick={openManagerWindow}
                title="Open NYNX VISION settings"
                aria-label="Open NYNX VISION settings"
              >
                <VisionControlIcon kind="settings" accent={buttonAccent("settings")} />
              </button>
              {showTopButton("screenshot") ? <button
                type="button"
                className="titlebar-screenshot-button"
                style={buttonStyle("screenshot")}
                onClick={captureOverlayScreenshot}
                title="Copy a NYNX VISION screenshot to the clipboard"
                aria-label="Copy NYNX VISION screenshot"
              >
                <VisionControlIcon kind="screenshot" accent={buttonAccent("screenshot")} />
              </button> : null}
              {showTopButton("lock") ? <button
                type="button"
                className="titlebar-lock-button"
                style={buttonStyle("lock")}
                onClick={() => setLocked(!state.overlay.locked)}
                title={state.overlay.locked ? "Unlock HUD" : "Lock HUD"}
                aria-label={state.overlay.locked ? "Unlock HUD" : "Lock HUD"}
                aria-pressed={state.overlay.locked}
              >
                <VisionControlIcon kind={state.overlay.locked ? "lock" : "unlock"} accent={buttonAccent("lock")} />
              </button> : null}
            </>
          ) : null}
          <button
            type="button"
            onClick={() => {
              if (isManagerWindow) {
                window.close();
              } else if (api) {
                api.quit();
              } else {
                window.close();
              }
            }}
            title={isManagerWindow ? "Close NYNX VISION manager" : "Close NYNX VISION"}
            className="titlebar-close-button"
            style={buttonStyle("close")}
          >
            <VisionControlIcon kind="close" accent={buttonAccent("close")} />
          </button>
        </div>
      </header>

      {timeAlertNotice ? (
        <div className="overlay-time-alert-toast" role="status" aria-live="assertive">
          <Bell size={15} aria-hidden="true" />
          <span><strong>Time reminder</strong><small>{timeAlertNotice.message}</small></span>
        </div>
      ) : null}

      {overlayActionNotice ? (
        <div className="overlay-time-alert-toast overlay-action-toast" role="status" aria-live="polite">
          <Camera size={15} aria-hidden="true" />
          <span><strong>NYNX VISION</strong><small>{overlayActionNotice}</small></span>
        </div>
      ) : null}

      {!isManagerWindow && isHazardsOpen ? (
        <OverlayHazardPanel embedded={optic} spriteStyle={spriteStyle} onClose={() => setIsHazardsOpen(false)} />
      ) : null}

      {!isManagerWindow && isQuickAddOpen && !state.overlay.locked ? (
        <form
          className="quick-add-popover"
          aria-label="Add item tracker"
          onSubmit={(event) => {
            event.preventDefault();
            addQuickSupply();
          }}
        >
          <div className="quick-add-heading">
            <strong>Item Tracker</strong>
            <button type="button" onClick={() => setIsQuickAddOpen(false)} title="Close add item">
              <X size={13} aria-hidden="true" />
            </button>
          </div>
          <label>
            <span>Name</span>
            <input
              value={quickAddDraft.name}
              onChange={(event) => setQuickAddDraft((current) => ({ ...current, name: event.target.value }))}
              placeholder="Poke Ball"
            />
          </label>
          <div className="quick-add-grid">
            <label>
              <span>Icon</span>
              <input
                value={quickAddDraft.icon}
                maxLength={6}
                onChange={(event) => setQuickAddDraft((current) => ({ ...current, icon: event.target.value }))}
                placeholder="PB"
              />
            </label>
            <label>
              <span>Category</span>
              <input
                value={quickAddDraft.category}
                onChange={(event) => setQuickAddDraft((current) => ({ ...current, category: event.target.value }))}
                placeholder="Balls"
              />
            </label>
          </div>
          <label>
            <span>Hotkey</span>
            <HotkeyCapture
              value={quickAddDraft.hotkey}
              warning={
                quickAddDraft.hotkey
                  ? findAcceleratorOwner(state, quickAddDraft.hotkey, "quick-add") ?? undefined
                  : undefined
              }
              onChange={(value) => setQuickAddDraft((current) => ({ ...current, hotkey: value }))}
            />
          </label>
          <div className="quick-add-actions">
            <button type="submit">
              <Plus size={14} aria-hidden="true" />
              Add
            </button>
            <button
              type="button"
              onClick={() => {
                setPanel("trackers");
                setActiveHudViews([]);
                setIsQuickAddOpen(false);
              }}
            >
              Editor
            </button>
          </div>
        </form>
      ) : null}

      {!isManagerWindow && !previewPreset ? <EventAlertMonitor settings={state.overlay} /> : null}

      {optic && tool ? <section className="vision-tool" data-tool={tool} aria-label={tool==="items"?"Item tracker":"Encounter tracker"}>
        <header><strong>{tool==="items"?"Items":"Encounters"}</strong><button aria-label="Close tool" onClick={()=>setTool(null)}><X size={13}/></button></header>
        {tool==="items"?<VisionItems remove={deleteSupply} bindings={item=><>
          {(["increment","decrement"] as const).map(direction=>{
            const key="item:"+item.id+":"+direction;
            return <label key={key}>{direction==="increment"?"Add":"Subtract"}
              <HotkeyCapture value={direction==="increment"?item.hotkey:item.decrementHotkey}
                warning={warnings[key]} onChange={value=>setSupplyHotkey(key,value)}/>
            </label>
          })}
          {notice?.startsWith("That hotkey")&&<small role="alert">{notice}</small>}
        </>} items={visibleSupplies} adjust={adjustSupply} locked={state.overlay.locked} add={name=>{
          commit(current=>({...current,supplies:[{...createSupply(Math.min(0,...current.supplies.map(s=>s.order))-1),name},...current.supplies]}))
        }}/>:<EncounterGraph/>}
      </section> : optic && rates && !isHazardsOpen && isHudDashboardView ? <OpticCatch showSwarm={showSwarm} views={activeHudViews}/> : !isManagerWindow && isHudDashboardView && !(optic && isHazardsOpen) ? (
        <OpticReadout.Provider value={optic ? {rates, showSwarm} : null}>
        <TrackerHudLayout
          layout={activeHudLayout}
          spriteStyle={spriteStyle}
          shinyAlphaSprites={state.overlay.shinyAlphaSprites}
          alphaTierEffectsEnabled={state.overlay.alphaTierEffectsEnabled}
          alphaBoxGlowEnabled={state.overlay.alphaBoxGlowEnabled}
          tierParticleSettings={state.overlay.eventTierParticles}
          typeParticleSettings={state.overlay.eventTypeParticles}
          pokemonParticleSettings={state.overlay.eventPokemonParticles}
          panelOrder={state.overlay.hudPanelOrder}
          layoutMode={optic && activeHudViews.length===1?"stack":state.overlay.hudLayoutMode}
          shinyRoamerSprites={state.overlay.shinyRoamerSprites}
          
          shinySwarmSprites={state.overlay.shinySwarmSprites}
          alphaBoxColor={state.overlay.alphaBoxColor}
          shinyAlphaBoxColor={state.overlay.shinyAlphaBoxColor}
        />
        </OpticReadout.Provider>
      ) : null}

      {optic && !tool && !isHudDashboardView && !isHazardsOpen && <div className="optic-idle">Select a tracker below</div>}
      {!optic && !isManagerWindow && !isHudDashboardView ? (
        <section className="overlay-item-panel" aria-label="Item Tracker">
          <header className="overlay-item-heading">
            <span><Backpack size={17} aria-hidden="true" /><span><strong>ITEM TRACKER</strong><small>Session supplies and quick counts</small></span></span>
            {!state.overlay.locked ? <button type="button" onClick={() => setIsQuickAddOpen(true)}><Plus size={14} aria-hidden="true" /> Add item</button> : null}
          </header>
          <section className="supply-summary" aria-label="Session summary">
            <div><span>Used</span><strong>{totalUsed.toLocaleString()}</strong></div>
            <div><span>Tracked</span><strong>{visibleSupplies.length}</strong></div>
            <button type="button" className="summary-reset-button" onClick={resetSession} disabled={state.overlay.locked} title="Reset session" aria-label="Reset session">
              <RotateCcw size={15} aria-hidden="true" /><span>Reset</span>
            </button>
          </section>
          <section className="supply-list" aria-label="Tracked supplies">
            {visibleSupplies.length ? visibleSupplies.map((supply) => (
              <SupplyTile key={supply.id} supply={supply} locked={state.overlay.locked} onAdjust={adjustSupply} onReset={resetSupply} />
            )) : <div className="empty-supplies">No active supplies</div>}
          </section>
        </section>
      ) : null}

      {isManagerWindow ? (
        <section className="supply-controls is-manager-controls">
          {visionBuild ? <VisionSettingsNav panel={panel} accent={state.overlay.settingsAccentColor || controlAccent}
            navigate={(page,term)=>{
              setSettingsSearch(term);
              if (term) setSearchVisit(n=>n+1);
              if (page!==panel) setPanel(page);
              managerContent.current?.scrollTo({top:0});
            }}/> : <div className="manager-sticky-nav">
            <h2>NYNX VISION Settings</h2>
            <span role="status">{saveStatus}</span>
            <SettingsHistoryControls scope="NYNX VISION" history={settingsHistory} />
            <LegalNotice />
            <label className="overlay-settings-search"><span>Search NYNX VISION settings</span><input value={settingsSearch} placeholder="Search" onChange={event => {
              const query = event.target.value;
              setSettingsSearch(query);
              const indexedMatch=findVisionSettings(query,isStandaloneVision())[0];
              if(indexedMatch) {setPanel(indexedMatch.panel);return;}
              const terms: Array<[Panel, string]> = [["audio", "sounds volume audio tone"], ["clock", "clock timers reminders calendar"], ["hotkeys", "hotkeys shortcuts keyboard gamepad controls"], ["trackers", "trackers items supply"], ["presets", "presets"], ["events", "notifications alerts feed sprites ntfy"], ["appearance", "button buttons size scaling particles tiers effects speed color colors text font layout scale opacity wallpaper theme blur brightness"]];
              const match = terms.find(([, words]) => query.trim().toLowerCase().split(/\s+/).every(word => words.includes(word)));
              if (query.trim() && match) setPanel(match[0]);
            }} /></label>
            {settingsSearch.trim() && <div className="vision-search-results" role="status">{findVisionSettings(settingsSearch,isStandaloneVision()).length ? findVisionSettings(settingsSearch,isStandaloneVision()).map(entry=><button type="button" key={entry.label} onClick={()=>{setPanel(entry.panel);setSettingsSearch(entry.label);}}>{entry.label}</button>) : 'No matching settings.'}</div>}
            <div className="supply-toolbar">
              <button type="button" onClick={addSupply}>
                <Plus size={15} aria-hidden="true" />
                Add Item
              </button>
              <button type="button" onClick={() => window.close()}>
                <X size={15} aria-hidden="true" />
                Back to HUD
              </button>
            </div>

            <nav className="panel-tabs" aria-label="NYNX VISION settings">
              <button
                type="button"
                className={panel === "appearance" ? "is-active" : ""}
                onClick={() => setPanel("appearance")}
              >
                <VisionControlIcon kind="settings" accent={state.overlay.interfaceColors.accent || getInterfacePreset(state.overlay.visualStyle).accent} />Display
              </button>
              <button
                type="button"
                className={panel === "events" ? "is-active" : ""}
                onClick={() => setPanel("events")}
              >
                <VisionControlIcon kind="events" accent={state.overlay.interfaceColors.accent || getInterfacePreset(state.overlay.visualStyle).accent} />Events &amp; Sprites
              </button>
              <button
                type="button"
                className={panel === "audio" ? "is-active" : ""}
                onClick={() => setPanel("audio")}
              >
                <VisionControlIcon kind="sounds" accent={controlAccent} />Sounds
              </button>
              <button
                type="button"
                className={panel === "clock" ? "is-active" : ""}
                onClick={() => setPanel("clock")}
              >
                <VisionControlIcon kind="roamers" accent={controlAccent} />Clock &amp; Timers
              </button>
              <button
                type="button"
                className={panel === "hotkeys" ? "is-active" : ""}
                onClick={() => setPanel("hotkeys")}
              >
                <VisionControlIcon kind="controls" accent={state.overlay.interfaceColors.accent || getInterfacePreset(state.overlay.visualStyle).accent} />Controls
              </button>
              <button
                type="button"
                className={panel === "trackers" ? "is-active" : ""}
                onClick={() => setPanel("trackers")}
              >
                <VisionControlIcon kind="trackers" accent={state.overlay.interfaceColors.accent || getInterfacePreset(state.overlay.visualStyle).accent} />Trackers
              </button>
              {!visionBuild && <button
                type="button"
                className={panel === "presets" ? "is-active" : ""}
                onClick={() => setPanel("presets")}
              >
                <VisionControlIcon kind="presets" accent={controlAccent}/>Presets
              </button>}
            </nav>
          </div>}

          <div className="manager-settings-content" ref={managerContent}>
          {visionBuild && <header className="console-heading">
            <h2>{visionPages[panel][0]}</h2>
            {panel==="trackers" && <button type="button" onClick={addSupply}><Plus size={15}/>Add Item</button>}
            <span role="status">{saveStatus}</span>
            <SettingsHistoryControls scope="NYNX VISION" history={settingsHistory}/>
          </header>}
          {api?.openActiveHunts && <button type="button" className="vision-open-hunts" onClick={async () => {
            try { if (await api.openActiveHunts?.()) return; }
            catch { /* The companion might not be available in this distribution. */ }
            setNotice("Open Nynx Desktop to resume a hunt.");
          }}>Resume hunt</button>}
          {panel === "trackers" && api?.undoSessionReset && <button type="button" onClick={async () => {
            try { setNotice(await api.undoSessionReset?.() ? "Previous session counts restored." : "No session reset to undo in the past 30 seconds."); }
            catch { setNotice("Could not restore the previous session."); }
          }}>Undo last session reset</button>}
          {notice ? <div className="notice-line">{notice}</div> : null}
          {activeWarnings.length ? (
            <div className="warning-list">
              {activeWarnings.slice(0, 3).map((warning) => (
                <span key={warning}>{warning}</span>
              ))}
            </div>
          ) : null}

          {visionBuild && panel === "trackers" && !state.supplies.length && <div className="notice-line">Choose Add Item to name your first tracker and set its starting count or shortcut.</div>}
          {panel === "clock" ? (
            <PokeMmoTimeAlertSettings variant="overlay" />
          ) : panel === "events" ? (
            <OverlayEventSettings
              state={state}
              onUpdateOverlay={updateOverlay}
              onNotice={setNotice}
            />
          ) : panel === "audio" ? (
            <OverlayAudioSettings
              state={state}
              audioSettings={audioSettings}
              onUpdateOverlay={updateOverlay}
              onUpdateAudio={(changes) => setAudioSettings((current) => ({ ...current, ...changes }))}
              onNotice={setNotice}
            />
          ) : panel === "trackers" ? (
            <TrackerEditor
              state={state}
              warnings={warnings}
              itemIconOptions={itemIconOptions}
              onUpdateSupply={updateSupply}
              onDeleteSupply={deleteSupply}
              onMoveSupply={moveSupply}
              onSetHotkey={setSupplyHotkey}
              onSetGamepadButton={setSupplyGamepadButton}
              activeGamepadCaptureKey={activeGamepadCaptureKey}
              onStartGamepadCapture={startGamepadCapture}
              onNotice={setNotice}
            />
          ) : panel === "hotkeys" ? (
            <HotkeySettings
              state={state}
              warnings={warnings}
              onSetGlobalHotkey={setGlobalHotkey}
              onUpdateOverlay={updateOverlay}
            />
          ) : panel === "presets" ? (
            <PresetSettings
              state={state}
              presetName={presetName}
              selectedPresetId={selectedPresetId}
              onPresetNameChange={setPresetName}
              onSelectedPresetChange={(presetId) => {
                setSelectedPresetId(presetId);
                setPresetName(state.presets.find((preset) => preset.id === presetId)?.name ?? "");
              }}
              onSavePreset={savePreset}
              onLoadPreset={loadPreset}
              onDeletePreset={deletePreset}
            />
          ) : (
            <AdvancedAppearanceSettings
              search={settingsSearch} searchVisit={searchVisit}
              state={state}
              onUpdateOverlay={updateOverlay}
              onUpdateWallpaper={updateOverlayWallpaper}
              onNotice={setNotice}
            />
          )}
          </div>
        </section>
      ) : null}
    </main></VisualEffectsRoot></PremiumVfxContext.Provider>
    </EventParticlesEnabled.Provider>
  );
}
