import type { PokemonRecord } from "../types";

interface PokemonDataManifest {
  version: number;
  index: string;
  idToChunk: Record<string, string>;
  chunks: string[];
}

type PokemonDetails = Partial<Pick<
  PokemonRecord,
  "baseStats" | "catchRates" | "moves" | "abilities" | "notes" | "sourceUrl" | "wikiLastFetchedAt"
>>;

const dataRoot = `${import.meta.env.BASE_URL}data/`;
const manifestUrl = `${dataRoot}pokemon.optimized-manifest.json`;
const fallbackUrl = `${dataRoot}pokemon.seed.json`;
let activeManifest: PokemonDataManifest | null = null;
let manifestRequest: Promise<PokemonDataManifest | null> | null = null;
const chunkRequests = new Map<string, Promise<Record<string, PokemonDetails>>>();
const hydratedDetails = new Map<string, PokemonDetails>();
let seedRequest: Promise<PokemonRecord[]> | null = null;
const resolvedChunks = new Map<string, Record<string, PokemonDetails>>();
function remember<T>(cache: Map<string, T>, key: string, value: T, limit: number) {
  cache.delete(key); cache.set(key, value);
  if (cache.size > limit) cache.delete(cache.keys().next().value!);
}

const fetchManifest = (signal?: AbortSignal) => {
  if (activeManifest) return Promise.resolve(activeManifest);
  if (manifestRequest) return manifestRequest;
  manifestRequest = fetch(manifestUrl, { cache: "default" })
    .then(async (response) => {
      if (!response.ok) return null;
      const manifest = await response.json() as PokemonDataManifest;
      if (!manifest?.index || !manifest.idToChunk || !Array.isArray(manifest.chunks)) return null;
      activeManifest = manifest;
      return manifest;
    })
    .catch((error) => {
      manifestRequest = null;
      if (signal?.aborted) throw error;
      return null;
    });
  return manifestRequest;
};

export const loadPokemonSeedRecords = async (signal?: AbortSignal) => {
  if (signal?.aborted) throw new DOMException('Aborted','AbortError');
  seedRequest ??= (async () => {
  const manifest = await fetchManifest();
  const response = await fetch(manifest ? `${dataRoot}${manifest.index}` : fallbackUrl, {
    cache: "default",
  });
  if (!response.ok) {
    throw new Error(`Could not load Pokemon data (${response.status}).`);
  }
  const records = await response.json() as PokemonRecord[];
  if (!Array.isArray(records) || records.some(record => !record || typeof record.id !== 'string')) throw new Error('Invalid Pokemon index.');
  return records;
  })().catch(error => { seedRequest=null; throw error; });
  if (!signal) return seedRequest;
  return new Promise<PokemonRecord[]>((resolve,reject) => {
    const abort = () => reject(new DOMException('Aborted','AbortError'));
    signal.addEventListener('abort',abort,{once:true});
    seedRequest!.then(value=>{ signal.removeEventListener('abort',abort); if (!signal.aborted) resolve(value); },error=>{ signal.removeEventListener('abort',abort); reject(error); });
  });
};

const loadDetailChunk = (file: string) => {
  const resolved = resolvedChunks.get(file);
  if (resolved) { remember(resolvedChunks, file, resolved, 3); return Promise.resolve(resolved); }
  const cached = chunkRequests.get(file);
  if (cached) return cached;
  const request = fetch(`${dataRoot}${file}`, { cache: "default" })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Could not load Pokemon detail chunk (${response.status}).`);
      const details = await response.json() as Record<string, PokemonDetails>;
      if (!details || typeof details !== 'object' || Array.isArray(details)) throw new Error('Invalid Pokemon detail chunk.');
      remember(resolvedChunks, file, details, 3);
      return details;
    })
    .catch((error) => {
      chunkRequests.delete(file);
      throw error;
    }).finally(() => { chunkRequests.delete(file); });
  chunkRequests.set(file, request);
  return request;
};

const mergeDetails = (record: PokemonRecord, details?: PokemonDetails) => {
  if (!details) return record;
  remember(hydratedDetails, record.id, details, 48);
  return { ...record, ...details };
};

export const hasDeferredPokemonDetails = () => Boolean(activeManifest);
export const isPokemonDetailHydrated = (pokemonId: string, record?: PokemonRecord) => {
  if (!activeManifest) return true;
  const details = hydratedDetails.get(pokemonId);
  return Boolean(details && (!record || (Object.keys(details) as (keyof PokemonDetails)[]).every(key=>record[key]===details[key])));
};

export const hydratePokemonRecord = async (record: PokemonRecord) => {
  if (!activeManifest) return record;
  const cached = hydratedDetails.get(record.id);
  if (cached) { remember(hydratedDetails, record.id, cached, 48); return { ...record,...cached }; }
  const file = activeManifest.idToChunk[record.id];
  if (!file) return record;
  const chunk = await loadDetailChunk(file);
  return mergeDetails(record, chunk[record.id]);
};

export const hydrateAllPokemonRecords = async (records: PokemonRecord[], signal?: AbortSignal) => {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  if (!activeManifest) return records;
  const files = activeManifest.chunks;
  const chunks: Record<string, PokemonDetails>[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(3, files.length) }, async () => {
    while (next < files.length) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const index = next++; chunks[index] = await loadDetailChunk(files[index]);
    }
  }));
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const detailsById = Object.assign({}, ...chunks) as Record<string, PokemonDetails>;
  return records.map((record) => detailsById[record.id] ? { ...record, ...detailsById[record.id] } : record);
};

export const pokemonDataCacheStats = () => ({ pendingChunks: chunkRequests.size, retainedChunks: resolvedChunks.size, retainedDetails: hydratedDetails.size });
