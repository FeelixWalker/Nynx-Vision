import { normalizeEventTierParticleSettings, normalizeEventTypeParticleSettings } from "../components/EventTierParticles";
import { normalizeVisualEffects, normalizeEffectPresets } from "./visualEffects";
import type { OverlaySettings, OverlayVisualStyle } from "../overlay/types";
import { getInterfacePreset, normalizeInterfaceColors, normalizeInterfacePreset } from "./interfacePresets";
import { readPremiumVfx } from "../vfx/settings";

export const MAIN_APPEARANCE_KEY = "pokemmo-main-appearance-v1";
export const MAIN_DISPLAY_CHANGED = "pokemmo-main-display-changed";
const read = (storage: Pick<Storage, "getItem">, key: string): Record<string, unknown> => {
  const value: unknown = JSON.parse(storage.getItem(key) ?? "{}");
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
};
const color = (value: unknown) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : "";
const percent = (value: unknown, fallback: number, min: number, max: number, multiplier = 1) => typeof value === "number" && Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value * multiplier))) : fallback;

export function mainAppAppearanceChanges(storage: Pick<Storage, "getItem">): Partial<OverlaySettings> {
  const display = read(storage, "pokemmo-display-prefs");
  const text = read(storage, "pokemmo-text-settings-v1");
  const wallpaper = read(storage, "pokemmo-wallpaper-settings-v1");
  const preset = wallpaper.preset;
  const descriptor = getInterfacePreset(preset);
  const visualStyle: OverlayVisualStyle = "overlayStyle" in descriptor ? descriptor.overlayStyle as OverlayVisualStyle : normalizeInterfacePreset(preset);
  return {
    premiumVfx: readPremiumVfx(storage),
    visualStyle,
    interfaceColors: normalizeInterfaceColors(wallpaper.colors),
    interfaceEffects: wallpaper.effects === true,
    tierParticlesEnabled: wallpaper.tierParticles === true,
    visualEffects: normalizeVisualEffects(wallpaper.visualEffects),
    effectPresets: normalizeEffectPresets(wallpaper.effectPresets),
    accentColor: "", borderColor: "", panelColor: "", settingsAccentColor: "", settingsPanelColor: "",
    textColor: color(text.textColor), headingTextColor: color(text.textColor),
    mutedTextColor: "", valueTextColor: "", alphaHeadingColor: "", swarmHeadingColor: "",  roamerHeadingColor: "", itemHeadingColor: "",
    glow: percent(display.glow, 100, 0, 200, 100), brightness: percent(display.brightness, 100, 60, 140, 100),
    textScale: ({ small: 90, medium: 100, large: 110, "extra-large": 120 } as Record<string, number>)[String(text.textSize)] ?? 100,
    wallpaperImage: typeof wallpaper.dataUrl === "string" ? wallpaper.dataUrl : "",
    wallpaperFit: wallpaper.fit === "contain" || wallpaper.fit === "stretch" ? wallpaper.fit : "cover",
    eventTierParticles: normalizeEventTierParticleSettings(JSON.parse(storage.getItem("pokemmo-main-tier-particles-v1") ?? "null")),
    alphaTierEffectsEnabled: true,
    eventTypeParticles: normalizeEventTypeParticleSettings(JSON.parse(storage.getItem("pokemmo-main-type-particles-v1") ?? "null")), eventPokemonParticles: [],
  };
}
