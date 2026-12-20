import {
  ALPHAPEDIA_ALPHA_TOPIC, ALPHAPEDIA_SWARM_TOPIC, ALPHAPEDIA_NTFY_SERVER,
  mergeAlphapediaNtfyEvent, parseAlphapediaNtfyMessage,
} from "../utils/alphapediaNtfy";
import { readWorldEventBridge, writeWorldEventBridge } from "../utils/worldEventBridge";

// Embedded style previews have no Electron preload. The build flag keeps
// those frames on the local feed, without starting a companion subscription.
export const isStandaloneVision = () => pushTest || window.pokemmoDesktop?.isStandaloneVision === true;
export type PersonalAlertKind = "alpha" | "swarm";
export type PersonalTopics = Record<PersonalAlertKind, string>;
export const PERSONAL_FEED_SCOPE = "vision-ntfy";
const SETTINGS_KEY = "nynx-vision-personal-ntfy-v1";
const SETTINGS_EVENT = "nynx-vision-personal-ntfy-change";
declare const __VISION_PUSH_TEST__: boolean;
export const pushTest = typeof __VISION_PUSH_TEST__ !== "undefined" && __VISION_PUSH_TEST__;
const PUSH_KEY = "nynx-vision-use-official-push-v1";

export function automaticPushEnabled() {
  if (!pushTest) return false;
  const choice = localStorage.getItem(PUSH_KEY);
  // Preserve existing private feeds and explicitly saved offline configurations.
  return choice === null ? localStorage.getItem(SETTINGS_KEY) === null : choice === "on";
}

export function setAutomaticPush(enabled: boolean) {
  localStorage.setItem(PUSH_KEY, enabled ? "on" : "off");
  window.dispatchEvent(new Event(SETTINGS_EVENT));
}

const readCache = () => readWorldEventBridge(PERSONAL_FEED_SCOPE, Infinity);

function normalizeTopic(input: string): string {
  if (!input.trim()) return "";
  const url = new URL(input.trim());
  const path = url.pathname.replace(/\/$/, "");
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash
    || /(?:^|\.)pokemmotools\.org$/i.test(url.hostname)
    || !/\/[\w-]+$/.test(path) || /\/(?:sse|json|raw)$/.test(path)) {
    throw new Error("Enter the HTTPS URL for your personal ntfy topic, without a query or credentials.");
  }
  return url.origin + path;
}

export function readPersonalTopics(): PersonalTopics {
  try {
    const value = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
    return { alpha: normalizeTopic(value.alpha ?? ""), swarm: normalizeTopic(value.swarm ?? "") };
  } catch { return { alpha: "", swarm: "" }; }
}

export function savePersonalTopics(topics: PersonalTopics) {
  const value = { alpha: normalizeTopic(topics.alpha), swarm: normalizeTopic(topics.swarm) };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(value));
  window.dispatchEvent(new Event(SETTINGS_EVENT));
  return value;
}

