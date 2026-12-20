import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { LegalNotice } from "../components/LegalNotice";
import { VisionControlIcon } from "./VisionControlIcon";
import { findVisionSettings } from "./settingsSearch";
import type { OverlayManagerPanel } from "./types";

export const visionPages = {
  appearance: ["Display", "settings"],
  events: ["Events & Sprites", "events"],
  audio: ["Sounds", "sounds"],
  clock: ["Clock & Timers", "clock"],
  hotkeys: ["Controls", "controls"],
  trackers: ["Trackers", "trackers"],
  presets: ["Item presets", "presets"],
} as const;

const groups = [
  ["Overlay", ["appearance", "events", "audio", "clock", "hotkeys"]],
  ["Items", ["trackers"]],
] as const;

export function VisionSettingsNav({ panel, accent, navigate }: {
  panel: OverlayManagerPanel;
  accent: string;
  navigate: (page: OverlayManagerPanel, term: string) => void;
}) {
  const [query, setQuery] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const results = findVisionSettings(query, true);
  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (event.ctrlKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        field.current?.focus();
        field.current?.select();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);
  function go(page: OverlayManagerPanel, term = "") {
    setQuery("");
    navigate(page, term);
  }
  return <aside className="manager-sticky-nav">
    <div className="vision-find">
      <Search size={16} aria-hidden="true"/>
      <input ref={field} type="text" aria-label="Search NYNX VISION settings" placeholder="Find a setting"
        aria-keyshortcuts="Control+k" title="Find a setting (Ctrl+K)" value={query}
        onChange={e=>setQuery(e.target.value)}
        onKeyDown={e=>{
          if(e.key==="Escape" && query){e.stopPropagation();setQuery("");}
          if(e.key==="Enter" && results.length) go(results[0].panel,results[0].label);
        }}/>
      {query && <button type="button" aria-label="Clear search" onClick={()=>{setQuery("");field.current?.focus();}}><X size={15}/></button>}
    </div>
    {query.trim() ? <div className="vision-matches">
      <small role="status">{results.length ? "Results" : "No matches"}</small>
      {results.map(item=><button key={item.label} type="button" onClick={()=>go(item.panel,item.label)}>
        {item.label}<small>{visionPages[item.panel][0]}</small>
      </button>)}
    </div> : <nav className="panel-tabs" aria-label="NYNX VISION settings">
      {groups.map(([label,pages])=><div key={label}><small>{label}</small>
        {pages.map(page=>{
          const [name,kind]=visionPages[page];
          return <button type="button" key={page} className={panel===page?"is-active":""}
            aria-current={panel===page?"page":undefined} onClick={()=>go(page)}>
            <VisionControlIcon kind={kind} accent={accent}/>{name}
          </button>;
        })}
      </div>)}
    </nav>}
    <div className="vision-nav-foot"><LegalNotice/>
      <button type="button" onClick={()=>window.close()}>Back to HUD</button>
    </div>
  </aside>;
}
