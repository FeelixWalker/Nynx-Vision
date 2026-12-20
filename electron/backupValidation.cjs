const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const MAX_BACKUP_BYTES = 128 * 1024 * 1024;
function validateBackup(value) {
  if (!record(value) || value.version !== 1 || !['Nynx','PokeMMO Dex Companion'].includes(value.app) || typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt)) || !record(value.localStorage)) throw new Error('Unsupported Nynx backup. No data was changed.');
  if (Object.entries(value.localStorage).some(([key,item]) => !key || key.length > 240 || typeof item !== 'string')) throw new Error('Invalid backup storage section.');
  if (value.overlayState != null && (!record(value.overlayState) || value.overlayState.version !== 1 || !record(value.overlayState.overlay) || !record(value.overlayState.session) || !Array.isArray(value.overlayState.supplies) || !Array.isArray(value.overlayState.presets))) throw new Error('Invalid Vision backup section.');
  if (value.overlayState && (!Number.isFinite(value.overlayState.session.startedAt) || value.overlayState.supplies.some(item=>!record(item) || typeof item.id !== 'string' || !item.id || typeof item.name !== 'string' || !Number.isInteger(item.count) || item.count < 0) || new Set(value.overlayState.supplies.map(item=>item.id)).size !== value.overlayState.supplies.length)) throw new Error('Invalid Vision counters.');
  if (value.shinyTracker != null && (!record(value.shinyTracker) || value.shinyTracker.version !== 1 || !Array.isArray(value.shinyTracker.entries))) throw new Error('Invalid shiny tracker backup section.');
  if (value.shinyTracker?.entries.some(item=>!record(item) || typeof item.id !== 'string' || typeof item.pokemonId !== 'string')) throw new Error('Invalid shiny tracker entries.');
  for (const key of ['discordAlerts','ocrCaptureRegion','desktopWallpapers']) if (value[key] != null && !record(value[key])) throw new Error(`Invalid backup section: ${key}`);
  for (const [file,data] of Object.entries(value.desktopWallpapers ?? {})) if (!/^[\w.%~-]+\.(?:png|jpe?g|gif|webp)$/i.test(file) || typeof data !== 'string' || !/^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\r\n]+$/i.test(data)) throw new Error('Invalid wallpaper backup.');
  return value;
}
module.exports = { validateBackup, MAX_BACKUP_BYTES };
