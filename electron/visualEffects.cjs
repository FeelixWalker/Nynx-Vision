const schema = require("./visualEffects.json");
function normalizeVisualEffects(value) {
  const source = value && typeof value === "object" ? value : {};
  return Object.fromEntries(Object.entries(schema.defaults).map(([key, fallback]) => {
    const item = source[key];
    if (schema.ranges[key]) {
      const [min, max] = schema.ranges[key];
      return [key, typeof item === "number" && Number.isFinite(item) ? Math.max(min, Math.min(max, item)) : fallback];
    }
    if (schema.choices[key]) return [key, schema.choices[key].includes(item) ? item : fallback];
    if (typeof fallback === "boolean") return [key, typeof item === "boolean" ? item : fallback];
    return [key, typeof item === "string" && /^#[0-9a-f]{6}$/i.test(item) ? item : fallback];
  }));
}
function normalizeEffectPresets(value) {
  if (!Array.isArray(value)) return [];
  const ids = new Set();
  return value.filter(item => item && typeof item.id === "string" && item.id.trim() && typeof item.name === "string" && !ids.has(item.id.slice(0, 80)) && ids.add(item.id.slice(0, 80))).slice(0, 20).map(item => ({ id: item.id.slice(0, 80), name: item.name.trim().slice(0, 48) || "Effects", settings: normalizeVisualEffects(item.settings) }));
}
module.exports = { normalizeVisualEffects, normalizeEffectPresets };
