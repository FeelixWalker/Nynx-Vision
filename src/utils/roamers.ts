export const ROAMING_ROTATION = [
  { bird: "Zapdos", beast: "Entei" },
  { bird: "Moltres", beast: "Suicune" },
  { bird: "Articuno", beast: "Raikou" },
] as const;

export type RoamingSlot = (typeof ROAMING_ROTATION)[number];

export function getCurrentRoamerSlotIndex(now: Date) {
  return now.getUTCMonth() % ROAMING_ROTATION.length;
}

export function getCurrentRoamerSlot(now: Date) {
  return ROAMING_ROTATION[getCurrentRoamerSlotIndex(now)];
}

export function getRoamerSlotAtOffset(now: Date, offset: number) {
  const index = (getCurrentRoamerSlotIndex(now) + offset) % ROAMING_ROTATION.length;
  return ROAMING_ROTATION[index];
}

export function getNextRoamerUtcReset(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0));
}

export function formatRoamerCountdown(milliseconds: number, padded = false) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const digits = (value: number) => padded ? String(value).padStart(2, '0') : String(value);
  return `${digits(days)}d ${digits(hours)}h ${digits(minutes)}m ${digits(seconds)}s`;
}

export function formatRoamerPair(slot: RoamingSlot) {
  return `${slot.bird} / ${slot.beast}`;
}
