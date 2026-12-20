import schema from "../../electron/visualEffects.json";
export type EffectProfile = keyof typeof schema.profiles;
export type BorderEffect = "off" | "static" | "cursor" | "flow" | "particles" | "gradient";
export type VisualEffectsSettings = Omit<typeof schema.defaults, "profile" | "border" | "quality" | "particleScope"> & { profile: EffectProfile; border: BorderEffect; quality: "low" | "balanced" | "high"; particleScope: "background" | "panels" };
export type SavedEffectPreset = { id: string; name: string; settings: VisualEffectsSettings };
export const EFFECT_SCHEMA = schema;
export const DEFAULT_VISUAL_EFFECTS = schema.defaults as VisualEffectsSettings;
export function normalizeVisualEffects(value: unknown): VisualEffectsSettings {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const ranges = schema.ranges as Record<string, number[]>;
  const choices = schema.choices as Record<string, string[]>;
  return Object.fromEntries(Object.entries(schema.defaults).map(([key, fallback]) => {
    const item = source[key];
    if (ranges[key]) {
      const [min, max] = ranges[key];
      return [key, typeof item === "number" && Number.isFinite(item) ? Math.max(min, Math.min(max, item)) : fallback];
    }
    if (choices[key]) return [key, typeof item === "string" && choices[key].includes(item) ? item : fallback];
    if (typeof fallback === "boolean") return [key, typeof item === "boolean" ? item : fallback];
    return [key, typeof item === "string" && /^#[0-9a-f]{6}$/i.test(item) ? item : fallback];
  })) as VisualEffectsSettings;
}
export function normalizeEffectPresets(value: unknown): SavedEffectPreset[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.filter(item => item && typeof item.id === "string" && item.id.trim() && typeof item.name === "string" && !ids.has(item.id.slice(0, 80)) && ids.add(item.id.slice(0, 80))).slice(0, 20).map(item => ({ id: item.id.slice(0, 80), name: item.name.trim().slice(0, 48) || "Effects", settings: normalizeVisualEffects(item.settings) }));
}
export function effectProfile(profile: EffectProfile, enabled = false): VisualEffectsSettings {
  return normalizeVisualEffects({ ...DEFAULT_VISUAL_EFFECTS, ...schema.profiles[profile], profile, enabled });
}
