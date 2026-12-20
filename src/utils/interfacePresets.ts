import type { CSSProperties } from "react";
import catalog from "../../electron/interfacePresets.json";

export type InterfacePresetId = keyof typeof catalog.presets | keyof typeof catalog.originals;
export type InterfaceColors = { accent: string; trim: string; surface: string; background: string };
export const EMPTY_INTERFACE_COLORS: InterfaceColors = { accent: "", trim: "", surface: "", background: "" };
const isColor = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
export function normalizeInterfaceColors(value: unknown): InterfaceColors {
  const source = value && typeof value === "object" ? value as Partial<InterfaceColors> : {};
  return Object.fromEntries(Object.keys(EMPTY_INTERFACE_COLORS).map(key => [key, isColor(source[key as keyof InterfaceColors]) ? source[key as keyof InterfaceColors] : ""])) as InterfaceColors;
}
export function normalizeInterfacePreset(value: unknown): InterfacePresetId {
  if (typeof value !== "string") return "nyx";
  if (Object.prototype.hasOwnProperty.call(catalog.presets, value)) return value as InterfacePresetId;
  if (Object.prototype.hasOwnProperty.call(catalog.originals, value)) return value as InterfacePresetId;
  return Object.prototype.hasOwnProperty.call(catalog.legacy, value)
    ? catalog.legacy[value as keyof typeof catalog.legacy] as InterfacePresetId : "nyx";
}
// Legacy overlay skins position every child relatively, collapsing Vision's iris.
export const visionReplacements: Partial<Record<InterfacePresetId,InterfacePresetId>> = {
  "celestial-arc":"black-gold", "neon-circuit":"vector-command", "ember-sanctum":"forge-assembly",
};
export function visionPreset(value:unknown) {
  const id=normalizeInterfacePreset(value);
  return visionReplacements[id] ?? id;
}

export const INTERFACE_PRESETS = Object.entries(catalog.presets).map(([value, preset]) => ({
  ...preset, value: value as InterfacePresetId, label: preset.name,
}));
export const ORIGINAL_INTERFACE_PRESETS = Object.entries(catalog.originals).map(([value, preset]) => ({
  ...preset, value: value as InterfacePresetId, label: preset.name,
}));
type InterfacePresetDescriptor = typeof catalog.presets.prism & { value: InterfacePresetId; label: string; frame?: string; effect?: string; appTheme?: string; overlayStyle?: string; wallpaper?: string };
export const ALL_INTERFACE_PRESETS: InterfacePresetDescriptor[] = [...INTERFACE_PRESETS, ...ORIGINAL_INTERFACE_PRESETS];
export function getInterfacePreset(value: unknown) {
  return ALL_INTERFACE_PRESETS.find(preset => preset.value === normalizeInterfacePreset(value))!;
}
export function isOriginalInterfacePreset(value: unknown) { return getInterfacePreset(value).collection === "original"; }
export function interfaceFrame(value: unknown): string {
  const preset = getInterfacePreset(value);
  return preset.frame || "flat";
}
export function readableText(background: string) {
  const channels = background.match(/[0-9a-f]{2}/gi)!.map(v => parseInt(v, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  const luminance = channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  return (luminance + .05) / .0516 > 1.05 / (luminance + .05) ? "#05050b" : "#ffffff";
}

export function interfacePresetStyle(value: unknown, custom?: unknown): CSSProperties & Record<`--preset-${string}`, string> {
  const p = getInterfacePreset(value);
  const colors = normalizeInterfaceColors(custom);
  const panel = colors.surface || p.panel;
  const text = colors.surface ? readableText(panel) : p.text;
  return {
    "--preset-bg": colors.background || p.background, "--preset-panel": panel, "--preset-raised": colors.surface ? `color-mix(in srgb, ${panel} 88%, ${text})` : p.raised,
    "--preset-text": text, "--preset-muted": colors.surface ? `color-mix(in srgb, ${text} 78%, ${panel})` : p.muted, "--preset-accent": colors.accent || p.accent,
    "--preset-secondary": colors.trim || p.secondary, "--preset-radius": p.radius,
    "--preset-on-accent": readableText(colors.accent || p.accent),
    "--preset-button-radius": p.buttonRadius, "--preset-edge": p.edge,
    "--preset-shadow": p.shadow, "--preset-button-shadow": p.buttonShadow,
    "--preset-texture": p.texture,
  };
}
