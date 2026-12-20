import { useEffect, useMemo, useState } from "react";

import { useWorldEventFeed } from "../hooks/useWorldEventFeed";
import { formatRoamerPair, getCurrentRoamerSlot } from "../utils/roamers";
import { getAlphaActivity, isSwarmEventActive } from "../utils/worldEvents";
import { playEventAlertSound } from "./alertAudio";
import { usePokemonCatalog } from "../hooks/usePokemonCatalog";
import {
  buildEventAlertTierIndex,
  matchesEventAlertFilter,
  normalizeEventAlertPokemonName,
} from "./eventAlertFilters";
import type { OverlayEventAlertKind, OverlaySettings } from "./types";

const ALERT_HISTORY_STORAGE_KEY = "pokemmo-overlay-event-alert-history-v1";
const ALERT_HISTORY_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const EVENT_OCCURRENCE_BUCKET_MS = 15 * 60 * 1000;
const ALPHA_DURATION_MS = 75 * 60 * 1000;

const ROAMER_RESET_ALERT_GRACE_MS = 5 * 60 * 1000;
const alertedEventKeysThisSession = new Set<string>();

interface EventAlertCandidate {
  kind: OverlayEventAlertKind;
  key: string;
  equivalentKeys: string[];
  pokemonName: string;
  tier: number | null;
  ignorePokemonFilter?: boolean;
}

const normalizeIdentityPart = (value: unknown) =>
  String(value ?? "")
    .normalize("NFKC")
    .replace(/\s+/gu, " ")
    .trim()
    .toLocaleLowerCase();

const buildTimedEventKeys = (kind: string, identity: string, occurrenceMs: number) => {
  if (!Number.isFinite(occurrenceMs) || occurrenceMs <= 0) {
    const key = `${kind}|${identity}|active`;
    return { key, equivalentKeys: [key] };
  }

  const bucket = Math.floor(occurrenceMs / EVENT_OCCURRENCE_BUCKET_MS);
  const equivalentKeys = [-1, 0, 1].map((offset) => `${kind}|${identity}|${bucket + offset}`);
  return {
    key: equivalentKeys[1],
    equivalentKeys,
  };
};

const buildStaticEventKeys = (kind: string, identity: string) => {
  const key = `${kind}|${identity}`;
  return { key, equivalentKeys: [key] };
};

const readRecentAlertKeys = (now: number) => {
  const recent = new Map<string, number>();
  try {
    const parsed = JSON.parse(window.localStorage.getItem(ALERT_HISTORY_STORAGE_KEY) ?? "{}") as Record<string, unknown>;
    for (const [key, value] of Object.entries(parsed)) {
      const alertedAt = Number(value);
      if (Number.isFinite(alertedAt) && now - alertedAt < ALERT_HISTORY_MAX_AGE_MS) {
        recent.set(key, alertedAt);
      }
    }
  } catch {
    // A fresh history is safe when local storage is unavailable or malformed.
  }
  return recent;
};

const saveRecentAlertKeys = (recent: Map<string, number>) => {
  try {
    window.localStorage.setItem(ALERT_HISTORY_STORAGE_KEY, JSON.stringify(Object.fromEntries(recent)));
  } catch {
    // Alert playback still works when history cannot be persisted.
  }
};

export function EventAlertMonitor({ settings }: { settings: OverlaySettings }) {
  const { feed } = useWorldEventFeed("overlay");
  
  const pokemonCatalog = usePokemonCatalog();
  const tiersByName = useMemo(() => buildEventAlertTierIndex(pokemonCatalog), [pokemonCatalog]);
  const [clockNow, setClockNow] = useState(Date.now);

  useEffect(() => {
    if (!settings.alphaAlertEnabled) return;
    const timer = window.setInterval(() => setClockNow(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, [settings.alphaAlertEnabled]);

  useEffect(() => {
    if (!settings.alphaAlertEnabled) {
      return;
    }

    // A feed/settings update can arrive between the ten-second expiry ticks.
    const now = Date.now();
    const candidates: EventAlertCandidate[] = [];
    const alpha = feed?.alpha;

    if (
      settings.eventAlertKinds.includes("alpha") &&
      alpha &&
      getAlphaActivity(alpha, now).isActive
    ) {
      // Corrections can replace the species or location for the same Alpha
      // window. Alert by occurrence instead of report text so refreshing a
      // correction updates the card without replaying its sound.
      const identity = "spawn-window";
      const occurrenceMs = alpha.startedAtMs ||
        (alpha.expiresAtMs ? alpha.expiresAtMs - ALPHA_DURATION_MS : 0);
      candidates.push({
        kind: "alpha",
        ...buildTimedEventKeys("alpha", identity, occurrenceMs),
        pokemonName: alpha.name,
        tier:
          alpha.sourceDetails?.tier ??
          tiersByName.get(normalizeEventAlertPokemonName(alpha.name)) ??
          null,
      });
    }

    if (settings.eventAlertKinds.includes("swarms")) {
      for (const swarm of feed?.swarms ?? []) {
        if (!isSwarmEventActive(swarm, now)) continue;
        const identity = [swarm.pokemon, swarm.region, swarm.location]
          .map(normalizeIdentityPart)
          .join("|");
        const occurrenceMs = swarm.expiresAtMs
          ? swarm.expiresAtMs
          : Number.isFinite(swarm.ageMs)
            ? now - Number(swarm.ageMs)
            : 0;
        candidates.push({
          kind: "swarms",
          ...buildTimedEventKeys("swarm", identity, occurrenceMs),
          pokemonName: swarm.pokemon,
          tier: tiersByName.get(normalizeEventAlertPokemonName(swarm.pokemon)) ?? null,
        });
      }
    }

    

    if (settings.eventAlertKinds.includes("roamerReset")) {
      const date = new Date(now);
      const resetAtMs = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1, 0, 0, 0);
      if (now >= resetAtMs && now - resetAtMs <= ROAMER_RESET_ALERT_GRACE_MS) {
        const pair = formatRoamerPair(getCurrentRoamerSlot(date));
        candidates.push({
          kind: "roamerReset",
          ...buildStaticEventKeys("roamer-reset", String(resetAtMs)),
          pokemonName: pair,
          tier: null,
          ignorePokemonFilter: true,
        });
      }
    }

    const matching = candidates.filter((candidate) =>
      candidate.ignorePokemonFilter ||
      matchesEventAlertFilter(candidate.pokemonName, candidate.tier, settings),
    );
    if (!matching.length) {
      return;
    }

    const recent = readRecentAlertKeys(now);
    const fresh = matching.filter((candidate) =>
      !candidate.equivalentKeys.some((key) =>
        recent.has(key) || alertedEventKeysThisSession.has(key),
      ),
    );
    if (!fresh.length) {
      return;
    }

    for (const candidate of fresh) {
      for (const key of candidate.equivalentKeys) {
        recent.set(key, now);
        alertedEventKeysThisSession.add(key);
      }
    }
    saveRecentAlertKeys(recent);
    const freshKinds = [...new Set(fresh.map((candidate) => candidate.kind))];
    freshKinds.forEach((kind, index) => {
      window.setTimeout(() => playEventAlertSound(settings, kind), index * 650);
    });
  }, [

    clockNow,
    feed,
    settings,
    tiersByName,
  ]);

  return null;
}
