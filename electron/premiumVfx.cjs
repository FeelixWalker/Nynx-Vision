const defaults = require('./premiumVfxDefaults.json');
function normalizePremiumVfx(value) {
  const input = value && typeof value === 'object' ? value : {};
  const result = { ...defaults, enabled: input.enabled !== false, reducedMotion: input.reducedMotion === true };
  result.quality = ['low','medium','high','ultra'].includes(input.quality) ? input.quality : 'high';
  for (const key of ['density','glow','ribbonDetail','speed','brightness','secondaryBlend']) {
    const max = key === 'secondaryBlend' ? 50 : key === 'speed' ? 300 : 200;
    const min = key === 'speed' || key === 'ribbonDetail' ? 25 : 0;
    if (typeof input[key] === 'number' && Number.isFinite(input[key])) result[key] = Math.max(min,Math.min(max,input[key]));
  }
  return result;
}
module.exports = { normalizePremiumVfx };
