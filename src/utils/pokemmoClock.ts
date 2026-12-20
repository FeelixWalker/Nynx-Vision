import { readScopedSettings, scopedSettingsKey } from "./settingsScope";

export type PokeMmoPeriod = "morning" | "day" | "night";
export type PokeMmoAlertSoundPreset = "chime" | "bell" | "soft" | "arcade" | "custom";
export type PokeMmoAlertSoundSelection = "default" | PokeMmoAlertSoundPreset;
export type RealLifeAlertMode = "daily" | "countdown" | "calendar";
export type PokeMmoTimeFormat = "12h" | "24h";
export type ClockMeridiem = "AM" | "PM";

export interface PokeMmoClockSnapshot {
  cycleStartMs: number;
  gameMinute: number;
  timeLabel: string;
  period: PokeMmoPeriod;
  periodLabel: string;
  nextPeriod: PokeMmoPeriod;
  nextPeriodLabel: string;
  nextPeriodAtMs: number;
  nextPeriodInMs: number;
}

export interface PokeMmoTimeAlert {
  id: string;
  name: string;
  targetGameMinute: number;
  leadMinutes: number;
  enabled: boolean;
  soundPreset: PokeMmoAlertSoundSelection;
  customSoundName: string;
  customSoundDataUrl: string;
}

export interface RealLifeTimeAlert {
  id: string;
  name: string;
  mode: RealLifeAlertMode;
  targetLocalMinute: number;
  countdownMinutes: number;
  nextAtMs: number;
  repeat: boolean;
  leadMinutes: number;
  enabled: boolean;
  soundPreset: PokeMmoAlertSoundSelection;
  customSoundName: string;
  customSoundDataUrl: string;
}

export interface PokeMmoClockSettings {
  timeFormat: PokeMmoTimeFormat;
  alertsEnabled: boolean;
  alertVolume: number;
  alertSoundPreset: PokeMmoAlertSoundPreset;
  customSoundName: string;
  customSoundDataUrl: string;
  alerts: PokeMmoTimeAlert[];
  realLifeAlerts: RealLifeTimeAlert[];
}

export const POKEMMO_REAL_DAY_MS = 6 * 60 * 60 * 1000;
export const POKEMMO_REAL_MS_PER_GAME_MINUTE = 15 * 1000;
const LEGACY_CLOCK_STORAGE_KEY = "pokemmo-game-clock-settings-v1";
export const POKEMMO_CLOCK_STORAGE_KEY = scopedSettingsKey(LEGACY_CLOCK_STORAGE_KEY);
export const POKEMMO_CLOCK_SETTINGS_EVENT = "pokemmo-game-clock-settings-change";

const PERIOD_LABELS: Record<PokeMmoPeriod, string> = {
  morning: "Morning",
  day: "Day",
  night: "Night",
};

const LEGACY_PRESET_ALERT_IDS = new Set(["new-game-day", "morning", "day", "night"]);

export const defaultPokeMmoClockSettings: PokeMmoClockSettings = {
  timeFormat: "12h",
  alertsEnabled: true,
  alertVolume: 50,
  alertSoundPreset: "chime",
  customSoundName: "",
  customSoundDataUrl: "",
  alerts: [],
  realLifeAlerts: [],
};

const positiveModulo = (value: number, divisor: number) => ((value % divisor) + divisor) % divisor;
const clamp = (value: number, minimum: number, maximum: number) => Math.min(maximum, Math.max(minimum, value));
const pad = (value: number) => String(value).padStart(2, "0");

const normalizeAlertSoundPreset = (value: unknown): PokeMmoAlertSoundPreset =>
  value === "bell" || value === "soft" || value === "arcade" || value === "custom" ? value : "chime";

const normalizeAlertSoundSelection = (value: unknown): PokeMmoAlertSoundSelection =>
  value === "chime" || value === "bell" || value === "soft" || value === "arcade" || value === "custom"
    ? value
    : "default";

