import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Slot = { sprite: HTMLElement; node: HTMLElement; size: number; position: string };

// Read all geometry before moving any canvas. A shared observer also keeps the
// cost of following the swarm entrance animation independent of event count.
function watchDashboard(hud: Element, field: HTMLElement) {
  const slots = new Set<Slot>();
  let frame = 0, followUntil = 0, settle = 0;
  function layout() {
    frame = 0;
    const bounds = field.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const scale = field.clientWidth / bounds.width;
    const measurements = Array.from(slots, slot => ({slot, box:slot.sprite.getBoundingClientRect()}));
    for (const {slot,box} of measurements) {
      const size = Math.min(384,Math.ceil(Math.max(box.width,box.height)*scale*2.1));
      if (!size) continue;
      // Keep drawing into the previous buffer during a drag. The final size
      // is rasterized at the configured resolution when movement stops.
      if (!slot.size || (!settle && slot.size !== size)) {
        slot.size = size;
        slot.node.style.width = slot.node.style.height = size+"px";
      }
      const x = (box.left + box.width/2 - bounds.left)*scale - size/2;
      const y = (box.top + box.height/2 - bounds.top)*scale - size/2;
      const position = "translate("+x+"px,"+y+"px) scale("+size/slot.size+")";
      if (position !== slot.position) slot.node.style.transform = slot.position = position;
    }
    if (performance.now() < followUntil) schedule();
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(layout);
  }
  function follow() {
    followUntil = performance.now()+320;
    schedule();
  }
  const resize = new ResizeObserver(() => {
    clearTimeout(settle);
    settle = window.setTimeout(() => { settle=0; schedule(); },115);
    schedule();
  });
  resize.observe(field);
  resize.observe(hud);
  const changes = new MutationObserver(records => {
    if (records.some(r => [...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1))) follow();
    else schedule();
  });
  changes.observe(hud,{subtree:true,childList:true,characterData:true});
  hud.addEventListener("scroll",schedule,true);
  return (sprite:HTMLElement,node:HTMLElement) => {
    const slot = {sprite,node,size:0,position:""};
    slots.add(slot);
    resize.observe(sprite);
    follow();
    return () => {
      slots.delete(slot);
      resize.unobserve(sprite);
      if (slots.size) return;
      clearTimeout(settle);
      cancelAnimationFrame(frame);
      changes.disconnect();
      resize.disconnect();
      hud.removeEventListener("scroll",schedule,true);
      dashboards.delete(hud);
    };
  };
}
const dashboards = new WeakMap<Element,ReturnType<typeof watchDashboard>>();

export function SpriteAura({ anchor, children }: { anchor: HTMLElement | null; children: ReactNode }) {
  const field = anchor?.closest("[data-optic]")?.querySelector<HTMLElement>(".optic-atmosphere");
  const aura = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = aura.current;
    const sprite = anchor?.parentElement?.querySelector<HTMLElement>(".overlay-alpha-sprite,.overlay-swarm-sprite,.overlay-roamer-sprite");
    const hud = anchor?.closest(".tracker-hud-layout");
    if (!field || !sprite || !node || !hud) return;
    const watch = dashboards.get(hud) ?? watchDashboard(hud,field);
    dashboards.set(hud,watch);
    return watch(sprite,node);
  },[field,anchor]);
  return field ? createPortal(<span ref={aura} className="optic-aura" style={{transformOrigin:"0 0"}}>{children}</span>,field) : children;
}
