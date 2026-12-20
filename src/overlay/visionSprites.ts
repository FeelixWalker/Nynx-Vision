import { getLocalSpriteUrl, getPokemonSpriteSources, getShowdownSpriteUrl, type SpriteStyle } from "../utils/sprite";

export function getVisionSpriteSources(name: string, variant: Parameters<typeof getPokemonSpriteSources>[1], style: SpriteStyle) {
  if (style === "gen5") return getPokemonSpriteSources(name, variant, undefined, style);
  const base = variant === "shiny" || variant === "shalpha" ? "shiny" : "normal";
  return [getShowdownSpriteUrl(name, base), getLocalSpriteUrl(name, base, undefined, "ani")];
}