const normalizeName = (value: unknown, fallback: string) =>
  typeof value === "string" ? value.slice(0, 48) : fallback;

const normalizeCustomSoundName = (value: unknown) =>
  typeof value === "string" ? value.slice(0, 120) : "";

const normalizeCustomSoundDataUrl = (value: unknown) =>
  typeof value === "string" && value.startsWith("data:") ? value : "";

const normalizeAlert = (value: unknown, index: number): PokeMmoTimeAlert | null => {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<PokeMmoTimeAlert>;
  const targetGameMinute = Number(candidate.targetGameMinute);
  const leadMinutes = Number(candidate.leadMinutes);
  const fallbackId = `reminder-${index + 1}`;
  const id = typeof candidate.id === "string" && candidate.id.trim() ? candidate.id.trim().slice(0, 80) : fallbackId;
  const name = normalizeName(candidate.name, `Reminder ${index + 1}`);

  return {
    id,
    name,
    targetGameMinute: Number.isFinite(targetGameMinute) ? Math.round(clamp(targetGameMinute, 0, 1439)) : 0,
    leadMinutes: Number.isFinite(leadMinutes) ? Math.round(clamp(leadMinutes, 0, 180)) : 5,
    enabled: candidate.enabled === true,
    soundPreset: normalizeAlertSoundSelection(candidate.soundPreset),
    customSoundName: normalizeCustomSoundName(candidate.customSoundName),
    customSoundDataUrl: normalizeCustomSoundDataUrl(candidate.customSoundDataUrl),
  };
};

const normalizeRealLifeAlert = (value: unknown, index: number): RealLifeTimeAlert | null => {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<RealLifeTimeAlert>;
  const targetLocalMinute = Number(candidate.targetLocalMinute);
  const countdownMinutes = Number(candidate.countdownMinutes);
  const nextAtMs = Number(candidate.nextAtMs);
  const leadMinutes = Number(candidate.leadMinutes);
  const safeCountdownMinutes = Number.isFinite(countdownMinutes)
    ? Math.round(clamp(countdownMinutes, 1, 7 * 24 * 60))
    : 120;
  const fallbackId = `real-reminder-${index + 1}`;

  return {
    id: typeof candidate.id === "string" && candidate.id.trim() ? candidate.id.trim().slice(0, 80) : fallbackId,
    name: normalizeName(candidate.name, `Real-life reminder ${index + 1}`),
    mode: candidate.mode === "daily" || candidate.mode === "calendar" ? candidate.mode : "countdown",
    targetLocalMinute: Number.isFinite(targetLocalMinute) ? Math.round(clamp(targetLocalMinute, 0, 1439)) : 12 * 60,
    countdownMinutes: safeCountdownMinutes,
    nextAtMs: Number.isFinite(nextAtMs) && nextAtMs > 0 ? Math.round(nextAtMs) : Date.now() + safeCountdownMinutes * 60_000,
    repeat: candidate.repeat === true,
    leadMinutes: Number.isFinite(leadMinutes)
      ? Math.round(clamp(leadMinutes, 0, candidate.mode === "calendar" ? 525_600 : candidate.mode === "daily" ? 1440 : Math.min(1440, safeCountdownMinutes)))
      : 0,
    enabled: candidate.enabled === true,
    soundPreset: normalizeAlertSoundSelection(candidate.soundPreset),
    customSoundName: normalizeCustomSoundName(candidate.customSoundName),
    customSoundDataUrl: normalizeCustomSoundDataUrl(candidate.customSoundDataUrl),
  };
};

