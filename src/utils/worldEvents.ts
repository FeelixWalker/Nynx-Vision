export type WorldEventFeedKind = "landing-status" | "pheno-spawn-data" | "alpha-spawn-data";
import { isPhoneEdition, isWebEdition } from "./appEdition";

export interface AlphaStatusPayload {
  __nynxCachedAtMs?: number;
  __nynxCached?: boolean;
  latest_ping_value?: string;
  latest_ping_value_text?: string;
  latest_ping_raw?: string;
  latest_ping_image_url?: string;
  pokemon_image_class?: string;
  latest_ping_time?: string;
  latest_ping_details_html?: string;
  time_slots_section_html?: string;
  swarm_section_html?: string;
  now_label?: string;
  tz_label?: string;
  latest_ping_has_data?: string;
  latest_ping_age?: string;
}

export interface AlphaEventSourceDetails {
  region: string;
  location: string;
  locationNotes: string;
  mapLink: string;
  hms: string[];
  eggGroups: string[];
  maleRatio: string;
  ability: string;
  moveset: string[];
  notes: string[];
  tier: number | null;
}

export interface CurrentAlphaEvent {
  name: string;
  imageUrl: string;
  time: string;
  age: string;
  region: string;
  location: string;
  caller: string;
  href: string;
  hasData: boolean;
  startedAtMs: number;
  expiresAtMs: number;
  sourceDetails?: AlphaEventSourceDetails;
}

export interface AlphaTimeSlot {
  label: string;
  window: string;
  status: string;
  isCurrent: boolean;
}

export interface AlphaSpawnWindow {
  startMs: number;
  endMs: number;
  label: string;
  window: string;
  status: string;
  isCurrent: boolean;
}

export interface SwarmEvent {
  region: string;
  pokemon: string;
  location: string;
  age: string;
  ageMs: number | null;
  isActive: boolean;
  expiresAtMs?: number;
  iconUrl: string;
  href: string;
}

export interface WorldEventHistoryEntry {
  id: string;
  kind: "alpha" | "swarm";
  pokemon: string;
  region: string;
  location: string;
  startedAtMs: number;
  expiresAtMs: number;
  href: string;
}

export interface PhenoEntry {
  id: string;
  type: string;
  region: string;
  location: string;
  specificLocation: string;
  pokemon: string[];
  mapLink: string;
  imageUrl: string;
  imageFileName: string;
  localImageUrl: string;
  images?: { sourceUrl: string; localUrl: string }[];
  hms: string[];
  notes: string[];
}

export interface WorldEventFeed {
  cachedReceivedAtMs?: number;
  alpha: CurrentAlphaEvent | null;
  slots: AlphaTimeSlot[];
  swarms: SwarmEvent[];
  phenos: PhenoEntry[];
  nowLabel: string;
  timeZoneLabel: string;
  sourceUrl: string;
  sourceMode: "live" | "snapshot";
  snapshotLabel?: string;
  nextAlphaWindow?: AlphaSpawnWindow | null;
  history?: WorldEventHistoryEntry[];
}

const SOURCE_ORIGIN = "https://alpha.pokemmotools.org";
const LOCAL_PROXY_PREFIX = "/api/alpha-tools";
const DESKTOP_BRIDGE_ORIGIN = "http://127.0.0.1:51873";
const LOCAL_ASSET_BASE_URL = import.meta.env.BASE_URL || "/";
const ALPHA_DURATION_MS = 75 * 60 * 1000;
export const SWARM_DURATION_MS = 25 * 60 * 1000;
export const WORLD_EVENT_HISTORY_WINDOW_MS = 12 * 60 * 60 * 1000;
const WORLD_EVENT_HISTORY_STORAGE_KEY = "pokemmo-world-event-history-v1";
const ALPHA_SLOT_WINDOWS_UTC = [
  { start: 0, end: 4 * 60 + 45 },
  { start: 6 * 60, end: 10 * 60 + 45 },
  { start: 12 * 60, end: 16 * 60 + 45 },
  { start: 18 * 60, end: 22 * 60 + 45 },
];

