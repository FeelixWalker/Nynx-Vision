import { useEffect, useMemo, useState } from "react";
import {
  readWorldEventBridge,
  subscribeWorldEventBridge,
  writeWorldEventBridge,
  type WorldEventBridgeScope,
} from "../utils/worldEventBridge";
import {
  fetchWorldEventFeed,
  getAlphaActivity,
  reconcileWorldEventFeed,
  type WorldEventFeed,
} from "../utils/worldEvents";
import { mergeAlphapediaNtfyEvent, subscribeAlphapediaNtfy } from "../utils/alphapediaNtfy";
import { isStandaloneVision, listenToPersonalTopics, PERSONAL_FEED_SCOPE } from "../overlay/personalNtfy";

type FeedStatus = "loading" | "ready" | "fallback" | "error";

interface UseWorldEventFeedResult {
  feed: WorldEventFeed | null;
  status: FeedStatus;
  error: string;
  isChecking: boolean;
  checkedAt: Date | null;
  loadedAt: Date | null;
  refresh: () => Promise<void>;
  manualRefresh: () => Promise<WorldEventManualRefreshResult>;
  manualRefreshAvailableAtMs: number;
}

export interface WorldEventManualRefreshResult {
  ok: boolean;
  reason?: "cooldown" | "error";
  retryAtMs?: number;
  error?: string;
}

type FeedSnapshot = Omit<UseWorldEventFeedResult, "refresh" | "manualRefresh">;
type FeedSubscriber = (snapshot: FeedSnapshot) => void;

interface SharedFeedStore {
  scope: WorldEventBridgeScope;
  snapshot: FeedSnapshot;
  subscribers: Set<FeedSubscriber>;
  ntfyUnsubscribe: (() => void) | null;
  bridgeUnsubscribe: (() => void) | null;
  resumeUnsubscribe: (() => void) | null;
  refreshPromise: Promise<void> | null;
  lastLiveAtMs: number;
  refresh: () => Promise<void>;
  manualRefresh: () => Promise<WorldEventManualRefreshResult>;
  subscribe: (subscriber: FeedSubscriber) => () => void;
}

const sharedStores = new Map<string, SharedFeedStore>();
const MANUAL_REFRESH_STORAGE_KEY = "pokemmo-alpha-manual-refresh-v1";
export const WORLD_EVENT_MANUAL_REFRESH_COOLDOWN_MS = 3 * 60 * 1000;

const readManualRefreshAvailableAt = () => {
  try {
    const lastRefreshAt = Number(window.localStorage.getItem(MANUAL_REFRESH_STORAGE_KEY));
    return Number.isFinite(lastRefreshAt) && lastRefreshAt > 0
      ? lastRefreshAt + WORLD_EVENT_MANUAL_REFRESH_COOLDOWN_MS
      : 0;
  } catch {
    return 0;
  }
};

export const isAlphaFeedCurrent = (feed: WorldEventFeed | null, now = Date.now()) =>
  Boolean(feed?.alpha && getAlphaActivity(feed.alpha, now).isActive);

const getInitialSnapshot = (scope: WorldEventBridgeScope): FeedSnapshot => {
  const bridgeSnapshot = scope === PERSONAL_FEED_SCOPE ? readWorldEventBridge(scope, Infinity) : readWorldEventBridge(scope);
  const initialFeed = bridgeSnapshot
    ? reconcileWorldEventFeed(null, bridgeSnapshot.feed)
    : null;

  return {
    feed: initialFeed,
    status: bridgeSnapshot ? "fallback" : "loading",
    error: "",
    isChecking: false,
    checkedAt: bridgeSnapshot ? new Date(bridgeSnapshot.checkedAtMs) : null,
    loadedAt: bridgeSnapshot ? new Date(bridgeSnapshot.checkedAtMs) : null,
    manualRefreshAvailableAtMs: readManualRefreshAvailableAt(),
  };
};

