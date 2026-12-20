export function isOverlaySettingsScope() {
  return typeof window !== "undefined" && /(?:^|\/)(?:[^/]*-)?overlay\.html$/.test(window.location.pathname);
}

export function scopedSettingsKey(legacyKey: string) {
  return isOverlaySettingsScope() ? `${legacyKey}:overlay` : legacyKey;
}

export function readScopedSettings(legacyKey: string) {
  const key = scopedSettingsKey(legacyKey);
  const saved = window.localStorage.getItem(key);
  if (saved !== null || key === legacyKey) return saved;
  const legacy = window.localStorage.getItem(legacyKey);
  if (legacy !== null) window.localStorage.setItem(key, legacy);
  return legacy;
}
