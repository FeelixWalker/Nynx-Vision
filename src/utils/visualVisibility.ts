type VisibilityCallback = (visible: boolean) => void;
const observers = new Map<string, { observer: IntersectionObserver; callbacks: Map<Element, VisibilityCallback> }>();
export function observeVisualVisibility(node: Element, callback: VisibilityCallback, rootMargin = '0px') {
  if (typeof IntersectionObserver === 'undefined') { callback(true); return () => {}; }
  let group = observers.get(rootMargin);
  if (!group) {
    const callbacks = new Map<Element, VisibilityCallback>();
    const observer = new IntersectionObserver(entries => entries.forEach(entry => callbacks.get(entry.target)?.(entry.isIntersecting)), { rootMargin });
    group = { observer, callbacks }; observers.set(rootMargin, group);
  }
  const target = group;
  target.callbacks.set(node, callback); target.observer.observe(node);
  return () => { target.observer.unobserve(node); target.callbacks.delete(node); if (!target.callbacks.size) { target.observer.disconnect(); observers.delete(rootMargin); } };
}
const pageSubscribers = new Set<VisibilityCallback>();
const pageChanged = () => pageSubscribers.forEach(callback => callback(!document.hidden));
export function subscribePageVisibility(callback: VisibilityCallback) {
  if (!pageSubscribers.size) document.addEventListener('visibilitychange', pageChanged);
  pageSubscribers.add(callback); callback(!document.hidden);
  return () => { pageSubscribers.delete(callback); if (!pageSubscribers.size) document.removeEventListener('visibilitychange', pageChanged); };
}
export const SPRITE_STATE_EVENT = 'nynx-sprite-state';
export function spriteHostReady(host: Element) {
  const sprites = [...host.querySelectorAll<HTMLElement>('[data-sprite-state]')];
  return !sprites.length || sprites.some(sprite => sprite.dataset.spriteState === 'ready');
}
const spriteHosts = new Map<Element, Set<VisibilityCallback>>();
const spriteChanged = (event: Event) => {
  if (!(event.target instanceof Node)) return;
  for (const [host, callbacks] of spriteHosts) if (host.contains(event.target)) { const ready = spriteHostReady(host); callbacks.forEach(callback => callback(ready)); }
};
export function subscribeSpriteReadiness(host: Element, callback: VisibilityCallback) {
  if (!spriteHosts.size) document.addEventListener(SPRITE_STATE_EVENT, spriteChanged);
  let callbacks = spriteHosts.get(host);
  if (!callbacks) { callbacks = new Set(); spriteHosts.set(host, callbacks); }
  callbacks.add(callback); callback(spriteHostReady(host));
  return () => { callbacks!.delete(callback); if (!callbacks!.size) spriteHosts.delete(host); if (!spriteHosts.size) document.removeEventListener(SPRITE_STATE_EVENT, spriteChanged); };
}