const endpointPaths: Record<WorldEventFeedKind, string> = {
  "landing-status": "/api/landing-status",
  "pheno-spawn-data": "/api/pheno-spawn-data",
  "alpha-spawn-data": "/api/alpha-spawn-data",
};

const localEndpointPaths: Record<WorldEventFeedKind, string> = {
  "landing-status": `${LOCAL_PROXY_PREFIX}/landing-status`,
  "pheno-spawn-data": `${LOCAL_PROXY_PREFIX}/pheno-spawn-data`,
  "alpha-spawn-data": `${LOCAL_PROXY_PREFIX}/alpha-spawn-data`,
};

const desktopBridgeEndpointPaths: Record<WorldEventFeedKind, string> = {
  "landing-status": `${DESKTOP_BRIDGE_ORIGIN}${LOCAL_PROXY_PREFIX}/landing-status`,
  "pheno-spawn-data": `${DESKTOP_BRIDGE_ORIGIN}${LOCAL_PROXY_PREFIX}/pheno-spawn-data`,
  "alpha-spawn-data": `${DESKTOP_BRIDGE_ORIGIN}${LOCAL_PROXY_PREFIX}/alpha-spawn-data`,
};

const cleanText = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();

const parseRelativeAgeMs = (value: string) => {
  const text = cleanText(value).toLowerCase();
  if (!text) {
    return null;
  }

  if (/\b(now|just)\b/.test(text)) {
    return 0;
  }

  let totalMs = 0;
  let matchedDuration = false;
  const pattern = /(\d+)\s*(day|days|hour|hours|hr|hrs|minute|minutes|min|mins|second|seconds|sec|secs)\b/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text))) {
    matchedDuration = true;
    const amount = Number(match[1]);
    const unit = match[2];
    if (!Number.isFinite(amount)) {
      continue;
    }

    if (unit.startsWith("day")) {
      totalMs += amount * 24 * 60 * 60 * 1000;
    } else if (unit.startsWith("hour") || unit.startsWith("hr")) {
      totalMs += amount * 60 * 60 * 1000;
    } else if (unit.startsWith("minute") || unit.startsWith("min")) {
      totalMs += amount * 60 * 1000;
    } else {
      totalMs += amount * 1000;
    }
  }

  return matchedDuration ? totalMs : null;
};

const absolutize = (href: string) => {
  if (!href) {
    return SOURCE_ORIGIN;
  }

  try {
    return new URL(href, SOURCE_ORIGIN).toString();
  } catch {
    return SOURCE_ORIGIN;
  }
};

const parseFragment = (html: string) =>
  new DOMParser().parseFromString(`<main>${html}</main>`, "text/html");

const readDataAttr = (root: Document, attributeName: string) => {
  const element = root.querySelector(`[${attributeName}]`);
  return element?.getAttribute(attributeName) ?? cleanText(element?.textContent);
};

const parseTrackerDateMs = (value: string) => {
  const cleaned = cleanText(value);
  const match = cleaned.match(
    /^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2}).*?UTC([+-]\d{2}:\d{2})/,
  );

  if (match) {
    const parsed = Date.parse(`${match[1]}T${match[2]}${match[3]}`);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  const parsed = Date.parse(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
};

const getUtcDayStartMs = (milliseconds: number) => {
  const date = new Date(milliseconds);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
};

const buildAlphaSlot = (dayStartMs: number, index: number) => ({
  index,
  dayStartMs,
  startMs: dayStartMs + ALPHA_SLOT_WINDOWS_UTC[index].start * 60 * 1000,
  endMs: dayStartMs + ALPHA_SLOT_WINDOWS_UTC[index].end * 60 * 1000,
});

const getAlphaSlotForTime = (milliseconds: number) => {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) {
    return null;
  }

  const dayStartMs = getUtcDayStartMs(milliseconds);
  const minutes = Math.floor((milliseconds - dayStartMs) / 60000);
  const index = ALPHA_SLOT_WINDOWS_UTC.findIndex((slot) => minutes >= slot.start && minutes <= slot.end);
  return index >= 0 ? buildAlphaSlot(dayStartMs, index) : null;
};

