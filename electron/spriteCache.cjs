const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const MAX_SPRITE_BYTES = 10 * 1024 * 1024;
function createSpriteCache(root, fetchSprite = fetch, dimension = '2d') {
  if (!['2d', '3d'].includes(dimension)) throw new Error('Invalid sprite dimension');
  const pending = new Map();
  const queue = [];
  let active = 0;
  async function download(url) {
    if (active >= 4) await new Promise(resolve => queue.push(resolve));
    active++;
    try {
      const response = await fetchSprite(url, { signal: AbortSignal.timeout(12000), redirect: "error" });
      if (!response.ok || Number(response.headers.get("content-length")) > MAX_SPRITE_BYTES) throw new Error("Sprite unavailable");
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > MAX_SPRITE_BYTES) throw new Error("Sprite too large");
        chunks.push(chunk);
      }
      const data = Buffer.concat(chunks);
      if (!/^GIF8[79]a$/.test(data.subarray(0, 6).toString()) || data.length < 10) throw new Error("Invalid sprite image");
      return data;
    } finally {
      active--;
      queue.shift()?.();
    }
  }
  return async function resolveSprite(pathname) {
    const match = /^sprites\/(2d|3d)\/(normal|shiny)\/([a-z0-9][a-z0-9_-]{0,99})\.gif$/i.exec(pathname);
    if (!match) return null;
    const [, requestedDimension, variant, name] = match;
    if (requestedDimension.toLowerCase() !== dimension) return null;
    const key = `${variant.toLowerCase()}/${name.toLowerCase()}.gif`;
    const target = path.join(root, key);
    try { if ((await fs.stat(target)).isFile()) return { path: target, contentEncoding: "" }; } catch {}
    if (pending.has(key)) return pending.get(key);
    const request = (async () => {
      let temporary;
      try {
        const folder = `${dimension === '3d' ? 'ani' : 'gen5ani'}${variant.toLowerCase() === 'shiny' ? '-shiny' : ''}`;
        const data = await download(`https://play.pokemonshowdown.com/sprites/${folder}/${name.toLowerCase()}.gif`);
        await fs.mkdir(path.dirname(target), { recursive: true });
        temporary = `${target}.${randomUUID()}.tmp`;
        await fs.writeFile(temporary, data);
        await fs.rename(temporary, target);
        return { path: target, contentEncoding: "" };
      } catch { return null; }
      finally { if (temporary) await fs.rm(temporary, { force: true }).catch(() => {}); }
    })();
    pending.set(key, request);
    try { return await request; } finally { pending.delete(key); }
  };
}
module.exports = { createSpriteCache };
