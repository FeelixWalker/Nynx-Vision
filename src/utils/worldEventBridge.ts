import type { WorldEventFeed } from "./worldEvents";

const BRIDGE_STORAGE_KEY = "pokemmo-world-event-bridge-v1";
const BRIDGE_CHANNEL_NAME = "pokemmo-world-event-bridge";
const BRIDGE_MAX_AGE_MS = 10 * 60 * 1000;
export type WorldEventBridgeScope = "app" | "overlay" | "vision-ntfy";

export interface WorldEventBridgeSnapshot {
  version: 1;
  checkedAtMs: number;
  feed: WorldEventFeed;
}

const canUseBrowserBridge = () => typeof window !== "undefined";

const getScopedStorageKey = (scope: WorldEventBridgeScope) => `${BRIDGE_STORAGE_KEY}:${scope}`;

const getScopedChannelName = (scope: WorldEventBridgeScope) => `${BRIDGE_CHANNEL_NAME}:${scope}`;

const isFreshSnapshot = (
  snapshot: WorldEventBridgeSnapshot,
  maxAgeMs = BRIDGE_MAX_AGE_MS,
) => typeof snapshot.checkedAtMs === "number" && Number.isFinite(snapshot.checkedAtMs)
  && snapshot.checkedAtMs > 0 && snapshot.checkedAtMs <= Date.now() + 1000
  && Date.now() - snapshot.checkedAtMs <= maxAgeMs;

const hasFeedShape = (feed: WorldEventFeed) => feed?.sourceMode === "live"
  && Array.isArray(feed.swarms) && Array.isArray(feed.slots) && Array.isArray(feed.phenos)
  && (feed.alpha === null || (typeof feed.alpha === "object" && typeof feed.alpha?.name === "string"));

export const readWorldEventBridge = (
  scope: WorldEventBridgeScope = "app",
  maxAgeMs = BRIDGE_MAX_AGE_MS,
): WorldEventBridgeSnapshot | null => {
  if (!canUseBrowserBridge()) {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(getScopedStorageKey(scope));
    if (!raw) {
      return null;
    }

    const snapshot = JSON.parse(raw) as WorldEventBridgeSnapshot;
    if (snapshot.version !== 1 || !hasFeedShape(snapshot.feed) || !isFreshSnapshot(snapshot, maxAgeMs)) {
      return null;
    }

    return snapshot;
  } catch {
    return null;
  }
};

export const writeWorldEventBridge = (
  feed: WorldEventFeed,
  checkedAtMs: number,
  scope: WorldEventBridgeScope = "app",
) => {
  if (!canUseBrowserBridge() || feed.sourceMode !== "live") {
    return;
  }

  const snapshot: WorldEventBridgeSnapshot = {
    version: 1,
    checkedAtMs,
    feed,
  };

  try {
    window.localStorage.setItem(getScopedStorageKey(scope), JSON.stringify(snapshot));
  } catch {
    // The live feed remains usable even if browser storage is unavailable.
  }

  try {
    if ("BroadcastChannel" in window) {
      const channel = new BroadcastChannel(getScopedChannelName(scope));
      channel.postMessage(snapshot);
      channel.close();
    }
  } catch {
    // BroadcastChannel is a convenience bridge; localStorage still carries the cache.
  }
};

export const subscribeWorldEventBridge = (
  callback: (snapshot: WorldEventBridgeSnapshot) => void,
  scope: WorldEventBridgeScope = "app",
) => {
  if (!canUseBrowserBridge()) {
    return () => {};
  }

  const handleSnapshot = (snapshot: unknown) => {
    const candidate = snapshot as WorldEventBridgeSnapshot;
    if (candidate?.version === 1 && hasFeedShape(candidate.feed) &&
      isFreshSnapshot(candidate, scope === "vision-ntfy" ? Infinity : BRIDGE_MAX_AGE_MS)) {
      callback(candidate);
    }
  };

  let channel: BroadcastChannel | null = null;
  try {
    if ("BroadcastChannel" in window) {
      channel = new BroadcastChannel(getScopedChannelName(scope));
      channel.addEventListener("message", (event) => handleSnapshot(event.data));
    }
  } catch {
    channel = null;
  }

  const storageListener = (event: StorageEvent) => {
    if (event.key !== getScopedStorageKey(scope) || !event.newValue) {
      return;
    }

    try {
      handleSnapshot(JSON.parse(event.newValue));
    } catch {
      // Ignore malformed bridge messages from browser storage.
    }
  };

  window.addEventListener("storage", storageListener);

  return () => {
    window.removeEventListener("storage", storageListener);
    channel?.close();
  };
};