const formatAlphaWindowClock = (milliseconds: number) =>
  new Date(milliseconds).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export const getNextEstimatedAlphaWindow = (latestAlpha?: CurrentAlphaEvent | null): AlphaSpawnWindow | null => {
  const now = Date.now();
  const todayStartMs = getUtcDayStartMs(now);
  const windows = [
    ...ALPHA_SLOT_WINDOWS_UTC.map((_slot, index) => buildAlphaSlot(todayStartMs, index)),
    ...ALPHA_SLOT_WINDOWS_UTC.map((_slot, index) => buildAlphaSlot(todayStartMs + 24 * 60 * 60 * 1000, index)),
  ];
  const currentWindow = windows.find((slot) => now >= slot.startMs && now <= slot.endMs);
  const latestAlphaWindow = getAlphaSlotForTime(latestAlpha?.startedAtMs ?? 0);

  let targetWindow =
    currentWindow &&
    !(
      latestAlphaWindow &&
      latestAlphaWindow.index === currentWindow.index &&
      latestAlphaWindow.dayStartMs === currentWindow.dayStartMs
    )
      ? currentWindow
      : windows.find((slot) => slot.startMs > (currentWindow?.endMs ?? now));

  targetWindow ??= windows.find((slot) => slot.startMs > now);

  if (!targetWindow) {
    return null;
  }

  const isCurrent = now >= targetWindow.startMs && now <= targetWindow.endMs;
  return {
    startMs: targetWindow.startMs,
    endMs: targetWindow.endMs,
    label: "Next Alpha",
    window: `${formatAlphaWindowClock(targetWindow.startMs)} - ${formatAlphaWindowClock(targetWindow.endMs)}`,
    status: isCurrent ? "current window" : `starts ${formatAlphaWindowClock(targetWindow.startMs)}`,
    isCurrent,
  };
};

export const formatAlphaDuration = (milliseconds: number) => {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  return `${minutes}m ${seconds}s`;
};

export const formatSwarmTimeLeft = (swarm: SwarmEvent, nowMs = Date.now()) => {
  if (!Number.isFinite(swarm.expiresAtMs) || !swarm.expiresAtMs) return "Time unavailable";
  const expiresAtMs = Number(swarm.expiresAtMs);
  if (expiresAtMs <= nowMs) return "Despawned";
  const despawnClock = new Date(expiresAtMs).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  return `Despawns ${despawnClock} · ${formatAlphaDuration(expiresAtMs - nowMs)} left`;
};

export const getAlphaActivity = (alpha: CurrentAlphaEvent | null | undefined, nowMs: number) => {
  if (!alpha?.startedAtMs || !alpha.expiresAtMs) {
    return {
      isActive: false,
      label: alpha?.age ? `Reported ${alpha.age} ago` : "Time unknown",
      tone: "unknown" as const,
    };
  }

  if (nowMs < alpha.startedAtMs) {
    return {
      isActive: false,
      label: `Starts in ${formatAlphaDuration(alpha.startedAtMs - nowMs)}`,
      tone: "upcoming" as const,
    };
  }

  if (nowMs <= alpha.expiresAtMs) {
    return {
      isActive: true,
      label: `${formatAlphaDuration(alpha.expiresAtMs - nowMs)} left`,
      tone: "active" as const,
    };
  }

  return {
    isActive: false,
    label: `Expired ${formatAlphaDuration(nowMs - alpha.expiresAtMs)} ago`,
    tone: "expired" as const,
  };
};

const parseLatestAlpha = (payload: AlphaStatusPayload): CurrentAlphaEvent | null => {
  const details = parseFragment(payload.latest_ping_details_html ?? "");
  const link = details.querySelector("a[href*='alpha-list']");
  const callerText = cleanText(details.querySelector(".ping-by")?.textContent).replace(
    /^Called by\s*/i,
    "",
  );
  const name = cleanText(
    payload.latest_ping_value_text ?? payload.latest_ping_value ?? payload.latest_ping_raw,
  );
  const startedAtMs = parseTrackerDateMs(cleanText(payload.latest_ping_time));

  if (!name && payload.latest_ping_has_data !== "1") {
    return null;
  }

  return {
    name,
    imageUrl: cleanText(payload.latest_ping_image_url),
    time: cleanText(payload.latest_ping_time),
    age: cleanText(payload.latest_ping_age),
    region: readDataAttr(details, "data-region"),
    location: readDataAttr(details, "data-location"),
    caller: callerText,
    href: absolutize(link?.getAttribute("href") ?? "/alpha-list"),
    hasData: payload.latest_ping_has_data !== "0",
    startedAtMs,
    expiresAtMs: startedAtMs ? startedAtMs + ALPHA_DURATION_MS : 0,
  };
};

