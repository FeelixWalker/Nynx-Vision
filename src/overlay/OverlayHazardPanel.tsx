import { VisionScan,type Match } from "./VisionScan";
import { Search, ShieldAlert, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PokemonImage } from "../components/PokemonImage";
import type { PokemonRecord } from "../types";
import { hydratePokemonRecord, loadPokemonSeedRecords } from "../utils/pokemonDataLoader";
import { detectMoveHazards, estimateWildMoves } from "../utils/moveHazards";
import type { SpriteStyle } from "../utils/sprite";
import { getVisionSpriteSources } from "./visionSprites";
import { useWorldEventFeed } from "../hooks/useWorldEventFeed";
import { NynxVisionMark } from "../components/NynxVisionMark";
import "./OverlayHazardPanel.css";

export function OverlayHazardPanel({ spriteStyle, onClose, embedded=false }: { embedded?: boolean; spriteStyle: SpriteStyle; onClose: () => void }) {
  const panel=useRef<HTMLElement>(null);
  const close=useRef(onClose);close.current=onClose;
  useLayoutEffect(()=>{
    const node=panel.current;if(!node)return;
    if(embedded) {
      const escape=(e:KeyboardEvent)=>{if(e.key==="Escape")close.current()};
      document.addEventListener("keydown",escape);
      return ()=>document.removeEventListener("keydown",escape);
    }
    const header=node.closest(".supply-shell")?.querySelector<HTMLElement>(".supply-titlebar");
    const anchor=header?.querySelector<HTMLElement>(".titlebar-hazards-button");
    const previous=document.activeElement as HTMLElement|null;
    const position=()=>{
      const top=Math.min((header?.getBoundingClientRect().bottom??42)+6,Math.max(8,innerHeight-80));
      const width=Math.min(390,innerWidth-16);
      const left=Math.max(8,Math.min((anchor?.getBoundingClientRect().right??innerWidth-8)-width,innerWidth-width-8));
      node.style.setProperty("--hazard-top",`${top}px`);node.style.setProperty("--hazard-left",`${left}px`);
      node.style.setProperty("--hazard-height",`${Math.max(60,innerHeight-top-8)}px`);
    };
    position();node.showPopover();node.querySelector<HTMLInputElement>(".overlay-hazard-search input")?.focus({preventScroll:true});
    const outside=(event:PointerEvent)=>{const target=event.target as Node;if(!node.contains(target)&&!anchor?.contains(target))close.current();};
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.preventDefault();event.stopPropagation();close.current();}};
    const observer=new ResizeObserver(position);if(header)observer.observe(header);
    window.addEventListener("resize",position);document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape,true);
    return()=>{observer.disconnect();window.removeEventListener("resize",position);document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape,true);const restore=node.contains(document.activeElement)||document.activeElement===document.body;node.hidePopover();if(restore&&previous?.isConnected)previous.focus({preventScroll:true});};
  },[]);
  const { feed } = useWorldEventFeed("overlay");
  const alpha = feed?.alpha ?? null;
  const alphaMoves = alpha?.sourceDetails?.moveset?.filter(Boolean) ?? [];
  const [records, setRecords] = useState<PokemonRecord[]>([]);
  const [query, setQuery] = useState(alpha?.name ?? "");
  const [selected, setSelected] = useState<PokemonRecord | null>(null);
  const [levelMode, setLevelMode] = useState<"single" | "range">("single");
  const [singleLevel, setSingleLevel] = useState("50");
  const [fromLevel, setFromLevel] = useState("20");
  const [toLevel, setToLevel] = useState("25");
  const [estimateAlpha, setEstimateAlpha] = useState(false);
  const [choices,setChoices]=useState<Match[]>([]);
  const manual=useRef(false);
  const useScan=(match:Match)=>{
    const record=records.find(r=>r.name===match.name);
    if(!record)return;
    manual.current=true;
    setSelected(old=>old?.id===record.id?old:record);setQuery(record.name);setChoices([]);
    setLevelMode("single");setSingleLevel(match.level?.toString()??"");setEstimateAlpha(true);
  };
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void loadPokemonSeedRecords()
      .then((next) => {
        if (!active) return;
        setRecords(next);
        const alphaRecord = next.find((record) => record.name.toLowerCase() === alpha?.name.toLowerCase());
        if (alphaRecord && !manual.current) {
          setSelected(alphaRecord);
          setQuery(alphaRecord.name);
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [alpha?.name]);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    void hydratePokemonRecord(selected).then((record) => { if (active) setSelected(record); }).catch(()=>undefined);
    return () => { active = false; };
  }, [selected?.id]);

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle || selected?.name.toLowerCase() === needle) return [];
    return records.filter((record) => record.name.toLowerCase().includes(needle)).slice(0, 8);
  }, [query, records, selected?.name]);
  const hasLiveAlphaMoves = Boolean(alpha && selected?.name.toLowerCase() === alpha.name.toLowerCase() && alphaMoves.length);
  const usesLiveAlphaMoves = hasLiveAlphaMoves && !estimateAlpha;
  const isRange = levelMode === "range";
  const start = Number(isRange ? fromLevel : singleLevel);
  const end = isRange ? Number(toLevel) : start;
  const rangeValid = Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end <= 100 && start <= end;
  const blocks: {start:number;end:number;moves:string[];newMoves:string[]}[] = [];
  if (selected && rangeValid && !usesLiveAlphaMoves) {
    for (let level = start; level <= end; level++) {
      const moves = estimateWildMoves(selected.moves ?? [], level).map(move => move.name);
      const previous = blocks[blocks.length - 1];
      if (previous && previous.moves.join("\0") === moves.join("\0")) previous.end = level;
      else blocks.push({start:level,end:level,moves,newMoves:previous ? moves.filter(move => !previous.moves.includes(move)) : []});
    }
  }
  const rows = usesLiveAlphaMoves ? [{ start:0, end:0, moves:alphaMoves, newMoves:[] }] : blocks;

  return (
    <aside ref={panel} popover={embedded ? undefined : "manual"} role="dialog" className="overlay-hazard-popover hazard-dex" aria-label="NYNX Hazards">
      <header>
        <span className="hazard-dex-identity"><strong>NYNX <span>HAZARDS</span></strong></span>
        <button type="button" onClick={onClose} aria-label="Close hazards"><X size={15} /></button>
      </header>
      <div className="hazard-dex-body">
      <div className={embedded ? "optic-hazard-controls" : undefined} style={embedded ? undefined : { display: "contents" }}>
      <section className="hazard-dex-bezel" aria-label="Species scanner">
      <div className="hazard-dex-screen-caption"><span>01 / SPECIES SCANNER</span><NynxVisionMark /></div>
      <div className="hazard-dex-display">
      {selected ? (
        <div className="overlay-hazard-summary">
          <span className="overlay-hazard-sprite"><PokemonImage sources={getVisionSpriteSources(selected.name, "normal", spriteStyle)} alt={selected.name} label="hazard preview sprite" /></span>
          <span><small className="hazard-dex-number">DEX / {String(selected.dex).padStart(4, "0")}</small><strong>{selected.name}</strong></span>
        </div>
      ) : <div className="hazard-dex-standby"><ShieldAlert size={32} aria-hidden="true"/><span>AWAITING SPECIES<small>Search below to inspect a moveset</small></span></div>}
      <label className="overlay-hazard-search">
        <span>Pokemon</span>
        <span><Search size={14} aria-hidden="true" /><input aria-label="Search Pokémon" value={query} onChange={(event) => { manual.current=true;setChoices([]);setQuery(event.target.value); if (event.target.value !== selected?.name) setSelected(null); }} placeholder="Search Pokemon" /></span>
      </label>
      {matches.length ? (
        <div className="overlay-hazard-results" role="group" aria-label="Pokemon search results">
          {matches.map((record) => <button type="button" key={record.id} onClick={() => { setSelected(record); setQuery(record.name); }}>{record.name}<small>#{String(record.dex).padStart(4, "0")}</small></button>)}
        </div>
      ) : null}
      </div>
      <div className="hazard-dex-speaker" aria-hidden="true"><i/><i/><i/><span>NYNX / FIELD INSTRUMENTS</span></div>
      </section>
      {embedded && !loading && <VisionScan onRead={matches=>matches.length===1?useScan(matches[0]):setChoices(matches)}/>}
      {choices.map((m,i)=><button type="button" key={i} onClick={()=>useScan(m)}>{m.name} {m.level?"Lv. "+m.level:""}</button>)}
      {hasLiveAlphaMoves && <button type="button" className="hazard-source-toggle" onClick={() => setEstimateAlpha(value => !value)}>{usesLiveAlphaMoves ? "Estimate by level" : "Use reported Alpha moves"}</button>}
      {!usesLiveAlphaMoves && <fieldset className="hazard-level-range">
        <legend>Pokémon level</legend>
        <div className="hazard-level-mode" role="group" aria-label="Level selection mode">
          <button type="button" aria-pressed={!isRange} onClick={() => setLevelMode("single")}>Single level</button>
          <button type="button" aria-pressed={isRange} onClick={() => setLevelMode("range")}>Level range</button>
        </div>
        {isRange ? <>
          <label>From<input type="number" min={1} max={100} step={1} value={fromLevel} onChange={event => setFromLevel(event.target.value)} aria-label="Minimum Pokémon level" /></label>
          <label>To<input type="number" min={1} max={100} step={1} value={toLevel} onChange={event => setToLevel(event.target.value)} aria-label="Maximum Pokémon level" /></label>
        </> : <label className="hazard-single-level">Level<input type="number" min={1} max={100} step={1} value={singleLevel} onChange={event => setSingleLevel(event.target.value)} aria-label="Pokémon level" /></label>}
        {!rangeValid && <small role="status">{isRange ? "Enter levels from 1 to 100, with From at or below To." : "Enter a level from 1 to 100."}</small>}
      </fieldset>}
      </div>
      <div className="hazard-dex-hinge" aria-hidden="true"><i/><span/><i/></div>
      <section className="hazard-dex-readout" aria-label="Move hazard readout" aria-live="polite" aria-busy={loading}>
      <div className="hazard-dex-readout-title"><ShieldAlert size={14} aria-hidden="true"/><strong>02 / HAZARD READOUT</strong><span>{usesLiveAlphaMoves ? "REPORTED" : "ESTIMATED"}</span></div>
      {usesLiveAlphaMoves ? (
        <div className="overlay-hazard-live-note"><b>Live Alpha moves loaded</b><span>{alpha?.name} uses the reported moveset below.</span></div>
      ) : null}
      {loading ? <div className="overlay-hazard-empty">Loading the local Dex…</div> : selected ? (
        <>
          <div className="hazard-level-results">{rows.map(row => {
            const hazards = detectMoveHazards(row.moves);
            return <section className="hazard-level-result" key={row.start}>
              {!usesLiveAlphaMoves && <h3>{row.start === row.end ? "Level " + row.start : "Levels " + row.start + "–" + row.end}</h3>}
              <div className="overlay-hazard-moves">{row.moves.length ? row.moves.map(move => <span className={row.newMoves.includes(move) ? "hazard-new-move" : undefined} key={move}>{move}{row.newMoves.includes(move) && <b>New</b>}</span>) : <small>No level-up moves cached for this range.</small>}</div>
              {hazards.length ? <div className="overlay-hazard-alerts">{hazards.map(hazard => <article className={"is-" + hazard.tone} key={hazard.label}><strong>{hazard.label}</strong><span>{hazard.matched.join(", ")}</span></article>)}</div> : row.moves.length ? <div className="overlay-hazard-safe">No recognized hunting hazards.</div> : null}
            </section>;
          })}</div>
        </>
      ) : <div className="overlay-hazard-empty">Choose a Pokemon to check its moves.</div>}
      </section>
      <footer className="hazard-dex-footer"><span aria-hidden="true"/>LOCAL DEX · MOVE INTELLIGENCE</footer>
      </div>
    </aside>
  );
}