const getWorldEventStore = (scope: WorldEventBridgeScope): SharedFeedStore => {
  const localOnly = scope === PERSONAL_FEED_SCOPE;
  const storeKey = scope;
  const existing = sharedStores.get(storeKey);
  if (existing) {
    return existing;
  }

  const store: SharedFeedStore = {
    scope,
    snapshot: getInitialSnapshot(scope),
    subscribers: new Set(),
    ntfyUnsubscribe: null,
    bridgeUnsubscribe: null,
    resumeUnsubscribe: null,
    refreshPromise: null,
    lastLiveAtMs: 0,
    refresh: async () => {},
    manualRefresh: async () => ({ ok: false, reason: "error" }),
    subscribe: () => () => {},
  };

  const emit = () => {
    for (const subscriber of store.subscribers) {
      subscriber(store.snapshot);
    }
  };

  const updateSnapshot = (next: Partial<FeedSnapshot>) => {
    store.snapshot = {
      ...store.snapshot,
      ...next,
    };
    emit();
  };

  const refresh = async () => {
    if (localOnly) {
      const snapshot = readWorldEventBridge(scope, Infinity);
      updateSnapshot({
        feed: snapshot?.feed ?? null,
        loadedAt: snapshot ? new Date(snapshot.checkedAtMs) : null,
        checkedAt: new Date(),
        status: "ready",
        error: "",
        manualRefreshAvailableAtMs: 0,
      });
      return;
    }
    if (store.refreshPromise) {
      return store.refreshPromise;
    }

    const refreshStartedAtMs = Date.now();
    updateSnapshot({
      isChecking: true,
      status: store.snapshot.status === "ready" ? store.snapshot.status : "loading",
    });

    store.refreshPromise = (async () => {
      try {
        const nextFeed = await fetchWorldEventFeed();
        if (store.lastLiveAtMs > refreshStartedAtMs) {
          return;
        }
        const checked = new Date();

        if (nextFeed.sourceMode === "snapshot") {
          const bridgeSnapshot = readWorldEventBridge(scope);
          if (bridgeSnapshot) {
            const bridgedAt = new Date(bridgeSnapshot.checkedAtMs);
            updateSnapshot({
              feed: bridgeSnapshot.feed,
              checkedAt: checked,
              loadedAt: bridgedAt,
              error: "Live source reconnecting. Keeping latest live update visible.",
              status: "fallback",
            });
            return;
          }

          const isDesktop = Boolean(window.pokemmoDesktop?.isElectron);
          updateSnapshot({
            feed: store.snapshot.feed ?? nextFeed,
            checkedAt: checked,
            loadedAt: store.snapshot.loadedAt ?? (typeof nextFeed.cachedReceivedAtMs === "number" && nextFeed.cachedReceivedAtMs <= checked.getTime() + 1000 ? new Date(nextFeed.cachedReceivedAtMs) : null),
            error: isDesktop
              ? "Live source reconnecting. Keeping latest live update visible."
              : "Live source reconnecting through local bridge.",
            status: "fallback",
          });
          return;
        }

        const reconciledFeed = reconcileWorldEventFeed(store.snapshot.feed, nextFeed, checked.getTime());
        writeWorldEventBridge(reconciledFeed, checked.getTime(), scope);
        void window.pokemmoDesktop?.notifyDiscordWorldEvent?.(reconciledFeed).catch(() => {
          // Discord alerts are optional; the live tracker should stay quiet if posting fails.
        });
        updateSnapshot({
          feed: reconciledFeed,
          checkedAt: checked,
          loadedAt: checked,
          error: "",
          status: "ready",
        });
      } catch (nextError) {
        if (store.lastLiveAtMs > refreshStartedAtMs) {
          return;
        }
        const checked = new Date();
        const message = nextError instanceof Error ? nextError.message : "";
        const isDesktop = Boolean(window.pokemmoDesktop?.isElectron);
        const bridgeSnapshot = readWorldEventBridge(scope);

        if (bridgeSnapshot) {
          const bridgedAt = new Date(bridgeSnapshot.checkedAtMs);
          updateSnapshot({
            feed: bridgeSnapshot.feed,
            checkedAt: checked,
            loadedAt: bridgedAt,
            error: "Live source reconnecting. Keeping latest live update visible.",
            status: "fallback",
          });
          return;
        }

        if (store.snapshot.feed) {
          updateSnapshot({
            checkedAt: checked,
            loadedAt: store.snapshot.loadedAt,
            error: "Live source reconnecting. Keeping latest live update visible.",
            status: "fallback",
          });
          return;
        }

        updateSnapshot({
          checkedAt: checked,
          error:
            !isDesktop && (message === "Failed to fetch" || /502|bad gateway|tracker source/i.test(message))
              ? "Waiting for live tracker through the local bridge."
              : message === "Failed to fetch"
                ? isDesktop
                  ? "Waiting for live tracker."
                  : "Waiting for live tracker through the local bridge."
                : message || "Tracker source is unavailable.",
          status: "error",
        });
      } finally {
        store.refreshPromise = null;
        updateSnapshot({ isChecking: false });
      }
    })();

    return store.refreshPromise;
  };

  const applyLiveFeed = (nextFeed: WorldEventFeed, receivedAtMs = Date.now()) => {
    const safeReceivedAtMs = Number.isFinite(receivedAtMs) ? receivedAtMs : Date.now();
    if (safeReceivedAtMs < store.lastLiveAtMs) {
      return;
    }

    store.lastLiveAtMs = Math.max(store.lastLiveAtMs, safeReceivedAtMs);
    const checked = new Date(safeReceivedAtMs);
    const reconciledFeed = reconcileWorldEventFeed(store.snapshot.feed, nextFeed, checked.getTime());
    writeWorldEventBridge(reconciledFeed, checked.getTime(), scope);
    void window.pokemmoDesktop?.notifyDiscordWorldEvent?.(reconciledFeed).catch(() => {
      // Discord alerts are optional; the official feed should continue if posting fails.
    });
    updateSnapshot({
      feed: reconciledFeed,
      checkedAt: checked,
      loadedAt: checked,
      error: "",
      status: "ready",
    });
  };

  const manualRefresh = async (): Promise<WorldEventManualRefreshResult> => {
    if (localOnly) {
      await refresh();
      return store.snapshot.feed ? { ok: true } : { ok: false, reason: "error", error: "No saved ntfy reports yet. Check Events & Sprites for alert options." };
    }
    const now = Date.now();
    const availableAtMs = Math.max(store.snapshot.manualRefreshAvailableAtMs, readManualRefreshAvailableAt());
    if (now < availableAtMs) {
      updateSnapshot({ manualRefreshAvailableAtMs: availableAtMs });
      return { ok: false, reason: "cooldown", retryAtMs: availableAtMs };
    }

    const retryAtMs = now + WORLD_EVENT_MANUAL_REFRESH_COOLDOWN_MS;
    try {
      window.localStorage.setItem(MANUAL_REFRESH_STORAGE_KEY, String(now));
    } catch {
      // The shared in-memory store still enforces the cooldown for this window.
    }
    updateSnapshot({ manualRefreshAvailableAtMs: retryAtMs });
    try {
      await refresh();
      return store.snapshot.status === "ready" && store.snapshot.feed?.sourceMode === "live"
        ? { ok: true, retryAtMs }
        : { ok: false, reason: "error", retryAtMs, error: store.snapshot.error || "Live refresh unavailable. Keeping cached data." };
    } catch (error) {
      return {
        ok: false,
        reason: "error",
        retryAtMs,
        error: error instanceof Error ? error.message : "Could not refresh Alpha data.",
      };
    }
  };

  const start = () => {
    if (localOnly) {
      if (!store.bridgeUnsubscribe) {
        store.bridgeUnsubscribe = subscribeWorldEventBridge(() => { void refresh(); }, scope);
        const params = new URLSearchParams(location.search);
        if (params.get("manager") !== "1" && !params.has("presetPreview")) {
          store.ntfyUnsubscribe = listenToPersonalTopics();
        }
        void refresh();
      }
      return;
    }
    if (!store.resumeUnsubscribe) {
      const resume = () => {
        if (document.visibilityState !== "hidden" && Date.now() - (store.snapshot.checkedAt?.getTime() ?? 0) > WORLD_EVENT_MANUAL_REFRESH_COOLDOWN_MS) void refresh();
      };
      window.addEventListener("focus", resume); window.addEventListener("online", resume); document.addEventListener("visibilitychange", resume);
      store.resumeUnsubscribe = () => { window.removeEventListener("focus", resume); window.removeEventListener("online", resume); document.removeEventListener("visibilitychange", resume); };
    }
    if (!store.ntfyUnsubscribe) {
      store.ntfyUnsubscribe = subscribeAlphapediaNtfy({
        onEvent: (event) => {
          const nextFeed = mergeAlphapediaNtfyEvent(store.snapshot.feed, event);
          applyLiveFeed(nextFeed, Date.now());
        },
        onStatus: (status) => {
          if (status === "Connected") {
            // A connected transport does not confirm that cached event data is current.
            return;
          }
          if (status === "Reconnecting" && store.snapshot.feed) {
            updateSnapshot({
              error: "Official Alphapedia feed reconnecting. Keeping the latest update visible.",
              status: "fallback",
            });
          }
        },
      });
      void refresh();
    }

    if (!store.bridgeUnsubscribe) {
      store.bridgeUnsubscribe = subscribeWorldEventBridge((snapshot) => {
        if (snapshot.checkedAtMs < (store.snapshot.loadedAt?.getTime() ?? 0)) return;
        store.lastLiveAtMs = Math.max(store.lastLiveAtMs, snapshot.checkedAtMs);
        const checked = new Date(snapshot.checkedAtMs);
        const reconciledFeed = reconcileWorldEventFeed(store.snapshot.feed, snapshot.feed, snapshot.checkedAtMs);
        updateSnapshot({
          feed: reconciledFeed,
          checkedAt: checked,
          loadedAt: checked,
          error: "",
          status: "ready",
        });
      }, scope);
    }
  };

  const stop = () => {
    if (store.subscribers.size > 0) {
      return;
    }

    store.ntfyUnsubscribe?.();
    store.ntfyUnsubscribe = null;

    store.bridgeUnsubscribe?.();
    store.bridgeUnsubscribe = null;
    store.resumeUnsubscribe?.();
    store.resumeUnsubscribe = null;
  };

  store.refresh = refresh;
  store.manualRefresh = manualRefresh;
  store.subscribe = (subscriber) => {
    store.subscribers.add(subscriber);
    subscriber(store.snapshot);
    start();

    return () => {
      store.subscribers.delete(subscriber);
      stop();
    };
  };

  sharedStores.set(storeKey, store);
  return store;
};

export function useWorldEventFeed(
  scope: WorldEventBridgeScope = "app",
): UseWorldEventFeedResult {
  const resolvedScope = isStandaloneVision() ? PERSONAL_FEED_SCOPE : scope;
  const store = useMemo(() => getWorldEventStore(resolvedScope), [resolvedScope]);
  const [snapshot, setSnapshot] = useState(() => store.snapshot);

  useEffect(() => store.subscribe(setSnapshot), [store]);

  return {
    ...snapshot,
    refresh: store.refresh,
    manualRefresh: store.manualRefresh,
  };
}