export function normalizePokeMmoClockSettings(value: unknown): PokeMmoClockSettings {
  const candidate = value && typeof value === "object" ? value as Partial<PokeMmoClockSettings> : {};
  const alertVolume = Number(candidate.alertVolume);
  const alerts = Array.isArray(candidate.alerts)
    ? candidate.alerts
        .slice(0, 24)
        .map(normalizeAlert)
        .filter((alert): alert is PokeMmoTimeAlert => alert !== null && !LEGACY_PRESET_ALERT_IDS.has(alert.id))
    : [];
  const realLifeAlerts = Array.isArray(candidate.realLifeAlerts)
    ? candidate.realLifeAlerts.slice(0, 24).map(normalizeRealLifeAlert).filter((alert): alert is RealLifeTimeAlert => Boolean(alert))
    : [];

  return {
    timeFormat: candidate.timeFormat === "24h" ? "24h" : "12h",
    alertsEnabled: candidate.alertsEnabled !== false,
    alertVolume: Number.isFinite(alertVolume) ? Math.round(clamp(alertVolume, 0, 100)) : 50,
    alertSoundPreset: normalizeAlertSoundPreset(candidate.alertSoundPreset),
    customSoundName: typeof candidate.customSoundName === "string" ? candidate.customSoundName.slice(0, 120) : "",
    customSoundDataUrl: typeof candidate.customSoundDataUrl === "string" ? candidate.customSoundDataUrl : "",
    alerts,
    realLifeAlerts,
  };
}

export function getPokeMmoPeriod(gameMinute: number): PokeMmoPeriod {
  const minute = positiveModulo(Math.floor(gameMinute), 1440);
  if (minute >= 4 * 60 && minute < 11 * 60) return "morning";
  if (minute >= 11 * 60 && minute < 21 * 60) return "day";
  return "night";
}

