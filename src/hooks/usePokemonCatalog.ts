import { useEffect, useState } from 'react';
import { loadPokemonSeedRecords } from '../utils/pokemonDataLoader';

export interface PokemonCatalogEntry { name: string; tier: number }

export function usePokemonCatalog() {
  const [catalog, setCatalog] = useState<PokemonCatalogEntry[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void loadPokemonSeedRecords(controller.signal).then(records => {
      if (!active) return;
      setCatalog(records.map(record => ({ name: record.name.trim(), tier: Number.isFinite(Number(record.shinyTier)) ? Number(record.shinyTier) : 1 }))
        .filter(record => record.name).sort((left, right) => left.name.localeCompare(right.name)));
    }).catch(() => { if (active) setCatalog([]); });
    return () => { active = false; controller.abort(); };
  }, []);
  return catalog;
}
