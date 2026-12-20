import { useEffect, useState, type CSSProperties } from "react";
import { ExternalLink, Minus, Plus, Keyboard, X } from "lucide-react";
import { EncounterBreakdown } from "./EncounterBreakdown";
import { VisionScan,type Match } from "./VisionScan";
import { getDisplayCount } from "./state";
import { formatGamepadButton } from "./gamepad";
import type { SupplyTracker } from "./types";

const logKey="nynx-vision-encounters-v1";
type Batch={time:number; rows:Match[]};

function trackerChanges(rows:Match[],history:Batch[]){
  const known=new Map<string,number>();
  for(const batch of history)for(const r of batch.rows)known.set(r.name,(known.get(r.name)??0)+r.count);
  return rows.map(r=>({...r,count:r.count-(known.get(r.name)??0)}));
}
function readLog():Batch[]{
  try{
    const data=JSON.parse(localStorage.getItem(logKey)??"[]");
    return Array.isArray(data)?data.filter(b=>Number.isFinite(b?.time)&&Array.isArray(b.rows)&&b.rows.every((r:Match)=>typeof r?.name==="string"&&Number.isInteger(r.count)&&r.count>0)):[];
  }catch{return []}
}
export function EncounterGraph({expanded=false}:{expanded?:boolean}){
  const [log,setLog]=useState(readLog);
  const [pending,setPending]=useState<Match[]>([]);
  const [hours,setHours]=useState(0);
  const [now,setNow]=useState(Date.now);
  const [species,select]=useState("");
  const [message,report]=useState("");
  const [accent,setAccent]=useState(()=>localStorage.getItem(logKey+"-accent")||"#ff4867");
  useEffect(()=>{
    const refresh=()=>{setLog(readLog());setNow(Date.now());setAccent(localStorage.getItem(logKey+"-accent")||"#ff4867")};
    window.addEventListener("storage",refresh);
    const timer=window.setInterval(()=>setNow(Date.now()),30000);
    return ()=>{window.removeEventListener("storage",refresh);clearInterval(timer)};
  },[]);
  const save=(next:Batch[])=>{
    try{localStorage.setItem(logKey,JSON.stringify(next));setLog(next);setNow(Date.now());setPending([]);report("");select("")}
    catch{report("Unable to save the encounter log. Check local storage.")}
  };
  const importing=pending.some(row=>row.tracker);
  const changes=importing?trackerChanges(pending,log):pending;
  const valid=pending.every(r=>Number.isSafeInteger(r.count)&&r.count>0);
  const added=changes.reduce((sum,r)=>sum+Math.max(0,r.count),0);
  const commit=()=>{
    const history=readLog();
    const rows=(importing?trackerChanges(pending,history):pending).filter(r=>r.count>0);
    if(!rows.length){setLog(history);report("Already up to date.");return}
    save([...history,{time:Date.now(),rows}]);
  };
  const hits=log.filter(b=>!hours||b.time>=now-hours*3600000).flatMap(b=>b.rows.map(r=>({...r,time:b.time})));
  const counts=new Map<string,number>();
  let total=0;
  for(const r of hits){total+=r.count;counts.set(r.name,(counts.get(r.name)??0)+r.count)}
  const bars=Array.from(counts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  const recent=hits.filter(r=>!species||r.name===species).reverse();
  const open=async()=>{
    const color=getComputedStyle(document.querySelector("[data-optic]")!).getPropertyValue("--optic").trim();
    try{
      localStorage.setItem(logKey+"-accent",color);
      if(!await window.pokemmoDesktop?.openEncounters?.())report("Open the desktop client for a separate graph.");
    }catch{report("Could not open encounters.")}
  };
  return <section className={expanded?"vision-chart chart-window":"vision-chart"} style={expanded?{"--optic":accent} as CSSProperties:undefined}>
    {expanded&&<header><small>NYNX VISION</small><h1>Encounters</h1></header>}
    <div className="chart-toolbar">
      {!expanded&&<VisionScan encounters onRead={rows=>{setPending(rows);report("")}}/>}
      <select aria-label="Encounter time range" value={hours} onChange={e=>{setHours(+e.target.value);select("")}}>
        <option value="0">All time</option><option value="1">Last hour</option><option value="24">24 hours</option><option value="168">7 days</option>
      </select>
      {!expanded&&<button title="Open encounter breakdown" aria-label="Open encounter breakdown" onClick={()=>void open()}><ExternalLink size={14}/></button>}
    </div>
    {message&&<small role="alert">{message}</small>}
    {pending.length>0&&<div className="scan-review">
      {importing&&<p>Tracker totals · Only increases over your saved counts will be added.</p>}
      {pending.map((row,i)=><div key={i}><strong>{row.name} {row.level?"· Lv. "+row.level:""}</strong>
        {importing?<><input type="number" min="1" step="1" aria-label={row.name+" total"} value={row.count||""}
          onChange={e=>setPending(pending.map((r,j)=>j===i?{...r,count:Number(e.target.value)}:r))}/>
          <span>{changes[i].count<0?"Lower · skipped":"+"+changes[i].count}</span>
          <button aria-label={"Skip "+row.name} onClick={()=>setPending(pending.filter((_,j)=>j!==i))}><X size={12}/></button></>:<>
        <button aria-label={"Remove one "+row.name} onClick={()=>setPending(pending.flatMap((r,j)=>i!==j?[r]:r.count>1?[{...r,count:r.count-1}]:[]))}>−</button>
        {row.count}<button aria-label={"Add one "+row.name} onClick={()=>setPending(pending.map((r,j)=>j===i?{...r,count:r.count+1}:r))}>+</button></>}</div>)}
      <button disabled={!valid||!added} onClick={commit}>{importing?(added?"Import +"+added.toLocaleString():"Already up to date"):"Log encounter"}</button> <button onClick={()=>setPending([])}>Cancel</button>
    </div>}
    {!total&&!pending.length?<p>{expanded?(hours?"No encounters in this time range.":"Scan an encounter in the overlay to start the graph."):"Scan tracker names and totals together, or a battle name and level."}</p>:null}
    {expanded&&hits.some(hit=>hit.tracker)&&<small className="encounter-note">Tracker imports use the scan time.</small>}
    {total>0&&<>
      <div className="chart-totals"><strong>{total.toLocaleString()} {total===1?"encounter":"encounters"}</strong><span>{bars.length} species</span>
      {!expanded&&!hours&&<button onClick={()=>save(readLog().slice(0,-1))}>Undo last</button>}</div>
      <div className="chart-body">{expanded?<EncounterBreakdown bars={bars} total={total} species={species} select={select}/>:<div className="chart-bars">
        {bars.map(([name,n])=><button key={name} aria-pressed={species===name} onClick={()=>select(species===name?"":name)}>
          <span>{name}</span><i><b style={{width:100*n/bars[0][1]+"%"}}/></i><strong>{n}</strong><span>{(100*n/total).toFixed(1)}%</span>
        </button>)}
      </div>}
      {(expanded||species)&&<div className="chart-log"><h3>{species||"Recent encounters"}{expanded&&species&&<button onClick={()=>select("")}>Show all</button>}</h3>
        {recent.slice(0,expanded?300:12).map((r,i)=><div key={i}><time>{new Date(r.time).toLocaleString(undefined,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})}</time><b>{r.name}</b><span>{r.tracker?"Import":r.level?"Lv. "+r.level:""}</span><strong>×{r.count}</strong></div>)}
      </div>}</div>
    </>}
  </section>
}