export function formatPokeMmoGameMinute(gameMinute: number) {
  const minute = positiveModulo(Math.floor(gameMinute), 1440);
  return `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;
}

export function parsePokeMmoGameTime(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 ? hour * 60 + minute : null;
}

export function getClockMeridiem(minuteOfDay: number): ClockMeridiem {
  const minute = positiveModulo(Math.floor(minuteOfDay), 1440);
  return minute < 12 * 60 ? "AM" : "PM";
}

export function formatClockInputMinute(minuteOfDay: number, timeFormat: PokeMmoTimeFormat) {
  const minute = positiveModulo(Math.floor(minuteOfDay), 1440);
  const hour24 = Math.floor(minute / 60);
  const minutes = minute % 60;
  if (timeFormat === "24h") {
    return `${pad(hour24)}:${pad(minutes)}`;
  }

  return `${hour24 % 12 || 12}:${pad(minutes)}`;
}

export function parseClockInputMinute(
  value: string,
  timeFormat: PokeMmoTimeFormat,
  meridiem: ClockMeridiem = "AM",
) {
  if (timeFormat === "24h") {
    return parsePokeMmoGameTime(value);
  }

  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hour12 = Number(match[1]);
  const minute = Number(match[2]);
  if (hour12 < 1 || hour12 > 12 || minute < 0 || minute > 59) return null;
  const hour24 = (hour12 % 12) + (meridiem === "PM" ? 12 : 0);
  return hour24 * 60 + minute;
}

export function getSmartClockMeridiem(value: string, referenceMinute: number): ClockMeridiem | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hour12 = Number(match[1]);
  const minute = Number(match[2]);
  if (hour12 < 1 || hour12 > 12 || minute < 0 || minute > 59) return null;

  const morningMinute = (hour12 % 12) * 60 + minute;
  const eveningMinute = morningMinute + 12 * 60;
  const reference = positiveModulo(Math.floor(referenceMinute), 1440);
  const morningWait = positiveModulo(morningMinute - reference, 1440);
  const eveningWait = positiveModulo(eveningMinute - reference, 1440);
  return eveningWait < morningWait ? "PM" : "AM";
}

export function getLocalMinuteOfDay(milliseconds = Date.now()) {
  const date = new Date(milliseconds);
  return date.getHours() * 60 + date.getMinutes();
}

export function getSuggestedLocalTargetMinute(milliseconds = Date.now(), minutesFromNow = 5) {
  const target = new Date(milliseconds + Math.max(0, minutesFromNow) * 60_000);
  return target.getHours() * 60 + target.getMinutes();
}

export function getPokeMmoClock(nowMs = Date.now()): PokeMmoClockSnapshot {
  const cycleOffsetMs = positiveModulo(nowMs, POKEMMO_REAL_DAY_MS);
  const cycleStartMs = nowMs - cycleOffsetMs;
  const gameMinute = Math.floor(cycleOffsetMs / POKEMMO_REAL_MS_PER_GAME_MINUTE);
  const period = getPokeMmoPeriod(gameMinute);
  let nextPeriod: PokeMmoPeriod;
  let nextPeriodGameMinute: number;
  let nextPeriodCycleOffset = 0;

  if (gameMinute < 4 * 60) {
    nextPeriod = "morning";
    nextPeriodGameMinute = 4 * 60;
  } else if (gameMinute < 11 * 60) {
    nextPeriod = "day";
    nextPeriodGameMinute = 11 * 60;
  } else if (gameMinute < 21 * 60) {
    nextPeriod = "night";
    nextPeriodGameMinute = 21 * 60;
  } else {
    nextPeriod = "morning";
    nextPeriodGameMinute = 4 * 60;
    nextPeriodCycleOffset = POKEMMO_REAL_DAY_MS;
  }

  const nextPeriodAtMs = cycleStartMs + nextPeriodCycleOffset + nextPeriodGameMinute * POKEMMO_REAL_MS_PER_GAME_MINUTE;
  return {
    cycleStartMs,
    gameMinute,
    timeLabel: formatPokeMmoGameMinute(gameMinute),
    period,
    periodLabel: PERIOD_LABELS[period],
    nextPeriod,
    nextPeriodLabel: PERIOD_LABELS[nextPeriod],
    nextPeriodAtMs,
    nextPeriodInMs: Math.max(0, nextPeriodAtMs - nowMs),
  };
}

export function getPokeMmoOccurrenceAtOrAfter(targetGameMinute: number, referenceMs = Date.now()) {
  const safeTarget = Math.round(clamp(targetGameMinute, 0, 1439));
  const cycleOffsetMs = positiveModulo(referenceMs, POKEMMO_REAL_DAY_MS);
  const cycleStartMs = referenceMs - cycleOffsetMs;
  let occurrenceMs = cycleStartMs + safeTarget * POKEMMO_REAL_MS_PER_GAME_MINUTE;
  if (occurrenceMs < referenceMs) occurrenceMs += POKEMMO_REAL_DAY_MS;
  return occurrenceMs;
}

export function getRealLifeAlertOccurrenceAtOrAfter(alert: RealLifeTimeAlert, referenceMs = Date.now()) {
  if (alert.mode === "calendar") return alert.nextAtMs;
  if (alert.mode === "daily") {
    const target = new Date(referenceMs);
    target.setHours(Math.floor(alert.targetLocalMinute / 60), alert.targetLocalMinute % 60, 0, 0);
    if (target.getTime() < referenceMs) target.setDate(target.getDate() + 1);
    return target.getTime();
  }

  if (!alert.repeat || alert.nextAtMs >= referenceMs) return alert.nextAtMs;
  const intervalMs = Math.max(1, alert.countdownMinutes) * 60_000;
  return alert.nextAtMs + Math.ceil((referenceMs - alert.nextAtMs) / intervalMs) * intervalMs;
}

export function getNextClockReminder(settings: PokeMmoClockSettings, now = Date.now()) {
  if (!settings.alertsEnabled) return null;
  const game = settings.alerts.filter(alert => alert.enabled).map(alert => ({ alert, at:getPokeMmoOccurrenceAtOrAfter(alert.targetGameMinute, now + alert.leadMinutes * 60000) - alert.leadMinutes * 60000 }));
  const real = settings.realLifeAlerts.filter(alert => alert.enabled).map(alert => ({ alert, at:getRealLifeAlertOccurrenceAtOrAfter(alert, now + alert.leadMinutes * 60000) - alert.leadMinutes * 60000 })).filter(entry => Number.isFinite(entry.at) && entry.at >= now);
  return [...game,...real].sort((a,b) => a.at-b.at)[0] ?? null;
}

export function formatPokeMmoCountdown(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m ${pad(seconds)}s`;
}