const parseTimeSlots = (payload: AlphaStatusPayload): AlphaTimeSlot[] => {
  const document = parseFragment(payload.time_slots_section_html ?? "");
  return Array.from(document.querySelectorAll(".time-slot-card")).map((card) => ({
    label: cleanText(card.querySelector(".time-slot-label")?.textContent),
    window: cleanText(card.querySelector(".time-slot-window")?.textContent),
    status: cleanText(card.querySelector(".time-slot-status")?.textContent),
    isCurrent: card.classList.contains("is-current"),
  }));
};

const parseSwarms = (payload: AlphaStatusPayload): SwarmEvent[] => {
  const document = parseFragment(payload.swarm_section_html ?? "");
  return Array.from(document.querySelectorAll(".swarm-region-card")).map((card) => {
    const regionElement = card.querySelector("[data-region]") ?? card.querySelector(".swarm-card-region");
    const pokemonElement = card.querySelector("[data-pokemon]") ?? card.querySelector(".swarm-card-pokemon");
    const locationElement =
      card.querySelector("[data-location]") ?? card.querySelector(".swarm-card-location");

    const age = cleanText(card.querySelector(".swarm-card-age")?.textContent);
    const ageMs = parseRelativeAgeMs(age);
    const observedAtMs = Date.now();
    const despawnElement = card.querySelector(
      ".swarm-card-despawn[data-timedelta], .swarm-card-despawn [data-timedelta]",
    );
    const despawnSeconds = Number(despawnElement?.getAttribute("data-timedelta"));
    const hasExactDespawn = Number.isFinite(despawnSeconds) && despawnSeconds > 0;
    const sourceMarksActive = card.classList.contains("card-active-swarm");
    const expiresAtMs = hasExactDespawn
      ? observedAtMs + despawnSeconds * 1000
      : ageMs === null
        ? undefined
        : observedAtMs - ageMs + SWARM_DURATION_MS;
    const sourceLink = card.querySelector<HTMLAnchorElement>(".swarm-card-link[href]")?.getAttribute("href") ?? "";

    return {
      region: regionElement?.getAttribute("data-region") ?? cleanText(regionElement?.textContent),
      pokemon:
        pokemonElement?.getAttribute("data-pokemon") ?? cleanText(pokemonElement?.textContent),
      location:
        locationElement?.getAttribute("data-location") ?? cleanText(locationElement?.textContent),
      age,
      ageMs,
      isActive: hasExactDespawn ? sourceMarksActive : ageMs !== null && ageMs <= SWARM_DURATION_MS,
      expiresAtMs,
      iconUrl: card.querySelector("img")?.getAttribute("src") ?? "",
      href: absolutize(sourceLink || "/swarm-list"),
    };
  });
};

export const isSwarmEventActive = (swarm: SwarmEvent, now = Date.now()) =>
  swarm.isActive &&
  !/\balpha\b/iu.test(swarm.age) &&
  Number.isFinite(swarm.expiresAtMs) &&
  Boolean(swarm.expiresAtMs) &&
  now < Number(swarm.expiresAtMs);

const getSwarmStartedAtMs = (swarm: SwarmEvent, nowMs: number) => {
  if (Number.isFinite(swarm.expiresAtMs) && swarm.expiresAtMs) {
    return Number(swarm.expiresAtMs) - SWARM_DURATION_MS;
  }
  if (Number.isFinite(swarm.ageMs) && swarm.ageMs !== null) {
    return nowMs - Number(swarm.ageMs);
  }
  return 0;
};

