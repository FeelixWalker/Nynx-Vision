import type { OverlayEventAlertKind, OverlaySettings } from "./types";

export type AlphaAlertAudioSettings = Pick<
  OverlaySettings,
  | "alphaAlertEnabled"
  | "alphaAlertVolume"
  | "eventAlertVolumes"
  | "alphaAlertSoundDataUrl"
  | "swarmAlertSoundDataUrl"
  | "roamerResetAlertSoundDataUrl"
>;

const clampVolume = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(1, parsed / 100)) : 0.5;
};

export function normalizeEventAlertVolumes(value: unknown): OverlaySettings["eventAlertVolumes"] {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return Object.fromEntries((["alpha", "swarms", "roamerReset"] as const)
    .filter(kind => typeof source[kind] === "number" && Number.isFinite(source[kind]))
    .map(kind => [kind, Math.round(clampVolume(source[kind]) * 100)]));
}

const getAudioContext = () => {
  const AudioContextConstructor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  return AudioContextConstructor ? new AudioContextConstructor() : null;
};

const DEFAULT_EVENT_TONES: Record<OverlayEventAlertKind, { frequencies: number[]; type: OscillatorType; step: number }> = {
  alpha: { frequencies: [620, 1040], type: "triangle", step: 0.08 },
  swarms: { frequencies: [1180, 860, 1180], type: "sine", step: 0.09 },  roamerReset: { frequencies: [520, 660, 880, 1040], type: "sine", step: 0.13 },
};

const playDefaultEventChime = (volume: number, kind: OverlayEventAlertKind) => {
  const context = getAudioContext();
  if (!context) {
    return;
  }

  void context.resume().catch(() => undefined);

  const now = context.currentTime;
  const gain = context.createGain();
  const tone = DEFAULT_EVENT_TONES[kind];
  const duration = tone.step * Math.max(0, tone.frequencies.length - 1) + 0.22;
  const output = Math.max(0.0001, volume * 0.09);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(output, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, output * 0.5), now + duration * 0.55);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  for (const [index, frequency] of tone.frequencies.entries()) {
    const oscillator = context.createOscillator();
    const startsAt = now + index * tone.step;
    oscillator.type = tone.type;
    oscillator.frequency.setValueAtTime(frequency, startsAt);
    oscillator.connect(gain);
    oscillator.start(startsAt);
    oscillator.stop(startsAt + 0.2);
  }
  gain.connect(context.destination);

  window.setTimeout(() => void context.close().catch(() => undefined), Math.ceil((duration + 0.25) * 1000));
};

const getCustomEventSound = (settings: AlphaAlertAudioSettings, kind: OverlayEventAlertKind) => {
  if (kind === "swarms") return settings.swarmAlertSoundDataUrl;
  if (kind === "roamerReset") return settings.roamerResetAlertSoundDataUrl;
  return settings.alphaAlertSoundDataUrl;
};

export function playEventAlertSound(
  settings: AlphaAlertAudioSettings,
  kind: OverlayEventAlertKind,
  force = false,
) {
  if (!force && !settings.alphaAlertEnabled) {
    return;
  }

  const volume = clampVolume(settings.eventAlertVolumes?.[kind] ?? settings.alphaAlertVolume);
  if (volume <= 0) {
    return;
  }

  const customSoundDataUrl = getCustomEventSound(settings, kind);
  if (customSoundDataUrl) {
    const audio = new Audio(customSoundDataUrl);
    audio.volume = volume;
    void audio.play().catch(() => playDefaultEventChime(volume, kind));
    return;
  }

  playDefaultEventChime(volume, kind);
}

export function playAlphaAlertSound(settings: AlphaAlertAudioSettings, force = false) {
  playEventAlertSound(settings, "alpha", force);
}