export function formatPokeMmoLocalTime(milliseconds: number, timeFormat: PokeMmoTimeFormat = "12h", includeSeconds = false) {
  return new Date(milliseconds).toLocaleTimeString([], {
    hour: timeFormat === "24h" ? "2-digit" : "numeric",
    minute: "2-digit",
    ...(includeSeconds ? { second: "2-digit" as const } : {}),
    hour12: timeFormat !== "24h",
    hourCycle: timeFormat === "24h" ? "h23" : undefined,
  });
}

export function formatLocalDateTime(milliseconds: number, timeFormat: PokeMmoTimeFormat = "12h") {
  return new Date(milliseconds).toLocaleString([], {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: timeFormat === "24h" ? "2-digit" : "numeric",
    minute: "2-digit",
    hour12: timeFormat !== "24h",
    hourCycle: timeFormat === "24h" ? "h23" : undefined,
  });
}

export function formatDateTimeLocalInput(milliseconds: number) {
  const date = new Date(milliseconds);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function getLocalTimeZoneLabel(nowMs = Date.now()) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const abbreviation = new Intl.DateTimeFormat([], { timeZoneName: "short" })
    .formatToParts(new Date(nowMs))
    .find((part) => part.type === "timeZoneName")?.value;
  return [abbreviation, zone].filter(Boolean).join(" · ");
}

export function createPokeMmoTimeAlert(targetGameMinute = 12 * 60): PokeMmoTimeAlert {
  return {
    id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: "Custom reminder",
    targetGameMinute: Math.round(clamp(targetGameMinute, 0, 1439)),
    leadMinutes: 5,
    enabled: true,
    soundPreset: "default",
    customSoundName: "",
    customSoundDataUrl: "",
  };
}

export function withCycleReminderPresets(alerts: PokeMmoTimeAlert[], leadMinutes = 5): PokeMmoTimeAlert[] {
  const cycles = [{ id: "cycle-morning", name: "Morning", minute: 240 }, { id: "cycle-day", name: "Day", minute: 660 }, { id: "cycle-night", name: "Night", minute: 1260 }];
  const existing = alerts.filter(alert => !cycles.some(cycle => cycle.id === alert.id));
  if (existing.length + cycles.length > 24) throw new Error("Remove some reminders first; the limit is 24.");
  return [...existing, ...cycles.map(cycle => ({ ...createPokeMmoTimeAlert(cycle.minute), ...alerts.find(alert => alert.id === cycle.id), id: cycle.id, name: cycle.name, targetGameMinute: cycle.minute, leadMinutes: Math.max(0, Math.min(180, Math.round(leadMinutes))), enabled: true }))];
}