const toAlphaHistoryEntry = (alpha: CurrentAlphaEvent): WorldEventHistoryEntry | null => {
  if (!alpha.startedAtMs || !alpha.expiresAtMs || !alpha.name) return null;
  return {
    // Corrections from Alphapedia keep the original spawn timestamp. Use that
    // occurrence as the identity so a corrected Pokemon/location replaces the
    // earlier report instead of creating a duplicate history row.
    id: `alpha:${alpha.startedAtMs}`,
    kind: "alpha",
    pokemon: alpha.name,
    region: alpha.region,
    location: alpha.location,
    startedAtMs: alpha.startedAtMs,
    expiresAtMs: alpha.expiresAtMs,
    href: alpha.href,
  };
};

const toSwarmHistoryEntry = (swarm: SwarmEvent, nowMs: number): WorldEventHistoryEntry | null => {
  const startedAtMs = getSwarmStartedAtMs(swarm, nowMs);
  const expiresAtMs = Number(swarm.expiresAtMs) || (startedAtMs ? startedAtMs + SWARM_DURATION_MS : 0);
  if (!startedAtMs || !expiresAtMs || !swarm.pokemon) return null;
  return {
    id: `swarm:${startedAtMs}:${swarm.pokemon}:${swarm.region}:${swarm.location}`.toLocaleLowerCase(),
    kind: "swarm",
    pokemon: swarm.pokemon,
    region: swarm.region,
    location: swarm.location,
    startedAtMs,
    expiresAtMs,
    href: swarm.href,
  };
};

const normalizeWorldEventHistory = (entries: unknown, nowMs = Date.now()) => {
  const cutoff = nowMs - WORLD_EVENT_HISTORY_WINDOW_MS;
  const valid = Array.isArray(entries) ? entries : [];
  const unique = new Map<string, WorldEventHistoryEntry>();
  for (const value of valid) {
    const entry = value as Partial<WorldEventHistoryEntry>;
    if (
      (entry.kind !== "alpha" && entry.kind !== "swarm")
      || typeof entry.id !== "string"
      || typeof entry.pokemon !== "string"
      || !Number.isFinite(entry.startedAtMs)
      || Number(entry.startedAtMs) < cutoff
    ) continue;
    const canonicalId = entry.kind === "alpha"
      ? `alpha:${Number(entry.startedAtMs)}`
      : entry.id;
    unique.set(canonicalId, {
      id: canonicalId,
      kind: entry.kind,
      pokemon: entry.pokemon,
      region: typeof entry.region === "string" ? entry.region : "",
      location: typeof entry.location === "string" ? entry.location : "",
      startedAtMs: Number(entry.startedAtMs),
      expiresAtMs: Number.isFinite(entry.expiresAtMs) ? Number(entry.expiresAtMs) : 0,
      href: typeof entry.href === "string" ? entry.href : SOURCE_ORIGIN,
    });
  }
  return [...unique.values()]
    .sort((left, right) => right.startedAtMs - left.startedAtMs)
    .slice(0, 200);
};

export const readWorldEventHistory = (nowMs = Date.now()) => {
  try {
    return normalizeWorldEventHistory(
      JSON.parse(window.localStorage.getItem(WORLD_EVENT_HISTORY_STORAGE_KEY) ?? "[]"),
      nowMs,
    );
  } catch {
    return [];
  }
};

