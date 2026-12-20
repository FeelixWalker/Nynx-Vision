import type { PokemonCatalogEntry } from "../hooks/usePokemonCatalog";
import type { OverlaySettings } from "./types";

export type EventAlertFilterSettings = Pick<
  OverlaySettings,
  "eventAlertAllTiers" | "eventAlertTiers" | "eventAlertPokemonNames"
>;

export const normalizeEventAlertPokemonName = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLocaleLowerCase()
    .replace(/\u2640/gu, "f")
    .replace(/\u2642/gu, "m")
    .replace(/[^a-z0-9]/gu, "");

export const buildEventAlertTierIndex = (catalog: PokemonCatalogEntry[]) => {
  const index = new Map<string, number>();
  for (const pokemon of catalog) {
    index.set(normalizeEventAlertPokemonName(pokemon.name), pokemon.tier);
  }
  return index;
};

export const matchesEventAlertFilter = (
  pokemonName: string,
  tier: number | null | undefined,
  settings: EventAlertFilterSettings,
) => {
  if (settings.eventAlertAllTiers) {
    return true;
  }

  const hasSelectedTier = Number.isInteger(tier) && settings.eventAlertTiers.includes(Number(tier));
  if (hasSelectedTier) {
    return true;
  }

  const key = normalizeEventAlertPokemonName(pokemonName);
  return settings.eventAlertPokemonNames.some(
    (name) => normalizeEventAlertPokemonName(name) === key,
  );
};
