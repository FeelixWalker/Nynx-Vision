import { createContext, useEffect, useMemo, useState } from "react";
import { loadPokemonSeedRecords } from "../utils/pokemonDataLoader";
import { normalizePokemonLookupKey, pokemonLookupIndex } from "../utils/pokemonLookup";

type SwarmVisibility = (name: string) => boolean;
export function useSwarmVisibility(hidden: number[] = []): SwarmVisibility {
  const key = hidden.join(",");
  const filtering = Boolean(key);
  const [lookup, setLookup] = useState<Map<string, { shinyTier?: number | null }> | null>(null);
  useEffect(() => {
    if (!filtering || lookup) return;
    let active = true;
    void loadPokemonSeedRecords().then(records => {
      if (active) setLookup(pokemonLookupIndex(records));
    }).catch(() => {
      if (active) setLookup(new Map());
    });
    return () => { active = false; };
  }, [filtering, lookup]);
  return useMemo(() => {
    if (!key) return () => true;
    if (!lookup) return () => false;
    const excluded = new Set(key.split(",").map(Number));
    return (name: string) => !excluded.has(lookup.get(normalizePokemonLookupKey(name))?.shinyTier ?? -1);
  }, [key, lookup]);
}

export const OpticReadout = createContext<{ rates: boolean; showSwarm: SwarmVisibility } | null>(null);
export const reportKey = (s: { pokemon: string; region: string; location: string }) =>
  JSON.stringify([s.pokemon, s.region, s.location]);

type Arrival = {kind:"alpha"|"swarm"; key:string; name:string; location:string};
let serial = 0;

function findSlot(report:Arrival) {
  const selector = report.kind === "alpha" ? ".overlay-alpha-sprite" : ".overlay-swarm-sprite";
  return Array.from(document.querySelectorAll<HTMLElement>(selector+"[data-arrival]"))
    .find(node => node.dataset.arrival === report.key);
}

export function OpticFeed({ enabled, alpha, swarms, showSwarm }: {showSwarm:SwarmVisibility; enabled:boolean; alpha:boolean; swarms:boolean}) {
  useEffect(() => {
    const send = window.supplyOverlay?.visionArrival;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    if (!enabled || !send || motion.matches) return;
    const queue: Arrival[] = [];
    let stopped = false;
    let running = false;
    let active = 0;
    const cancelled = () => stopped || motion.matches;
    const run=async(report:Arrival)=>{
      // The shared feed publishes before React has committed the new list.
      let slot: HTMLElement | undefined;
      for (let i=0; i<18 && !cancelled(); i++) {
        await new Promise(resolve=>setTimeout(resolve,55));
        slot=findSlot(report);
        if (slot) {
          if (report.kind==="swarm") slot.scrollIntoView({block:"nearest",inline:"nearest"});
          if (slot.querySelector("img") || i>=9) break;
        }
      }
      if (!slot || cancelled()) return;
      const id=++serial;
      active=id;
      const image=slot.querySelector("img");
      const shown=await send({action:"show",id,kind:report.kind,name:report.name,location:report.location,sprite:image?.currentSrc || image?.src || ""});
      if (!shown) return;
      // Remeasure just before flight, after any window movement or newer report.
      const target=findSlot(report);
      if (cancelled() || !target) return void await send({action:"cancel",id});
      target.scrollIntoView({block:"nearest",inline:"nearest"});
      const rect=target.getBoundingClientRect();
      if (!rect.width || !rect.height) return void await send({action:"cancel",id});
      const landed = await send({action:"dock",id,x:rect.x+rect.width/2,y:rect.y+rect.height/2,size:Math.min(rect.width,rect.height)});
      if (landed && !cancelled() && target.isConnected) {
        const color=report.kind==="alpha"?"#ff4868":"#4bbaff";
        target.animate([{filter:"brightness(1.65) drop-shadow(0 0 8px "+color+")"},{filter:"brightness(1)"}],{duration:520});
      }
    }
    const drain=async()=>{
      if (running) return;
      running=true;
      while (queue.length && !cancelled()) {
        try { await run(queue.shift()!); }
        catch { if (active) await send({action:"cancel",id:active}).catch(()=>false); }
        finally { active=0; }
      }
      running=false;
    };
    const enqueue=(event:Event)=>{
      const report=(event as CustomEvent<Arrival>).detail;
      if (cancelled() || !(report.kind==="alpha"?alpha:swarms && showSwarm(report.name))) return;
      queue.push(report);
      void drain();
    };
    window.addEventListener("vision-arrival",enqueue);
    return ()=>{
      stopped=true;
      window.removeEventListener("vision-arrival",enqueue);
      if (active) void send({action:"cancel",id:active}).catch(()=>false);
    };
  },[enabled,alpha,swarms,showSwarm]);
  return null;
}