export function storePersonalReports(kind: PersonalAlertKind, messages: unknown[], live = false) {
  const topic = kind === "alpha" ? ALPHAPEDIA_ALPHA_TOPIC : ALPHAPEDIA_SWARM_TOPIC;
  const reports = messages.flatMap(message => {
    if (!message || typeof message !== "object") return [];
    const event = parseAlphapediaNtfyMessage({ ...message, topic });
    return event ? [event] : [];
  }).sort((a, b) => a.receivedAtMs - b.receivedAtMs);
  const current = readCache();
  let feed = current?.feed ?? null;
  const arrivals: {kind: PersonalAlertKind; key:string; name:string; location:string}[] = [];
  for (const event of reports) {
    if (event.kind === "alpha") {
      if ((feed?.alpha?.startedAtMs ?? 0) > event.receivedAtMs) continue;
      if (event.receivedAtMs >= Date.now()-60000 && event.receivedAtMs > (feed?.alpha?.startedAtMs ?? 0) &&
          (event.alpha.expiresAtMs ?? Infinity)>Date.now()) {
        const {name,region,location} = event.alpha;
        arrivals.push({kind:"alpha",key:JSON.stringify([name,region,location]),name,location:[region,location].filter(Boolean).join(" / ")});
      }
      event.alpha.href = "";
    } else {
      const newer = feed?.swarms.some(swarm => swarm.pokemon === event.swarm.pokemon
        && swarm.region === event.swarm.region && swarm.location === event.swarm.location
        && (swarm.expiresAtMs ?? 0) > (event.swarm.expiresAtMs ?? 0));
      if (newer) continue;
      if (event.receivedAtMs >= Date.now() - 60000 && event.swarm.isActive &&
        !feed?.swarms.some(s => s.region === event.swarm.region && s.location === event.swarm.location &&
          s.pokemon === event.swarm.pokemon && s.expiresAtMs === event.swarm.expiresAtMs)) {
        const {pokemon, region, location} = event.swarm;
        arrivals.push({kind:"swarm",key:JSON.stringify([pokemon,region,location]),name:pokemon,location:[region,location].filter(Boolean).join(" / ")});
      }
      event.swarm.href = "";
    }
    feed = mergeAlphapediaNtfyEvent(feed, event);
  }
  if (feed && reports.length) {
    writeWorldEventBridge({ ...feed, sourceUrl: "", nowLabel: "ntfy" },
      Math.min(Date.now(), Math.max(current?.checkedAtMs ?? 0, ...reports.map(report => report.receivedAtMs))),
      PERSONAL_FEED_SCOPE);
    if (live) for (const detail of arrivals) window.dispatchEvent(new CustomEvent("vision-arrival", {detail}));
  }
  return reports.length;
}

export function importPersonalReports(kind: PersonalAlertKind, input: string) {
  let messages: unknown[];
  try {
    const parsed: unknown = JSON.parse(input);
    messages = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    messages = input.trim().split(/\r?\n/).map(line => JSON.parse(line));
  }
  const count = storePersonalReports(kind, messages);
  if (!count) throw new Error("No ntfy message records found. Paste exported ntfy JSON or one JSON message per line.");
  return count;
}

export function listenToPersonalTopics() {
  let streams: EventSource[] = [];
  let retry: number | undefined;
  let failures = 0;
  const close = () => {
    window.clearTimeout(retry);
    streams.forEach(stream => stream.close());
    streams = [];
  };
  const connect = () => {
    close();
    if (automaticPushEnabled()) {
      const url = ALPHAPEDIA_NTFY_SERVER + "/" + ALPHAPEDIA_ALPHA_TOPIC + "," + ALPHAPEDIA_SWARM_TOPIC + "/sse?since=90m";
      const stream = new EventSource(url);
      streams.push(stream);
      const started = Date.now();
      stream.onmessage = ({ data }) => {
        try {
          const message = JSON.parse(data);
          const kind = message?.topic === ALPHAPEDIA_ALPHA_TOPIC ? "alpha"
            : message?.topic === ALPHAPEDIA_SWARM_TOPIC ? "swarm" : null;
          if (kind) storePersonalReports(kind, [message],true);
        } catch { /* Ignore malformed messages without interrupting the stream. */ }
      };
      stream.onerror = () => {
        if (!streams.includes(stream)) return;
        close();
        if (Date.now() - started > 60000) failures = 0;
        // Reconnect only after a disconnect. Avoid rapid retries during an outage.
        const delay = Math.min(300000, 5000 * 2 ** failures++);
        retry = window.setTimeout(connect, delay + Math.random() * 1000);
      };
      return;
    }
    for (const [kind, url] of Object.entries(readPersonalTopics())) {
      if (!url) continue;
      const stream = new EventSource(url + "/sse?since=12h");
      stream.onmessage = event => {
        try { storePersonalReports(kind as PersonalAlertKind, [JSON.parse(event.data)],true); }
        catch { /* Ignore malformed records and keep the connection open. */ }
      };
      streams.push(stream);
    }
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === SETTINGS_KEY || (pushTest && event.key === PUSH_KEY)) connect();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(SETTINGS_EVENT, connect);
  connect();
  return () => {
    close();
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(SETTINGS_EVENT, connect);
  };
}
