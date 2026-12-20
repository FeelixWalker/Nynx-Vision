import {
  formatAlphaDuration,
  getNextEstimatedAlphaWindow,
  SWARM_DURATION_MS,
  type CurrentAlphaEvent,
  type SwarmEvent,
  type WorldEventFeed,
} from "./worldEvents";

export const ALPHAPEDIA_NTFY_SERVER = "https://ntfy.pokemmotools.org";
export const ALPHAPEDIA_ALPHA_TOPIC = "alphapings";
export const ALPHAPEDIA_SWARM_TOPIC = "swarmpings";
export const ALPHAPEDIA_NTFY_SETTINGS_KEY = "pokemmo-alphapedia-ntfy-settings-v1";
export const ALPHAPEDIA_NTFY_SETTINGS_EVENT = "pokemmo-alphapedia-ntfy-settings-change";
export const ALPHAPEDIA_NTFY_CURSOR_KEY = "pokemmo-alphapedia-ntfy-cursor-v1";

export interface AlphapediaNtfySettingsState {
  alphaEnabled: boolean;
  swarmEnabled: boolean;
}

export type AlphapediaNtfyEvent =
  | { kind: "alpha"; id: string; receivedAtMs: number; alpha: CurrentAlphaEvent }
  | { kind: "swarm"; id: string; receivedAtMs: number; swarm: SwarmEvent };

interface NtfyAction {
  label?: unknown;
  url?: unknown;
}

interface NtfyMessage {
  id?: unknown;
  time?: unknown;
  event?: unknown;
  topic?: unknown;
  title?: unknown;
  message?: unknown;
  actions?: unknown;
}

interface NtfyCursor {
  id: string;
  receivedAtMs: number;
}

type NtfyCursorMap = Partial<Record<typeof ALPHAPEDIA_ALPHA_TOPIC | typeof ALPHAPEDIA_SWARM_TOPIC, NtfyCursor>>;

const DEFAULT_SETTINGS: AlphapediaNtfySettingsState = {
  alphaEnabled: true,
  swarmEnabled: true,
};

const cleanText = (value: unknown) => String(value ?? "").replace(/\s+/gu, " ").trim();

const parseSettings = (value: unknown): AlphapediaNtfySettingsState => {
  const candidate = value && typeof value === "object" ? value as Partial<AlphapediaNtfySettingsState> : {};
  return {
    alphaEnabled: candidate.alphaEnabled !== false,
    swarmEnabled: candidate.swarmEnabled !== false,
  };
};

export const readAlphapediaNtfySettings = () => {
  try {
    return parseSettings(JSON.parse(window.localStorage.getItem(ALPHAPEDIA_NTFY_SETTINGS_KEY) ?? "{}"));
  } catch {
    return DEFAULT_SETTINGS;
  }
};