export function VisionItems({items,adjust,add,locked,remove,bindings}:{remove:(id:string)=>void;bindings:(item:SupplyTracker)=>React.ReactNode;items:SupplyTracker[];adjust:(id:string,delta:number)=>void;add:(name:string)=>void;locked:boolean}){
  const [name,setName]=useState("");
  const [editing,setEditing]=useState("");
  const [confirm,setConfirm]=useState("");
  useEffect(()=>{if(locked){setEditing("");setConfirm("")}},[locked]);
  return <>
    {!locked&&<form className="vision-item-entry" onSubmit={e=>{e.preventDefault();if(name.trim()){add(name.trim());setName("")}}}>
      <input aria-label="Item name" placeholder="Item name" maxLength={55} value={name} onChange={e=>setName(e.target.value)}/>
      <button type="submit" disabled={!name.trim()}><Plus size={13}/>Add item</button>
    </form>}
    {items.map(item=><div key={item.id}><div className="vision-stock">
      <b>{item.name}<small>{item.mode==="remaining"?"Remaining":"Used"} {item.gamepadButton?" · "+formatGamepadButton(item.gamepadButton):" "+item.hotkey}</small></b>
      <button disabled={locked} title="Change hotkeys" aria-label={"Hotkeys for "+item.name} aria-expanded={editing===item.id}
        onClick={()=>{setEditing(editing===item.id?"":item.id);setConfirm("")}}><Keyboard size={15}/></button>
      <button disabled={locked||item.count===0} aria-label={"Undo use of "+item.name} onClick={()=>adjust(item.id,-1)}><Minus size={13}/></button>
      <strong>{getDisplayCount(item)}</strong>
      <button disabled={locked} aria-label={"Use "+item.name} onClick={()=>adjust(item.id,1)}><Plus size={13}/></button>
      <button disabled={locked} title="Remove item" aria-label={"Remove "+item.name} onClick={()=>{setConfirm(item.id);setEditing("")}}><X size={12}/></button>
    </div>
    {!locked&&editing===item.id&&<div className="vision-bindings">{bindings(item)}</div>}
    {!locked&&confirm===item.id&&<div className="vision-bindings">
      <button onClick={()=>{remove(item.id);setConfirm("")}}>Delete item</button>
      <button onClick={()=>setConfirm("")}>Cancel</button>
    </div>}
    </div>)}
    {!items.length&&<small>No active items</small>}
  </>;
}
