export const normalizePokemonLookupKey = (value: string) => value
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/\u2640/g, "f")
  .replace(/\u2642/g, "m")
  .replace(/[^a-z0-9]/g, "");

export function pokemonLookupIndex<T extends { name: string; id?: string; spriteNameOverride?: string }>(records: readonly T[]): Map<string, T> {
  const index = new Map<string, T>();
  // Exact display names win over aliases. Never strip form suffixes.
  for (const record of records) index.set(normalizePokemonLookupKey(record.name), record);
  for (const record of records) for (const alias of [record.id, record.spriteNameOverride]) {
    const key = normalizePokemonLookupKey(alias ?? '');
    if (key && !index.has(key)) index.set(key, record);
  }
  return index;
}
