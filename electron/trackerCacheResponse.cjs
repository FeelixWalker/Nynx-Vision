function trackerCacheResponse(kind, data, receivedAtMs) {
  if (kind !== "landing-status" || !data || typeof data !== "object" || Array.isArray(data)) return data;
  return { ...data, __nynxCached: true, __nynxCachedAtMs: receivedAtMs };
}
module.exports = { trackerCacheResponse };