const saveWorldEventHistory = (history: WorldEventHistoryEntry[]) => {
  try {
    window.localStorage.setItem(WORLD_EVENT_HISTORY_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Event history remains available for this session if local storage is unavailable.
  }
};

export const reconcileWorldEventFeed = (
  current: WorldEventFeed | null,
  incoming: WorldEventFeed,
  nowMs = Date.now(),
): WorldEventFeed => {
  const historyCandidates: WorldEventHistoryEntry[] = [
    ...readWorldEventHistory(nowMs),
    ...(current?.history ?? []),
    ...(incoming.history ?? []),
  ];
  for (const alpha of [current?.alpha, incoming.alpha]) {
    const entry = alpha ? toAlphaHistoryEntry(alpha) : null;
    if (entry) historyCandidates.push(entry);
  }
  for (const swarm of [...(current?.swarms ?? []), ...incoming.swarms]) {
    const entry = toSwarmHistoryEntry(swarm, nowMs);
    if (entry) historyCandidates.push(entry);
  }
  const history = normalizeWorldEventHistory(historyCandidates, nowMs);
  saveWorldEventHistory(history);
  // Prefer the newly fetched report when two records describe the same spawn
  // time. Alphapedia can correct the species, sprite metadata, tier, moves, or
  // location without changing the original occurrence timestamp.
  const latestAlpha = [incoming.alpha, current?.alpha]
    .filter((alpha): alpha is CurrentAlphaEvent => Boolean(alpha))
    .sort((left, right) => right.startedAtMs - left.startedAtMs)[0] ?? null;
  return {
    ...incoming,
    alpha: latestAlpha,
    swarms: incoming.swarms.filter((swarm) => isSwarmEventActive(swarm, nowMs)),
    history,
  };
};

const normalizeNotes = (value: unknown) =>
  Array.isArray(value) ? value.map(cleanText).filter(Boolean) : cleanText(value) ? [cleanText(value)] : [];

const normalizeMapLinks = (value: unknown) => {
  if (Array.isArray(value)) {
    return value.map(cleanText).filter(Boolean);
  }

  const link = cleanText(value);
  return link ? [link] : [];
};

const getPhenoImageFileName = (url: string) => {
  if (!url) {
    return "";
  }

  try {
    const parsed = new URL(url);
    const imgurMatch = parsed.hostname.includes("imgur.com")
      ? parsed.pathname.match(/\/([A-Za-z0-9]+)(\.(?:png|jpe?g|webp|gif))?$/i)
      : null;
    const extension =
      imgurMatch?.[2] ??
      parsed.pathname.match(/\.(png|jpe?g|webp|gif)$/i)?.[0] ??
      ".png";
    const baseName =
      imgurMatch?.[1] ??
      parsed.pathname
        .split("/")
        .filter(Boolean)
        .pop()
        ?.replace(/\.(png|jpe?g|webp|gif)$/i, "") ??
      "pheno-map";

    return `${baseName.toLowerCase().replace(/[^a-z0-9-]+/g, "-")}${extension.toLowerCase()}`;
  } catch {
    return "";
  }
};

const getPhenoLocalImageUrl = (url: string) => {
  const fileName = getPhenoImageFileName(url);
  return fileName ? `${LOCAL_ASSET_BASE_URL}world-events/phenos/${fileName.replace(/\.[^.]+$/, '.webp')}` : "";
};

export const parsePhenoData = (rawData: unknown): PhenoEntry[] => {
  if (!rawData || typeof rawData !== "object") {
    return [];
  }

  const entries: PhenoEntry[] = [];
  const source = rawData as Record<string, Record<string, Record<string, unknown>>>;

  Object.entries(source).forEach(([location, typeBuckets]) => {
    Object.entries(typeBuckets ?? {}).forEach(([type, bucket]) => {
      const pokemon = Array.isArray(bucket?.Pokemon)
        ? bucket.Pokemon.map((item) => cleanText((item as { Name?: unknown }).Name)).filter(
            (name) => name && name.toLowerCase() !== "none",
          )
        : [];
      const specificLocations = Array.isArray(bucket?.["Specific Locations"])
        ? (bucket["Specific Locations"] as Array<Record<string, unknown>>)
        : [];
      const bucketHms = normalizeNotes(bucket?.HMs);
      const bucketNotes = Array.isArray(bucket?.Pokemon)
        ? bucket.Pokemon.flatMap((item) => normalizeNotes((item as { Notes?: unknown }).Notes))
        : [];

      const rows = specificLocations.length ? specificLocations : [{}];
      rows.forEach((spot, index) => {
        const mapLinks = normalizeMapLinks(spot["Map Link"]);
        const imageUrl = mapLinks[0] ?? "";
        const hms = normalizeNotes(spot.HMs).length ? normalizeNotes(spot.HMs) : bucketHms;
        const notes = [...new Set([...bucketNotes, ...normalizeNotes(spot.Notes)])];
        const specificLocation = cleanText(spot["Specific Location"]);

        entries.push({
          id: `${type}-${location}-${specificLocation || "area"}-${index}`,
          type,
          region: "Unova",
          location,
          specificLocation,
          pokemon,
          mapLink: imageUrl,
          imageUrl,
          imageFileName: getPhenoImageFileName(imageUrl),
          localImageUrl: getPhenoLocalImageUrl(imageUrl),
          images: mapLinks.map(sourceUrl => ({ sourceUrl, localUrl: getPhenoLocalImageUrl(sourceUrl) })),
          hms,
          notes,
        });
      });
    });
  });

  return entries.sort((a, b) =>
    `${a.type} ${a.location} ${a.specificLocation}`.localeCompare(
      `${b.type} ${b.location} ${b.specificLocation}`,
    ),
  );
};

export const parseWorldEventFeed = (
  statusPayload: AlphaStatusPayload,
  phenoPayload: unknown,
  sourceMode: WorldEventFeed["sourceMode"] = "live",
  snapshotLabel = "",
): WorldEventFeed => {
  const alpha = parseLatestAlpha(statusPayload);
  return {
    alpha,
    slots: parseTimeSlots(statusPayload),
    swarms: parseSwarms(statusPayload),
    phenos: parsePhenoData(phenoPayload),
    nowLabel: cleanText(statusPayload.now_label),
    timeZoneLabel: cleanText(statusPayload.tz_label),
    sourceUrl: SOURCE_ORIGIN,
    sourceMode,
    snapshotLabel,
    nextAlphaWindow: getNextEstimatedAlphaWindow(alpha),
    history: [],
  };
};

const fetchJson = async <T>(url: string, extraHeaders: Record<string, string> = {}) => {
  const parsedUrl = new URL(url, window.location.href);
  parsedUrl.searchParams.set("_", String(Date.now()));

  const response = await fetch(parsedUrl.toString(), {
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "Cache-Control": "no-cache",
      Pragma: "no-cache",
      ...extraHeaders,
    },
  });

  if (!response.ok) {
    throw new Error(`Tracker source returned ${response.status}.`);
  }

  return (await response.json()) as T;
};