export function createRealLifeTimeAlert(nowMs = Date.now()): RealLifeTimeAlert {
  const countdownMinutes = 120;
  return {
    id: `real-${nowMs.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: "Water Leppas",
    mode: "countdown",
    targetLocalMinute: getSuggestedLocalTargetMinute(nowMs),
    countdownMinutes,
    nextAtMs: nowMs + countdownMinutes * 60_000,
    repeat: false,
    leadMinutes: 0,
    enabled: true,
    soundPreset: "default",
    customSoundName: "",
    customSoundDataUrl: "",
  };
}

export function readPokeMmoClockSettings(): PokeMmoClockSettings {
  if (typeof window === "undefined") return normalizePokeMmoClockSettings(defaultPokeMmoClockSettings);
  try {
    return normalizePokeMmoClockSettings(JSON.parse(readScopedSettings(LEGACY_CLOCK_STORAGE_KEY) ?? "{}"));
  } catch {
    return normalizePokeMmoClockSettings(defaultPokeMmoClockSettings);
  }
}

let clockSaveFailed = false;
export const didClockSaveFail = () => clockSaveFailed;
export function savePokeMmoClockSettings(settings: PokeMmoClockSettings) {
  const normalized = normalizePokeMmoClockSettings(settings);
  if (typeof window === "undefined") return normalized;
  try {
    window.localStorage.setItem(POKEMMO_CLOCK_STORAGE_KEY, JSON.stringify(normalized));
    clockSaveFailed = false;
  } catch {
    clockSaveFailed = true;
  }
  window.dispatchEvent(new CustomEvent(POKEMMO_CLOCK_SETTINGS_EVENT, { detail: normalized }));
  return normalized;
}

export function subscribePokeMmoClockSettings(onChange: (settings: PokeMmoClockSettings) => void) {
  if (typeof window === "undefined") return () => undefined;
  const onStorage = (event: StorageEvent) => {
    if (event.key === POKEMMO_CLOCK_STORAGE_KEY) onChange(readPokeMmoClockSettings());
  };
  const onCustom = (event: Event) => {
    const detail = (event as CustomEvent<PokeMmoClockSettings>).detail;
    onChange(normalizePokeMmoClockSettings(detail));
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(POKEMMO_CLOCK_SETTINGS_EVENT, onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(POKEMMO_CLOCK_SETTINGS_EVENT, onCustom);
  };
}

const ALERT_PATTERNS: Record<Exclude<PokeMmoAlertSoundPreset, "custom">, { type: OscillatorType; notes: number[] }> = {
  chime: { type: "sine", notes: [660, 990, 1320] },
  bell: { type: "triangle", notes: [880, 660, 1040] },
  soft: { type: "sine", notes: [420, 520, 620] },
  arcade: { type: "square", notes: [740, 980, 1220] },
};

function playBuiltInClockAlert(settings: PokeMmoClockSettings, preset: Exclude<PokeMmoAlertSoundPreset, "custom">) {
  const AudioContextConstructor = window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextConstructor) return;
  const context = new AudioContextConstructor();
  const pattern = ALERT_PATTERNS[preset];
  const now = context.currentTime;
  const output = Math.max(0.0001, (settings.alertVolume / 100) * 0.085);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(output, now + 0.02);
  gain.gain.setValueAtTime(output, now + 0.32);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
  gain.connect(context.destination);
  pattern.notes.forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    oscillator.type = pattern.type;
    oscillator.frequency.setValueAtTime(frequency, now + index * 0.15);
    oscillator.connect(gain);
    oscillator.start(now + index * 0.15);
    oscillator.stop(now + index * 0.15 + 0.24);
  });
  void context.resume().catch(() => undefined);
  window.setTimeout(() => void context.close().catch(() => undefined), 1100);
}

export function playPokeMmoClockAlertSound(
  settings: PokeMmoClockSettings,
  force = false,
  alert?: Pick<PokeMmoTimeAlert, "soundPreset" | "customSoundDataUrl"> | Pick<RealLifeTimeAlert, "soundPreset" | "customSoundDataUrl">,
) {
  if ((!force && !settings.alertsEnabled) || settings.alertVolume <= 0 || typeof window === "undefined") return;
  const selectedPreset = alert?.soundPreset && alert.soundPreset !== "default"
    ? alert.soundPreset
    : settings.alertSoundPreset;
  const customSoundDataUrl = alert?.soundPreset === "custom"
    ? alert.customSoundDataUrl
    : settings.customSoundDataUrl;
  if (selectedPreset === "custom" && customSoundDataUrl) {
    const audio = new Audio(customSoundDataUrl);
    audio.volume = clamp(settings.alertVolume / 100, 0, 1);
    void audio.play().catch(() => playBuiltInClockAlert(settings, "chime"));
    return;
  }
  playBuiltInClockAlert(settings, selectedPreset === "custom" ? "chime" : selectedPreset);
}
