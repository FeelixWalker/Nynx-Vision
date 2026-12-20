import {useLayoutEffect, useRef} from "react";

// Track the actual slots rather than assuming a fixed grid across Vision presets.
export function useSwarmLayout(enabled:boolean, order:string) {
  const grid=useRef<HTMLDivElement>(null);
  const slots=useRef(new Map<string,DOMRect>());
  useLayoutEffect(()=>{
    const node=grid.current;
    if(!enabled || !node){slots.current.clear();return}
    const cards=Array.from(node.querySelectorAll<HTMLElement>(":scope > a[data-report-key]"));
    const measure=()=>new Map(cards.map(card=>[card.dataset.reportKey!,card.getBoundingClientRect()]));
    const before=slots.current;
    const after=measure();
    slots.current=after;
    const animations:Animation[]=[];
    const motion=node.closest("[data-motion=true]") && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if(motion && before.size){
      for(const card of cards){
        const key=card.dataset.reportKey!;
        const a=before.get(key),b=after.get(key)!;
        if(!a){
          animations.push(card.animate([{opacity:0,translate:"0 4px"},{opacity:1,translate:"0 0"}],
            {duration:190,delay:65,fill:"backwards",easing:"ease-out"}));
        }else if(a.x!==b.x || a.y!==b.y){
          animations.push(card.animate([{translate:(a.x-b.x)+"px "+(a.y-b.y)+"px"},{translate:"0 0"}],
            {duration:260,easing:"cubic-bezier(.2,.75,.22,1)"}));
        }
      }
    }
    const resize=new ResizeObserver(()=>{
      if(!animations.some(a=>a.playState==="running" || a.pending))slots.current=measure();
    });
    resize.observe(node);
    return ()=>{resize.disconnect();animations.forEach(a=>a.cancel())};
  },[enabled,order]);
  return grid;
}
