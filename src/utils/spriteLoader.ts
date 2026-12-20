type SpritePriority = number | (() => number);
type Subscriber = { resolve: (value: string | null) => void; signal?: AbortSignal; abort: () => void };
type SpriteJob = { url: string; priority: number; subscribers: Set<Subscriber>; cancel?: () => void };
const MAX_JOBS = 6;
const pending = new Map<string, SpriteJob>();
const queue: SpriteJob[] = [];
const successful = new Map<string, true>();
const failed = new Map<string, number>();
let active = 0;
const counters = { started: 0, shared: 0, cacheHits: 0, failedSkips: 0, peakActive: 0 };

function remember<T>(map: Map<string, T>, key: string, value: T, limit = 256) {
  map.delete(key); map.set(key, value);
  if (map.size > limit) map.delete(map.keys().next().value!);
}
function drain() {
  queue.sort((a, b) => a.priority - b.priority);
  while (active < MAX_JOBS && queue.length) {
    if (queue[0].priority > 0 && active >= 2) break;
    const job = queue.shift()!;
    if (!job.subscribers.size) { pending.delete(job.url); continue; }
    active++; counters.started++; counters.peakActive = Math.max(counters.peakActive, active);
    const image = new Image();
    let done = false;
    const finish = (loaded: boolean, cancelled = false, timedOut = false) => {
      if (done) return;
      done = true; clearTimeout(timeout); image.onload = null; image.onerror = null;
      pending.delete(job.url); active--;
      if (loaded) remember(successful, job.url, true, 128);
      else if (!cancelled) remember(failed, job.url, Date.now() + (timedOut ? 5_000 : 30_000));
      for (const subscriber of job.subscribers) { subscriber.signal?.removeEventListener('abort', subscriber.abort); subscriber.resolve(loaded ? job.url : null); }
      job.subscribers.clear(); image.src = ''; drain();
    };
    const timeout = setTimeout(() => finish(false, false, true), /(?:\/sprites\/|^sprites\/|play\.pokemonshowdown\.com\/sprites\/)/i.test(job.url) ? 15_000 : /^https?:/i.test(job.url) ? 4_000 : 1_800);
    image.onload = () => finish(image.naturalWidth > 0);
    image.onerror = () => finish(false);
    job.cancel = () => finish(false, true);
    image.src = job.url;
    if (image.complete) queueMicrotask(() => finish(image.naturalWidth > 0));
  }
}
function requestSource(url: string, priority: number, signal?: AbortSignal): Promise<string | null> {
  if (signal?.aborted) return Promise.resolve(null);
  if (successful.has(url)) { counters.cacheHits++; return Promise.resolve(url); }
  if ((failed.get(url) ?? 0) > Date.now()) { counters.failedSkips++; return Promise.resolve(null); }
  failed.delete(url);
  let job = pending.get(url);
  if (job) { counters.shared++; job.priority = Math.min(job.priority, priority); }
  else { job = { url, priority, subscribers: new Set() }; pending.set(url, job); queue.push(job); }
  const target = job;
  return new Promise(resolve => {
    const subscriber: Subscriber = { resolve, signal, abort: () => {
      target.subscribers.delete(subscriber); resolve(null);
      queueMicrotask(() => { if (!target.subscribers.size && pending.get(url) === target) { if (target.cancel) target.cancel(); else { const index = queue.indexOf(target); if (index >= 0) queue.splice(index, 1); pending.delete(url); } } });
    } };
    target.subscribers.add(subscriber); signal?.addEventListener('abort', subscriber.abort, { once: true });
    // Batch observer callbacks so visible images enter the queue before nearby preloads.
    queueMicrotask(drain);
  });
}
export async function loadSprite(sources: readonly string[], options: { priority?: SpritePriority; signal?: AbortSignal } = {}) {
  const urls = [...new Set(sources.filter(Boolean))];
  // Source order encodes style and fallback priority, not just cache speed.
  for (const url of urls) {
    if (options.signal?.aborted) return null;
    const result = await requestSource(url, typeof options.priority === 'function' ? options.priority() : options.priority ?? 0, options.signal);
    if (result) return result;
  }
  return null;
}
export function promoteSpriteSources(sources: readonly string[]) { for (const url of sources) { const job = pending.get(url); if (job) job.priority = 0; } drain(); }
export function invalidateSprite(url: string) { successful.delete(url); remember(failed, url, Date.now() + 5_000); }
export function spriteLoaderStats() { return { ...counters, active, queued: queue.length, pending: pending.size, rememberedSuccesses: successful.size, rememberedFailures: failed.size }; }
