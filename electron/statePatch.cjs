const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const safeKey = key => !['__proto__', 'prototype', 'constructor'].includes(key);

function mergeStateChanges(current, base, next) {
  if (equal(base, next)) return current;
  if (Array.isArray(base) && Array.isArray(next) && Array.isArray(current) && [...base, ...next, ...current].every(item => object(item) && typeof item.id === 'string')) {
    const before = new Map(base.map(item => [item.id,item]));
    const live = new Map(current.map(item => [item.id,item]));
    const ids = new Set(next.map(item => item.id));
    return [...next.filter(item => !before.has(item.id) || live.has(item.id)).map(item => before.has(item.id) ? mergeStateChanges(live.get(item.id), before.get(item.id), item) : item), ...current.filter(item => !before.has(item.id) && !ids.has(item.id))];
  }
  if (object(base) && object(next) && object(current)) {
    const result = { ...current };
    for (const key of new Set([...Object.keys(base), ...Object.keys(next)])) {
      if (!safeKey(key) || equal(base[key],next[key])) continue;
      if (!Object.hasOwn(next,key)) delete result[key];
      else result[key] = mergeStateChanges(current[key],base[key],next[key]);
    }
    return result;
  }
  return next;
}
module.exports = { mergeStateChanges };
