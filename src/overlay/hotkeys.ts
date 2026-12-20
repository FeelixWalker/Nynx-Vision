import type { KeyboardEvent } from "react";
import type { SupplyOverlayState } from "./types";

const NUMPAD_KEY_MAP: Record<string, string> = {
  Numpad0: "num0",
  Numpad1: "num1",
  Numpad2: "num2",
  Numpad3: "num3",
  Numpad4: "num4",
  Numpad5: "num5",
  Numpad6: "num6",
  Numpad7: "num7",
  Numpad8: "num8",
  Numpad9: "num9",
  NumpadAdd: "numadd",
  NumpadSubtract: "numsub",
  NumpadMultiply: "nummult",
  NumpadDivide: "numdiv",
  NumpadDecimal: "numdec",
};

const SPECIAL_KEY_MAP: Record<string, string> = {
  " ": "Space",
  Escape: "Esc",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  Delete: "Delete",
  Backspace: "Backspace",
  Tab: "Tab",
  Enter: "Enter",
  Insert: "Insert",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
};

const MODIFIER_KEYS = new Set([
  "Alt",
  "AltGraph",
  "Control",
  "Meta",
  "Shift",
]);

const normalize = (value: string) => value.trim().toLowerCase();

export const eventToAccelerator = (event: KeyboardEvent) => {
  if (event.key === "Escape" || event.key === "Backspace") {
    return "";
  }

  if (MODIFIER_KEYS.has(event.key)) {
    return null;
  }

  const parts: string[] = [];
  if (event.ctrlKey) {
    parts.push("Ctrl");
  }
  if (event.altKey) {
    parts.push("Alt");
  }
  if (event.shiftKey) {
    parts.push("Shift");
  }
  if (event.metaKey) {
    parts.push("Meta");
  }

  let key = NUMPAD_KEY_MAP[event.code] ?? SPECIAL_KEY_MAP[event.key] ?? event.key;
  if (/^Key[A-Z]$/.test(event.code)) {
    key = event.code.replace("Key", "");
  }
  if (/^Digit[0-9]$/.test(event.code)) {
    key = event.code.replace("Digit", "");
  }
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(event.key)) {
    key = event.key;
  }

  if (key.length === 1) {
    key = key.toUpperCase();
  }

  return [...parts, key].join("+");
};

export const findAcceleratorOwner = (
  state: SupplyOverlayState,
  accelerator: string,
  currentKey: string,
) => {
  const target = normalize(accelerator);
  if (!target) {
    return "";
  }

  const entries: Array<[string, string]> = [
    ["global:toggleOverlay", state.overlay.shortcuts.toggleOverlay],
    ["global:resetSession", state.overlay.shortcuts.resetSession],
    ["global:captureScreenshot", state.overlay.shortcuts.captureScreenshot],
  ];

  for (const supply of state.supplies) {
    entries.push([`item:${supply.id}:increment`, supply.hotkey]);
    entries.push([`item:${supply.id}:decrement`, supply.decrementHotkey]);
  }

  return entries.find(([key, value]) => key !== currentKey && normalize(value) === target)?.[0] ?? "";
};

export const getDuplicateWarnings = (state: SupplyOverlayState) => {
  const seen = new Map<string, string>();
  const warnings: Record<string, string> = {};
  const entries: Array<[string, string]> = [
    ["global:toggleOverlay", state.overlay.shortcuts.toggleOverlay],
    ["global:resetSession", state.overlay.shortcuts.resetSession],
    ["global:captureScreenshot", state.overlay.shortcuts.captureScreenshot],
  ];

  for (const supply of state.supplies) {
    entries.push([`item:${supply.id}:increment`, supply.hotkey]);
    entries.push([`item:${supply.id}:decrement`, supply.decrementHotkey]);
  }

  for (const [key, accelerator] of entries) {
    const normalized = normalize(accelerator);
    if (!normalized) {
      continue;
    }

    const owner = seen.get(normalized);
    if (owner) {
      warnings[key] = `Already used by ${owner}`;
      warnings[owner] = `Also used by ${key}`;
      continue;
    }

    seen.set(normalized, key);
  }

  return warnings;
};