export const fetchWorldEventJson = async <T>(kind: WorldEventFeedKind): Promise<T> => {
  const desktopApi = window.pokemmoDesktop?.fetchAlphaTracker;
  if (desktopApi) {
    const result = await desktopApi(kind);
    if (!result || typeof result !== "object") {
      throw new Error("Live tracker unavailable.");
    }

    return result as T;
  }

  const candidates = isPhoneEdition() || isWebEdition() ? [localEndpointPaths[kind]] : [
    desktopBridgeEndpointPaths[kind],
    localEndpointPaths[kind],
    `${SOURCE_ORIGIN}${endpointPaths[kind]}`,
  ];
  let lastError: unknown;

  for (const candidate of candidates) {
    try {
      return await fetchJson<T>(candidate);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Tracker source is unavailable.");
};

const fetchLocalPhenoFallback = async () => {
  try {
    const fallback = await fetchJson<{
      pheno: unknown;
    }>(`${LOCAL_ASSET_BASE_URL}data/world-events.fallback.json`);
    return parsePhenoData(fallback.pheno);
  } catch {
    return [];
  }
};

let localPhenoFallbackPromise: Promise<PhenoEntry[]> | null = null;

const getLocalPhenoFallback = () => {
  if (!localPhenoFallbackPromise) {
    localPhenoFallbackPromise = fetchLocalPhenoFallback();
  }

  return localPhenoFallbackPromise;
};

export const fetchWorldEventFeed = async () => {
  const [statusPayload, phenoPayload] = await Promise.all([
    fetchWorldEventJson<AlphaStatusPayload>("landing-status"),
    fetchWorldEventJson<unknown>("pheno-spawn-data").catch(() => null),
  ]);
  const cachedAt = statusPayload.__nynxCachedAtMs;
  const cached = statusPayload.__nynxCached === true || (typeof cachedAt === "number" && Number.isFinite(cachedAt) && cachedAt > 0);
  const feed = parseWorldEventFeed(statusPayload, phenoPayload ?? {}, cached ? "snapshot" : "live");
  if (cached) feed.cachedReceivedAtMs = cachedAt;
  if (!feed.phenos.length) {
    feed.phenos = await getLocalPhenoFallback();
  }
  return feed;
};
