import { useEffect } from "react";

const surfaces = ".pokemon-row, .detail-panel, .sprite-card, .info-card, .evolution-link, .info-hub-resource, .supply-tile, .overlay-cave-panel, .overlay-events-panel, .overlay-roamers-panel, .poke-map-tools-panel, .rom-map-planner-panel, .rom-map-walkthrough-panel, .app-settings-category";
let leases = 0;
let release: (() => void) | undefined;

function attachMaterialLight() {
  let frame = 0;
  let point: { x: number; target: Element } | null = null;
  let active: HTMLElement | null = null;
  const clear = () => {
    active?.classList.remove("nynx-lit");
    active?.style.removeProperty("--nx-light-x");
    active = null;
  };
  const reset = () => {
    point = null;
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    clear();
  };
  const paint = () => {
    frame = 0;
    const target = point?.target.closest<HTMLElement>(surfaces) ?? null;
    const branded = target?.closest('[data-interface-preset="nynx"]');
    if (!target || !branded || document.hidden) { clear(); return; }
    if (active !== target) { clear(); active = target; }
    const box = target.getBoundingClientRect();
    active.classList.add("nynx-lit");
    active.style.setProperty("--nx-light-x", `${Math.max(0, Math.min(100, ((point!.x - box.left) / Math.max(1, box.width)) * 100))}%`);
  };
  const move = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    point = event.target instanceof Element ? { x: event.clientX, target: event.target } : null;
    if (!frame) frame = requestAnimationFrame(paint);
  };
  const hide = () => { if (document.hidden) reset(); };
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("blur", reset);
  document.addEventListener("pointerleave", reset);
  document.addEventListener("visibilitychange", hide);
  return () => {
    reset();
    window.removeEventListener("pointermove", move);
    window.removeEventListener("blur", reset);
    document.removeEventListener("pointerleave", reset);
    document.removeEventListener("visibilitychange", hide);
  };
}

export function useNynxMaterialLight(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let registered = false;
    const stop = () => {
      if (!registered) return;
      registered = false;
      if (--leases === 0) { release?.(); release = undefined; }
    };
    const sync = () => {
      if (motion.matches) { stop(); return; }
      if (!registered) { registered = true; if (leases++ === 0) release = attachMaterialLight(); }
    };
    sync();
    motion.addEventListener("change", sync);
    return () => { motion.removeEventListener("change", sync); stop(); };
  }, [enabled]);
}