export const saveAlphapediaNtfySettings = (settings: AlphapediaNtfySettingsState) => {
  const next = parseSettings(settings);
  try {
    window.localStorage.setItem(ALPHAPEDIA_NTFY_SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // The current window still receives the change event if storage is unavailable.
  }
  window.dispatchEvent(new CustomEvent(ALPHAPEDIA_NTFY_SETTINGS_EVENT, { detail: next }));
  return next;
};

export const getAlphapediaNtfyTopicUrl = (topic: string) =>
  `${ALPHAPEDIA_NTFY_SERVER}/${encodeURIComponent(topic)}`;

const readNtfyCursors = (): NtfyCursorMap => {
  try {
    const value = JSON.parse(window.localStorage.getItem(ALPHAPEDIA_NTFY_CURSOR_KEY) ?? "{}");
    return value && typeof value === "object" ? value as NtfyCursorMap : {};
  } catch {
    return {};
  }
};

const saveNtfyCursor = (topic: string, event: AlphapediaNtfyEvent) => {
  if (topic !== ALPHAPEDIA_ALPHA_TOPIC && topic !== ALPHAPEDIA_SWARM_TOPIC) return;
  const cursors = readNtfyCursors();
  const current = cursors[topic];
  if (current?.receivedAtMs && current.receivedAtMs > event.receivedAtMs) return;
  cursors[topic] = { id: event.id, receivedAtMs: event.receivedAtMs };
  try {
    window.localStorage.setItem(ALPHAPEDIA_NTFY_CURSOR_KEY, JSON.stringify(cursors));
  } catch {
    // Catch-up still works for this session through the in-memory de-duplication set.
  }
};

const parseMessageUrl = (message: NtfyMessage) => {
  const actions = Array.isArray(message.actions) ? message.actions as NtfyAction[] : [];
  const preferred = actions.find((action) => cleanText(action.label).toLowerCase().includes("open in alphapedia")) ?? actions[0];
  const rawUrl = cleanText(preferred?.url);
  try {
    return rawUrl ? new URL(rawUrl) : null;
  } catch {
    return null;
  }
};

const parseTimestampSeconds = (value: unknown) => {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 0;
};

export const parseAlphapediaNtfyMessage = (value: unknown): AlphapediaNtfyEvent | null => {
  const message = value && typeof value === "object" ? value as NtfyMessage : null;
  if (!message || cleanText(message.event).toLowerCase() !== "message") return null;

  const topic = cleanText(message.topic).toLowerCase();
  const kind = topic === ALPHAPEDIA_ALPHA_TOPIC
    ? "alpha"
    : topic === ALPHAPEDIA_SWARM_TOPIC
      ? "swarm"
      : null;
  const pokemon = cleanText(message.title);
  if (!kind || !pokemon) return null;

  const href = parseMessageUrl(message);
  const lines = String(message.message ?? "").split(/\r?\n/gu).map(cleanText).filter(Boolean);
  const region = cleanText(href?.searchParams.get("region")) || lines[0] || "";
  const location = cleanText(href?.searchParams.get("location")) || lines[1] || "";
  const startedAtMs = parseTimestampSeconds(message.time) || Date.now();
  const expiresAtMs = parseTimestampSeconds(href?.searchParams.get("timestamp")) ||
    startedAtMs + (kind === "alpha" ? 75 * 60 * 1000 : SWARM_DURATION_MS);
  const id = cleanText(message.id) || `${topic}-${startedAtMs}`;
  const url = href?.toString() || `${ALPHAPEDIA_NTFY_SERVER}/${topic}`;
  const ageMs = Math.max(0, Date.now() - startedAtMs);

  if (kind === "alpha") {
    const actions = Array.isArray(message.actions) ? message.actions as NtfyAction[] : [];
    const callerAction = actions.find((action) => cleanText(action.label).toLowerCase().startsWith("call made by"));
    return {
      kind,
      id,
      receivedAtMs: startedAtMs,
      alpha: {
        name: pokemon,
        imageUrl: "",
        time: new Date(startedAtMs).toLocaleString([], { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }),
        age: formatAlphaDuration(ageMs),
        region,
        location,
        caller: cleanText(callerAction?.label).replace(/^call made by\s*/iu, ""),
        href: url,
        hasData: true,
        startedAtMs,
        expiresAtMs,
      },
    };
  }

  return {
    kind,
    id,
    receivedAtMs: startedAtMs,
    swarm: {
      region,
      pokemon,
      location,
      age: `${formatAlphaDuration(ageMs)} ago`,
      ageMs,
      isActive: Date.now() <= expiresAtMs,
      expiresAtMs,
      iconUrl: "",
      href: url,
    },
  };
};

export const mergeAlphapediaNtfyEvent = (
  current: WorldEventFeed | null,
  event: AlphapediaNtfyEvent,
): WorldEventFeed => {
  const base: WorldEventFeed = current ?? {
    alpha: null,
    slots: [],
    swarms: [],
    phenos: [],
    nowLabel: "",
    timeZoneLabel: Intl.DateTimeFormat().resolvedOptions().timeZone,
    sourceUrl: "https://alpha.pokemmotools.org",
    sourceMode: "live",
    nextAlphaWindow: null,
    history: [],
  };
  const checkedLabel = `Alphapedia ntfy ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;

  if (event.kind === "alpha") {
    const nextAlphaWindow = getNextEstimatedAlphaWindow(event.alpha);
    return {
      ...base,
      alpha: event.alpha,
      slots: nextAlphaWindow ? [nextAlphaWindow] : base.slots,
      nextAlphaWindow,
      nowLabel: checkedLabel,
      sourceUrl: event.alpha.href,
      sourceMode: "live",
    };
  }

  const duplicateKey = (swarm: SwarmEvent) =>
    `${swarm.pokemon}|${swarm.region}|${swarm.location}`.toLocaleLowerCase();
  const nextSwarms = [event.swarm, ...base.swarms.filter((swarm) => duplicateKey(swarm) !== duplicateKey(event.swarm))]
    .slice(0, 12);
  return {
    ...base,
    swarms: nextSwarms,
    nowLabel: checkedLabel,
    sourceUrl: event.swarm.href,
    sourceMode: "live",
  };
};

export const subscribeAlphapediaNtfy = ({
  onEvent,
  onStatus,
}: {
  onEvent: (event: AlphapediaNtfyEvent) => void;
  onStatus?: (status: string) => void;
}) => {
  let sources: EventSource[] = [];
  let active = true;
  const processedIds = new Set<string>();
  const connectedTopics = new Set<string>();

  const applyMessage = (topic: string, payload: unknown, catchUp = false) => {
    const parsed = parseAlphapediaNtfyMessage(payload);
    if (!parsed || processedIds.has(parsed.id)) return;
    if (catchUp && readNtfyCursors()[topic as keyof NtfyCursorMap]?.id === parsed.id) return;
    processedIds.add(parsed.id);
    saveNtfyCursor(topic, parsed);
    onEvent(parsed);
  };

  const fetchCatchUp = async (topic: string) => {
    const request = async (since: string) => {
      const url = new URL(`${getAlphapediaNtfyTopicUrl(topic)}/json`);
      url.searchParams.set("poll", "1");
      url.searchParams.set("since", since);
      const response = await fetch(url, { cache: "no-store", headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`${topic} catch-up returned ${response.status}.`);
      return response.text();
    };

    const text = await request("12h");
    if (!active) return;
    for (const line of text.trim().split(/\r?\n/gu).filter(Boolean)) {
      try {
        applyMessage(topic, JSON.parse(line), true);
      } catch {
        // Ignore malformed or non-message cache rows.
      }
    }
  };

  const closeSources = () => {
    for (const source of sources) source.close();
    sources = [];
  };

  const openSources = () => {
    closeSources();
    connectedTopics.clear();
    if (!active || typeof EventSource === "undefined") return;
    const settings = readAlphapediaNtfySettings();
    const topics = [
      settings.alphaEnabled ? ALPHAPEDIA_ALPHA_TOPIC : "",
      settings.swarmEnabled ? ALPHAPEDIA_SWARM_TOPIC : "",
    ].filter(Boolean);
    if (!topics.length) {
      onStatus?.("Disabled");
      return;
    }

    onStatus?.("Connecting");
    for (const topic of topics) {
      const source = new EventSource(`${getAlphapediaNtfyTopicUrl(topic)}/sse`);
      source.onopen = () => {
        connectedTopics.add(topic);
        onStatus?.(connectedTopics.size >= topics.length ? "Connected" : "Connecting");
        void fetchCatchUp(topic).catch(() => {
          // The live stream remains useful if cached-message recovery is unavailable.
        });
      };
      source.onmessage = (messageEvent) => {
        try {
          applyMessage(topic, JSON.parse(messageEvent.data));
        } catch {
          // Ignore keepalives or malformed third-party messages.
        }
      };
      source.onerror = () => {
        connectedTopics.delete(topic);
        onStatus?.("Reconnecting");
      };
      sources.push(source);
    }
  };

  const settingsListener = () => openSources();
  const storageListener = (event: StorageEvent) => {
    if (event.key === ALPHAPEDIA_NTFY_SETTINGS_KEY) openSources();
  };
  window.addEventListener(ALPHAPEDIA_NTFY_SETTINGS_EVENT, settingsListener);
  window.addEventListener("storage", storageListener);
  openSources();

  return () => {
    active = false;
    closeSources();
    window.removeEventListener(ALPHAPEDIA_NTFY_SETTINGS_EVENT, settingsListener);
    window.removeEventListener("storage", storageListener);
  };
};

export const testAlphapediaNtfyFeeds = async (settings = readAlphapediaNtfySettings()) => {
  const topics = [
    settings.alphaEnabled ? ALPHAPEDIA_ALPHA_TOPIC : "",
    settings.swarmEnabled ? ALPHAPEDIA_SWARM_TOPIC : "",
  ].filter(Boolean);
  if (!topics.length) throw new Error("Turn on Alphas or Swarms first.");

  const events = await Promise.all(topics.map(async (topic) => {
    const url = `${getAlphapediaNtfyTopicUrl(topic)}/json?poll=1&since=latest`;
    const response = await fetch(url, { cache: "no-store", headers: { Accept: "application/json" } });
    if (response.status === 429) {
      throw new Error("Alphapedia is limiting repeated connection tests. Your saved live feeds will keep reconnecting automatically.");
    }
    if (!response.ok) throw new Error(`${topic} returned ${response.status}.`);
    const text = await response.text();
    const messages = text.trim().split(/\r?\n/gu).filter(Boolean);
    const latest = messages[messages.length - 1];
    const event = latest ? parseAlphapediaNtfyMessage(JSON.parse(latest)) : null;
    if (!event) throw new Error(`${topic} did not return a notification.`);
    return event;
  }));

  for (const event of events) {
    saveNtfyCursor(event.kind === "alpha" ? ALPHAPEDIA_ALPHA_TOPIC : ALPHAPEDIA_SWARM_TOPIC, event);
  }
  return events;
};
