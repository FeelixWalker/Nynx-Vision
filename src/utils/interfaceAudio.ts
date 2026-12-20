import { readScopedSettings, scopedSettingsKey } from "./settingsScope";

export type InterfaceSoundPreset =
  | "dex"
  | "crystal"
  | "soft"
  | "arcade"
  | "glass";

export interface InterfaceAudioSettings {
  masterMuted: boolean;
  masterVolume: number;
  musicMuted: boolean;
  musicVolume: number;
  interfaceMuted: boolean;
  interfaceVolume: number;
  interfaceSoundsEnabled: boolean;
  interfaceSoundPreset: InterfaceSoundPreset;
}

const LEGACY_AUDIO_STORAGE_KEY = "pokemmo-audio-settings-v1";
export const AUDIO_STORAGE_KEY = scopedSettingsKey(LEGACY_AUDIO_STORAGE_KEY);

export const defaultAudioSettings: InterfaceAudioSettings = {
  masterMuted: false,
  masterVolume: 50,
  musicMuted: false,
  musicVolume: 50,
  interfaceMuted: false,
  interfaceVolume: 50,
  interfaceSoundsEnabled: true,
  interfaceSoundPreset: "dex",
};

const soundPresets: Record<
  InterfaceSoundPreset,
  {
    hover: [number, number];
    click: [number, number];
    type: OscillatorType;
  }
> = {
  dex: {
    hover: [780, 1040],
    click: [620, 930],
    type: "sine",
  },
  crystal: {
    hover: [1100, 1480],
    click: [840, 1280],
    type: "triangle",
  },
  soft: {
    hover: [420, 620],
    click: [360, 520],
    type: "sine",
  },
  arcade: {
    hover: [920, 1240],
    click: [520, 780],
    type: "square",
  },
  glass: {
    hover: [1320, 1760],
    click: [960, 1440],
    type: "triangle",
  },
};

const interactiveSelector = [
  "button",
  "a[href]",
  "summary",
  "select",
  "input",
  "textarea",
  "[role='button']",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

const clampPercent = (value: unknown, fallback: number) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : fallback;
};

const normalizePreset = (value: unknown): InterfaceSoundPreset =>
  value === "crystal" || value === "soft" || value === "arcade" || value === "glass" || value === "dex"
    ? value
    : "dex";

export function readInterfaceAudioSettings(): InterfaceAudioSettings {
  if (typeof window === "undefined") {
    return defaultAudioSettings;
  }

  try {
    const parsed = JSON.parse(
      readScopedSettings(LEGACY_AUDIO_STORAGE_KEY) ?? "{}",
    ) as Partial<InterfaceAudioSettings>;

    return {
      masterMuted: Boolean(parsed.masterMuted),
      masterVolume: clampPercent(parsed.masterVolume, defaultAudioSettings.masterVolume),
      musicMuted: Boolean(parsed.musicMuted),
      musicVolume: clampPercent(parsed.musicVolume, defaultAudioSettings.musicVolume),
      interfaceMuted: Boolean(parsed.interfaceMuted),
      interfaceVolume: clampPercent(parsed.interfaceVolume, defaultAudioSettings.interfaceVolume),
      interfaceSoundsEnabled: parsed.interfaceSoundsEnabled !== false,
      interfaceSoundPreset: normalizePreset(parsed.interfaceSoundPreset),
    };
  } catch {
    return defaultAudioSettings;
  }
}

let audioContext: AudioContext | null = null;
let lastHoverTarget: Element | null = null;
let lastHoverAt = 0;

function getAudioContext() {
  const AudioContextConstructor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextConstructor) {
    return null;
  }

  audioContext ??= new AudioContextConstructor();
  return audioContext;
}

function isUnavailable(element: Element) {
  return (
    element instanceof HTMLButtonElement ||
    element instanceof HTMLInputElement ||
    element instanceof HTMLSelectElement ||
    element instanceof HTMLTextAreaElement
  )
    ? element.disabled
    : element.getAttribute("aria-disabled") === "true";
}

export function playInterfaceSound(
  kind: "hover" | "click",
  settings: InterfaceAudioSettings = readInterfaceAudioSettings(),
) {
  if (
    !settings.interfaceSoundsEnabled ||
    settings.masterMuted ||
    settings.interfaceMuted ||
    settings.masterVolume <= 0 ||
    settings.interfaceVolume <= 0
  ) {
    return;
  }

  const context = getAudioContext();
  if (!context) {
    return;
  }

  void context.resume().catch(() => undefined);

  const preset = soundPresets[settings.interfaceSoundPreset] ?? soundPresets.dex;
  const [startFrequency, endFrequency] = preset[kind];
  const now = context.currentTime;
  const duration = kind === "hover" ? 0.045 : 0.075;
  const volume = (settings.masterVolume / 100) * (settings.interfaceVolume / 100);
  const gain = context.createGain();
  const oscillator = context.createOscillator();

  oscillator.type = preset.type;
  oscillator.frequency.setValueAtTime(startFrequency, now);
  oscillator.frequency.exponentialRampToValueAtTime(endFrequency, now + duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * (kind === "hover" ? 0.018 : 0.035)), now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + duration + 0.01);
}

export function installInterfaceAudio(getSettings: () => InterfaceAudioSettings) {
  if (typeof document === "undefined") {
    return () => undefined;
  }

  const onPointerOver = (event: PointerEvent) => {
    const target = event.target instanceof Element ? event.target.closest(interactiveSelector) : null;
    const now = Date.now();

    if (!target || isUnavailable(target) || (target === lastHoverTarget && now - lastHoverAt < 180)) {
      return;
    }

    lastHoverTarget = target;
    lastHoverAt = now;
    playInterfaceSound("hover", getSettings());
  };

  const onClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target.closest(interactiveSelector) : null;

    if (!target || isUnavailable(target)) {
      return;
    }

    playInterfaceSound("click", getSettings());
  };

  document.addEventListener("pointerover", onPointerOver, true);
  document.addEventListener("click", onClick, true);

  return () => {
    document.removeEventListener("pointerover", onPointerOver, true);
    document.removeEventListener("click", onClick, true);
  };
}
