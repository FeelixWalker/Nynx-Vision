import { useEffect, useRef, useState } from "react";
import {
  formatPokeMmoGameMinute,
  formatLocalDateTime,
  formatPokeMmoLocalTime,
  getPokeMmoOccurrenceAtOrAfter,
  getRealLifeAlertOccurrenceAtOrAfter,
  playPokeMmoClockAlertSound,
  readPokeMmoClockSettings,
  savePokeMmoClockSettings,
  subscribePokeMmoClockSettings,
  type PokeMmoClockSettings,
  type PokeMmoTimeAlert,
  type RealLifeTimeAlert,
} from "../utils/pokemmoClock";

export interface PokeMmoTimeAlertNotice {
  id: string;
  message: string;
  occurrenceMs: number;
}

const CLAIM_PREFIX = "pokemmo-clock-alert-claim-v1:";
const ALERT_GRACE_MS = 5 * 60 * 1000;
const ownerId = `window-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export function usePokeMmoTimeAlerts() {
  const [settings, setSettings] = useState<PokeMmoClockSettings>(readPokeMmoClockSettings);
  const [notice, setNotice] = useState<PokeMmoTimeAlertNotice | null>(null);
  const pendingRef = useRef(new Set<string>());
  const clearNoticeTimerRef = useRef<number | null>(null);

  useEffect(() => subscribePokeMmoClockSettings(setSettings), []);

  useEffect(() => {
    if (!settings.alertsEnabled) return;

    const queueAlert = ({
      alert,
      claimId,
      occurrenceMs,
      nowMs,
      message,
      onFire,
    }: {
      alert: PokeMmoTimeAlert | RealLifeTimeAlert;
      claimId: string;
      occurrenceMs: number;
      nowMs: number;
      message: string;
      onFire?: () => void;
    }) => {
      const alertAtMs = occurrenceMs - alert.leadMinutes * 60_000;
      if (nowMs < alertAtMs || nowMs - alertAtMs > ALERT_GRACE_MS) return;

      const claimKey = `${CLAIM_PREFIX}${claimId}`;
      const occurrenceKey = `${claimId}:${occurrenceMs}`;
      if (pendingRef.current.has(occurrenceKey)) return;
      try {
        const previous = JSON.parse(window.localStorage.getItem(claimKey) ?? "null") as { occurrenceMs?: number } | null;
        if (previous?.occurrenceMs === occurrenceMs) return;
        window.localStorage.setItem(claimKey, JSON.stringify({ occurrenceMs, ownerId, claimedAtMs: nowMs }));
      } catch {
        // Continue with a window-local claim if storage is unavailable.
      }

      pendingRef.current.add(occurrenceKey);
      window.setTimeout(() => {
        let ownsClaim = true;
        try {
          const claim = JSON.parse(window.localStorage.getItem(claimKey) ?? "null") as {
            occurrenceMs?: number;
            ownerId?: string;
          } | null;
          ownsClaim = claim?.occurrenceMs === occurrenceMs && claim.ownerId === ownerId;
        } catch {
          ownsClaim = true;
        }
        pendingRef.current.delete(occurrenceKey);
        if (!ownsClaim) return;

        playPokeMmoClockAlertSound(settings, false, alert);
        onFire?.();
        setNotice({ id: occurrenceKey, message, occurrenceMs });
        if (clearNoticeTimerRef.current !== null) window.clearTimeout(clearNoticeTimerRef.current);
        clearNoticeTimerRef.current = window.setTimeout(() => setNotice(null), 10_000);
      }, 80);
    };

    const tryGameAlert = (alert: PokeMmoTimeAlert, nowMs: number) => {
      if (!alert.enabled) return;
      const occurrenceMs = getPokeMmoOccurrenceAtOrAfter(alert.targetGameMinute, nowMs - 30_000);
      const targetLabel = formatPokeMmoGameMinute(alert.targetGameMinute);
      const name = alert.name.trim() || "In-game reminder";
      const message = alert.leadMinutes > 0
        ? `${name} · ${targetLabel} in ${alert.leadMinutes} real min`
        : `${name} · ${targetLabel} now`;
      queueAlert({ alert, claimId: `game:${alert.id}`, occurrenceMs, nowMs, message });
    };

    const getRealOccurrence = (alert: RealLifeTimeAlert, nowMs: number) => {
      if (alert.mode !== "countdown" || !alert.repeat) {
        return getRealLifeAlertOccurrenceAtOrAfter(alert, nowMs + alert.leadMinutes * 60_000 - ALERT_GRACE_MS);
      }
      const intervalMs = Math.max(1, alert.countdownMinutes) * 60_000;
      const firstAlertAtMs = alert.nextAtMs - alert.leadMinutes * 60_000;
      if (nowMs < firstAlertAtMs) return alert.nextAtMs;
      const intervalsElapsed = Math.floor((nowMs - firstAlertAtMs) / intervalMs);
      return alert.nextAtMs + intervalsElapsed * intervalMs;
    };

    const tryRealAlert = (alert: RealLifeTimeAlert, nowMs: number) => {
      if (!alert.enabled) return;
      const occurrenceMs = getRealOccurrence(alert, nowMs);
      const name = alert.name.trim() || "Real-life reminder";
      const targetLabel = alert.mode === "calendar"
        ? formatLocalDateTime(occurrenceMs, settings.timeFormat)
        : formatPokeMmoLocalTime(occurrenceMs, settings.timeFormat);
      const message = alert.leadMinutes > 0
        ? `${name} · ${targetLabel} in ${alert.leadMinutes} min`
        : `${name} · ${targetLabel} now`;
      queueAlert({
        alert,
        claimId: `real:${alert.id}`,
        occurrenceMs,
        nowMs,
        message,
        onFire: (alert.mode === "calendar" || (alert.mode === "countdown" && !alert.repeat))
          ? () => savePokeMmoClockSettings({
            ...settings,
            realLifeAlerts: settings.realLifeAlerts.map((entry) => entry.id === alert.id ? { ...entry, enabled: false } : entry),
          })
          : undefined,
      });
    };

    const check = () => {
      const nowMs = Date.now();
      settings.alerts.forEach((alert) => tryGameAlert(alert, nowMs));
      settings.realLifeAlerts.forEach((alert) => tryRealAlert(alert, nowMs));
    };
    check();
    const timer = window.setInterval(check, 1000);
    return () => window.clearInterval(timer);
  }, [settings]);

  useEffect(() => () => {
    if (clearNoticeTimerRef.current !== null) window.clearTimeout(clearNoticeTimerRef.current);
  }, []);

  return notice;
}
