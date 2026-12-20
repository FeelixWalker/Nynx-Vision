import { createContext } from "react";
import defaults from "../../electron/premiumVfxDefaults.json";
export type VfxQuality = "low" | "medium" | "high" | "ultra";
export interface PremiumVfxSettings {
  enabled: boolean;
  quality: VfxQuality;
  density: number;
  glow: number;
  ribbonDetail: number;
  speed: number;
  brightness: number;
  reducedMotion: boolean;
  secondaryBlend: number;
}
export const PREMIUM_VFX_KEY = "nynx-premium-vfx-v1";
export const DEFAULT_PREMIUM_VFX = defaults as PremiumVfxSettings;
export const PremiumVfxContext = createContext<PremiumVfxSettings>(DEFAULT_PREMIUM_VFX);
export const QUALITY_BUDGETS = {
  low: { segments: 48, ribbons: 2, particles: 64, dpr: .85, fps: 30, filaments: 2 },
  medium: { segments: 96, ribbons: 3, particles: 140, dpr: 1, fps: 60, filaments: 3 },
  high: { segments: 180, ribbons: 4, particles: 280, dpr: 1.5, fps: 60, filaments: 5 },
  ultra: { segments: 280, ribbons: 5, particles: 480, dpr: 2, fps: 60, filaments: 7 },
} as const;
export function normalizePremiumVfx(value: unknown): PremiumVfxSettings {
  const input = value && typeof value === "object" ? value as Partial<PremiumVfxSettings> : {};
  const result = { ...DEFAULT_PREMIUM_VFX };
  result.enabled = input.enabled !== false;
  result.reducedMotion = input.reducedMotion === true;
  result.quality = ["low", "medium", "high", "ultra"].includes(String(input.quality)) ? input.quality! : "high";
  for (const key of ["density", "glow", "ribbonDetail", "speed", "brightness", "secondaryBlend"] as const) {
    const max = key === "secondaryBlend" ? 50 : key === "speed" ? 300 : 200;
    const min = key === "speed" ? 25 : key === "ribbonDetail" ? 25 : 0;
    result[key] = typeof input[key] === "number" && Number.isFinite(input[key]) ? Math.max(min, Math.min(max, input[key]!)) : result[key];
  }
  return result;
}
export function readPremiumVfx(storage: Pick<Storage, "getItem">): PremiumVfxSettings {
  try { return normalizePremiumVfx(JSON.parse(storage.getItem(PREMIUM_VFX_KEY) ?? "null")); }
  catch { return { ...DEFAULT_PREMIUM_VFX }; }
}
