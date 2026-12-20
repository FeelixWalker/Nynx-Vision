import type { OverlayButtonColorKey } from "./types";
import visionLayoutDefaults from "../../electron/visionLayoutDefaults.json";

export const BUTTON_COLOR_LABELS: Record<OverlayButtonColorKey, string> = {
  "2d": "2D", "3d": "3D", items: "Item Tracker", alpha: "Alpha", swarms: "Swarms",
  roamers: "Roamers", hazards: "Hazards",
  settings: "Settings", screenshot: "Screenshot", lock: "Lock / Unlock", close: "Close",
};
export function normalizeButtonScale(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(60, Math.min(100, value))
    : visionLayoutDefaults.buttonScale;
}
export function normalizeButtonColors(value: unknown): Partial<Record<OverlayButtonColorKey, string>> {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return Object.fromEntries(Object.keys(BUTTON_COLOR_LABELS).flatMap(key => {
    const color = source[key];
    return typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? [[key, color]] : [];
  }));
}
