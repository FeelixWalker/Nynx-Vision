import type { PokemonRecord } from "../types";

export type PokemonLanguageCode = "en" | "es" | "zh" | "ja" | "ko" | "fr" | "pt";
export const normalizePokemonSearch = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function getLocalizedPokemonName(
  pokemon: PokemonRecord | undefined,
  language: PokemonLanguageCode | string,
) {
  if (!pokemon) {
    return "";
  }

  if (language === "en") {
    return pokemon.name;
  }

  return pokemon.localizedNames?.[language] || pokemon.name;
}

export function getPokemonSearchText(pokemon: PokemonRecord, language: PokemonLanguageCode | string) {
  return normalizePokemonSearch([
    pokemon.name,
    getLocalizedPokemonName(pokemon, language),
    ...Object.values(pokemon.localizedNames ?? {}),
  ]
    .filter(Boolean)
    .join(" "));
}
