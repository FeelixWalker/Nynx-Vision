import palettes from "../../electron/pokemonTypePalette.json";
export const VFX_TYPES = ["Normal", "Fire", "Water", "Electric", "Grass", "Ice", "Fighting", "Poison", "Ground", "Flying", "Psychic", "Bug", "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy"] as const;
export type VfxType = typeof VFX_TYPES[number];
export interface TypeVfxDesign {
  name: string;
  palette: readonly [string, string, string, string];
  motion: number;
  shape: number;
  turns: number;
  width: number;
  pace: number;
  signature: number;
}
// Motion, geometry, particle shape and signature are independent of the palette.
export const TYPE_VFX: Record<VfxType, TypeVfxDesign> = {
  Normal: { name: "Celestial Harmony", palette: palettes.Normal as [string,string,string,string], motion: 17, shape: 1, turns: 1, width: .065, pace: .45, signature: 0 },
  Fire: { name: "Solar Inferno", palette: palettes.Fire as [string,string,string,string], motion: 0, shape: 1, turns: 1.65, width: .105, pace: .72, signature: 1 },
  Water: { name: "Celestial Tide", palette: palettes.Water as [string,string,string,string], motion: 1, shape: 3, turns: 1.3, width: .08, pace: .5, signature: 2 },
  Grass: { name: "Verdant Bloom", palette: palettes.Grass as [string,string,string,string], motion: 2, shape: 4, turns: 1.4, width: .065, pace: .38, signature: 3 },
  Electric: { name: "Thunder Pulse", palette: palettes.Electric as [string,string,string,string], motion: 3, shape: 2, turns: 1, width: .038, pace: 1.15, signature: 4 },
  Ice: { name: "Crystal Aurora", palette: palettes.Ice as [string,string,string,string], motion: 4, shape: 10, turns: 1.2, width: .11, pace: .35, signature: 5 },
  Psychic: { name: "Astral Mind", palette: palettes.Psychic as [string,string,string,string], motion: 5, shape: 6, turns: 1.2, width: .065, pace: .48, signature: 6 },
  Ghost: { name: "Phantom Veil", palette: palettes.Ghost as [string,string,string,string], motion: 6, shape: 0, turns: 1.6, width: .095, pace: .3, signature: 7 },
  Dark: { name: "Dark Miasma", palette: palettes.Dark as [string,string,string,string], motion: 7, shape: 2, turns: .8, width: .085, pace: .4, signature: 8 },
  Fairy: { name: "Enchanted Stardust", palette: palettes.Fairy as [string,string,string,string], motion: 8, shape: 1, turns: 1.8, width: .045, pace: .55, signature: 9 },
  Dragon: { name: "Sovereign Scales", palette: palettes.Dragon as [string,string,string,string], motion: 9, shape: 2, turns: 2, width: .14, pace: .45, signature: 10 },
  Fighting: { name: "Crimson Impact", palette: palettes.Fighting as [string,string,string,string], motion: 10, shape: 7, turns: 1, width: .09, pace: .85, signature: 11 },
  Rock: { name: "Shattered Bedrock", palette: palettes.Rock as [string,string,string,string], motion: 11, shape: 5, turns: 1, width: .075, pace: .28, signature: 12 },
  Ground: { name: "Hardened Earth", palette: palettes.Ground as [string,string,string,string], motion: 12, shape: 2, turns: 2.1, width: .09, pace: .38, signature: 13 },
  Flying: { name: "Zephyr Waltz", palette: palettes.Flying as [string,string,string,string], motion: 13, shape: 8, turns: 1.7, width: .055, pace: .62, signature: 14 },
  Bug: { name: "Chitin Swarm", palette: palettes.Bug as [string,string,string,string], motion: 14, shape: 9, turns: 1.5, width: .04, pace: .8, signature: 15 },
  Poison: { name: "Venom Radiance", palette: palettes.Poison as [string,string,string,string], motion: 15, shape: 3, turns: 1.6, width: .12, pace: .33, signature: 16 },
  Steel: { name: "Argent Cosmos", palette: palettes.Steel as [string,string,string,string], motion: 16, shape: 1, turns: 1, width: .045, pace: .5, signature: 17 },
};
export function vfxTypeForEffect(effect: string): VfxType | null {
  if (effect === "heavenly") return "Normal";
  return VFX_TYPES.find(type => `type-${type.toLowerCase()}` === effect) ?? null;
}
export function secondaryVfxType(primary: VfxType, types: readonly string[] = []): VfxType | null {
  const actual = pokemonVfxTypes(types);
  return actual.includes(primary) ? actual.find(type => type !== primary) ?? null : null;
}

export function pokemonVfxTypes(types: readonly string[] = []): VfxType[] {
  return [...new Set(types.flatMap(value => {
    const type = VFX_TYPES.find(type => type.toLowerCase() === value.trim().toLowerCase());
    return type ? [type] : [];
  }))].slice(0, 2);
}

// Species/form types own elemental geometry. Saved rarity effects may customize
// previews, but must never introduce an unrelated element on a Pokémon.
export function pokemonVfxEffect(requested: string | undefined, types: readonly string[] | undefined): string | undefined {
  if (types === undefined) return requested;
  const actual = pokemonVfxTypes(types);
  if (!actual.length) return undefined;
  return requested === 'heavenly' && actual[0] === 'Normal' ? requested : `type-${actual[0].toLowerCase()}`;
}
