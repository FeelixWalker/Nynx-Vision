import { useEffect, useMemo, useState } from "react";
import type { PokemonRecord } from "../types";
import { hydratePokemonRecord, loadPokemonSeedRecords } from "../utils/pokemonDataLoader";
import { normalizePokemonLookupKey, pokemonLookupIndex } from "../utils/pokemonLookup";
export { normalizePokemonLookupKey } from "../utils/pokemonLookup";

let pokemonIndexPromise: Promise<PokemonRecord[]> | null = null;
const getPokemonIndex = () => {
  pokemonIndexPromise ??= loadPokemonSeedRecords().catch((error) => {
    pokemonIndexPromise = null;
    throw error;
  });
  return pokemonIndexPromise;
};

export function useEventPokemonMetadata(names: string[], hydrateCatchRates = false) {
  const targetKey = useMemo(
    () => [...new Set(names.map(normalizePokemonLookupKey).filter(Boolean))].sort().join("|"),
    [names],
  );
  const [recordsByName, setRecordsByName] = useState(new Map<string, PokemonRecord>());
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");

  useEffect(() => {
    const targetNames = targetKey ? targetKey.split("|") : [];
    if (!targetNames.length) {
      setRecordsByName(new Map());
      setStatus("ready");
      return;
    }

    let active = true;
    setStatus("loading");
    void getPokemonIndex()
      .then(async (records) => {
        const index = pokemonLookupIndex(records);
        const selected = targetNames.map((name) => index.get(name)).filter((record): record is PokemonRecord => Boolean(record));
        const resolved = hydrateCatchRates
          ? await Promise.all(selected.map((record) => hydratePokemonRecord(record)))
          : selected;
        if (!active) return;
        setRecordsByName(pokemonLookupIndex(resolved));
        setStatus("ready");
      })
      .catch(() => {
        if (active) setStatus("error");
      });

    return () => {
      active = false;
    };
  }, [hydrateCatchRates, targetKey]);

  return { recordsByName, status };
}
