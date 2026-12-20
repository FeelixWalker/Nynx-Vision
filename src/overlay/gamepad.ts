import type { SupplyOverlayState } from "./types";

const BUTTON_LABELS: Record<number, string> = {
  0: "A / Cross",
  1: "B / Circle",
  2: "X / Square",
  3: "Y / Triangle",
  4: "LB / L1",
  5: "RB / R1",
  6: "LT / L2",
  7: "RT / R2",
  8: "Back / Select",
  9: "Start / Menu",
  10: "Left Stick",
  11: "Right Stick",
  12: "D-Pad Up",
  13: "D-Pad Down",
  14: "D-Pad Left",
  15: "D-Pad Right",
};

export const gamepadButtonValue = (buttonIndex: number) => `B${buttonIndex}`;

export const getGamepadButtonIndex = (value: string) => {
  const match = value.match(/^B(\d{1,2})$/);
  return match ? Number(match[1]) : null;
};

export const formatGamepadButton = (value: string) => {
  const index = getGamepadButtonIndex(value);
  if (index === null) {
    return "Set";
  }

  return BUTTON_LABELS[index] ?? `Button ${index}`;
};

export const findGamepadButtonOwner = (
  state: SupplyOverlayState,
  value: string,
  currentKey: string,
) => {
  if (!value) {
    return "";
  }

  const entries = state.supplies.flatMap((supply) => [
    [`item:${supply.id}:gamepad-increment`, supply.gamepadButton],
    [`item:${supply.id}:gamepad-decrement`, supply.decrementGamepadButton],
  ]);

  return entries.find(([key, button]) => key !== currentKey && button === value)?.[0] ?? "";
};

export const getGamepadDuplicateWarnings = (state: SupplyOverlayState) => {
  const seen = new Map<string, string>();
  const warnings: Record<string, string> = {};

  for (const supply of state.supplies) {
    const entries = [
      [`item:${supply.id}:gamepad-increment`, supply.gamepadButton],
      [`item:${supply.id}:gamepad-decrement`, supply.decrementGamepadButton],
    ];

    for (const [key, button] of entries) {
      if (!button) {
        continue;
      }

      const owner = seen.get(button);
      if (owner) {
        warnings[key] = `Already used by ${owner}`;
        warnings[owner] = `Also used by ${key}`;
        continue;
      }

      seen.set(button, key);
    }
  }

  return warnings;
};
