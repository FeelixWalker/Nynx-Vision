export const LIVE_DATA_FRESH_MS = 10 * 60 * 1000;
export function resolveFeedHealth({ hasData, status, sourceMode, loadedAtMs, now = Date.now() }: { hasData: boolean; status: string; sourceMode?: string; loadedAtMs?: number | null; now?: number }) {
  const validTime = typeof loadedAtMs === "number" && Number.isFinite(loadedAtMs) && loadedAtMs > 0 && loadedAtMs <= now + 1000;
  if (!hasData) return status === "loading" ? "connecting" : "unavailable";
  return status === "ready" && sourceMode === "live" && validTime && now - loadedAtMs <= LIVE_DATA_FRESH_MS ? "live" : "cached";
}
export function dataAgeLabel(timestamp: number | null | undefined, now: number) {
  if (!timestamp || !Number.isFinite(timestamp) || timestamp > now + 1000) return "Unknown";
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  return seconds < 60 ? "Just now" : seconds < 3600 ? `${Math.floor(seconds / 60)}m ago` : seconds < 86400 ? `${Math.floor(seconds / 3600)}h ago` : `${Math.floor(seconds / 86400)}d ago`;
}
