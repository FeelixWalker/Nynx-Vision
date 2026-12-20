import { useEffect, useRef, useState } from "react";
import type { PokemonRecord } from "../types";
import { loadPokemonSeedRecords } from "../utils/pokemonDataLoader";
import { ScanLine } from "lucide-react";

export type Match = {name:string; level:number|null; count:number; tracker?:boolean};
type Word={text:string;x:number;y:number;w:number;h:number};

// Windows often groups the names and totals as separate columns. Rebuild
// horizontal rows from word centers before looking for the adjacent count.
export function parseTracker(input:Word[],records:PokemonRecord[]){
  const rows:Word[][]=[];
  const center=(w:Word)=>w.y+w.h/2;
  for(const word of [...input].sort((a,b)=>center(a)-center(b))){
    const row=rows[rows.length-1];
    if(row && Math.abs(center(row[0])-center(word))<.55*Math.max(row[0].h,word.h))row.push(word);
    else rows.push([word]);
  }
  const found=new Map<string,Match>();
  const skipped:string[]=[];
  const header=input.some(w=>/^encounters?:?$/i.test(w.text)) && input.some(w=>/^(species|pin|tracker)$/i.test(w.text));
  for(const row of rows){
    row.sort((a,b)=>a.x-b.x);
    const line=row.map(w=>w.text).join(" ");
    if(/\b(?:lv[l]?|level)\s*[.:]?\s*\d|\b(?:shiny rate|encounters|total)\b/i.test(line))continue;
    const number=row.findIndex(w=>/^\d[\d,.]*$/.test(w.text));
    if(number<0&&!header)continue;
    const names=parseEncounter([row.slice(0,number<0?row.length:number).map(w=>w.text).join(" ")],records);
    if(names.length!==1)continue;
    const {name}=names[0];
    const digits=number<0?"":row.slice(number).map(w=>w.text).join(" ").match(/^\d+(?:[., ]\d{3})*(?=\s|$)/)?.[0];
    if(!digits || found.has(name)){skipped.push(name);found.delete(name);continue}
    const count=Number(digits.replace(/\D/g,""));
    if(Number.isSafeInteger(count)&&count>0&&!skipped.includes(name))found.set(name,{name,count,level:null,tracker:true});
  }
  return {matches:[...found.values()],skipped,header};
}
const words=(s:string)=>s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/['’]/g,"").replace(/[^a-z0-9♀♂]+/g," ").trim();

// Normalize nameplates before matching. Only unambiguous full names can be logged.
export function parseEncounter(lines:string[], records:PokemonRecord[]):Match[]{
  const key=(s:string)=>words(s).replace(/\s/g,"");
  const names=new Map(records.map(r=>[key(r.name),r.name]));
  const found:Match[]=[];
  let lastLine=-2;
  lines.forEach((raw,line)=>{
    const tokens=words(raw.replace(/([♀♂])/g," $1 ")
      .replace(/(?:level|[li1|]\s*[vν]\s*l?)\s*[.:#-]?\s*([0-9oils]{1,3})(?![a-z0-9])/gi,
        (_,digits:string)=>" lvl "+digits.toLowerCase().replace(/o/g,"0").replace(/[il]/g,"1").replace(/s/g,"5")+" ")
      .replace(/×/g," x ")).split(" ");
    let current:Match|undefined;
    let pending:number|null=null;
    for(let i=0;i<tokens.length;i++){
      if(tokens[i]==="lvl"){
        const lv=Number(tokens[++i]);
        if(lv>=1&&lv<=100){
          if(current)current.level=lv;
          else pending=lv;
        }
        continue;
      }
      if(current && /^x[1-5]$/.test(tokens[i])){current.count=Number(tokens[i][1]);continue}
      if(current && tokens[i]==="x" && /^[1-5]$/.test(tokens[i+1])){current.count=Number(tokens[++i]);continue}
      for(let n=Math.min(4,tokens.length-i);n>0;n--){
        const id=tokens.slice(i,i+n).join("");
        const name=names.get(id) || (id.length>=5 && /^[a-z015]+$/.test(id)
          ? names.get(id.replace(/0/g,"o").replace(/1/g,"i").replace(/5/g,"s")):undefined);
        if(!name)continue;
        current={name,level:pending,count:1};
        found.push(current);
        lastLine=line;pending=null;i+=n-1;break;
      }
    }
    const previous=found[found.length-1];
    if(!current&&pending&&lastLine===line-1&&previous&&!previous.level)previous.level=pending;
  });
  return found;
}

// Windows OCR misses small antialiased text. Keep the original as a fallback.
async function prepareNameplate(src:string,encounters:boolean){
  if(!src.startsWith("data:image/"))return src;
  const image=new Image();
  image.src=src;
  await image.decode();
  const table=encounters && image.height>=70;
  const scale=Math.min(table?3:Math.min(5,Math.ceil(108/image.height)),Math.floor(3000/Math.max(image.width,image.height)));
  if(scale<2)return src;
  const canvas=document.createElement("canvas");
  const w=canvas.width=image.width*scale+32,h=canvas.height=image.height*scale+32;
  const ctx=canvas.getContext("2d");
  if(!ctx)return src;
  ctx.drawImage(image,16,16,w-32,h-32);
  const pixels=ctx.getImageData(0,0,w,h),p=pixels.data;
  let sum=0;
  for(let i=0;i<p.length;i+=4){
    p[i]=.299*p[i]+.587*p[i+1]+.114*p[i+2];
    sum+=p[i];
  }
  const dark=sum/((w-32)*(h-32))<128;
  for(let i=0;i<p.length;i+=4){
    const value=dark?255-p[i]:p[i];
    p[i]=p[i+1]=p[i+2]=p[i+3]?(table&&dark?(160-p[i])*4+128:(value-128)*1.6+128):255;
    p[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  return canvas.toDataURL();
}
export function VisionScan({onRead,encounters=false}:{onRead:(matches:Match[])=>void;encounters?:boolean}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [screens,setScreens]=useState<{id:string;label:string}[]>([]);
  const [monitor,setMonitor]=useState("");
  const active=useRef(false);
  const api=window.pokemmoDesktop;
  useEffect(()=>{
    active.current=true;
    void api?.getOcrDisplays?.().then(setScreens).catch(()=>{});
    return ()=>{active.current=false};
  },[api]);
  async function scan(repeat:boolean){
    if(busy)return;
    setBusy(true);setError("");
    try {
      const capture=repeat?await api?.captureLastOcrRegion?.():await api?.captureOcrRegion?.(monitor?{displayId:monitor}:undefined);
      if(!api||!capture?.imageDataUrl)throw Error("Select a battle name and level in the desktop app.");
      const original=capture.imageDataUrl;
      const [prepared,records]=await Promise.all([prepareNameplate(original,encounters).catch(()=>original),loadPokemonSeedRecords()]);
      let matches:Match[]=[];
      let read="";
      for(const image of new Set([prepared,original])){
        if(!active.current)return;
        const result=await api.scanShinyImage(image);
        const lines=result.lines?.length?result.lines:result.text.split(/\r?\n/);
        if(encounters && result.words?.length){
          const tracker=parseTracker(result.words,records);
          if(tracker.matches.length){
            matches=tracker.matches;
            if(tracker.skipped.length)setError("Check missing counts for "+tracker.skipped.join(", ")+".");
            break;
          }
          if(tracker.header){read="Tracker without readable counts";continue}
        }
        matches=parseEncounter(lines,records);
        if(matches.length)break;
        read=lines.join(" ").trim().slice(0,48)||read;
      }
      if(!matches.length)throw Error((read?'Read "'+read+'". ':"No text detected. ")+"Select the full name and level, or enter them manually.");
      if(active.current)onRead(matches);
    } catch(e){if(active.current)setError(e instanceof Error?e.message:"Scan failed. Try a smaller area.")}
    finally{if(active.current)setBusy(false)}
  }
  return <div className="vision-scan">
    {screens.length>1&&<select aria-label="Scan display" value={monitor} onChange={e=>setMonitor(e.target.value)}><option value="">Display</option>{screens.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select>}
    <button type="button" disabled={busy} onClick={()=>void scan(false)} title={encounters?"Select tracker names with their encounter totals, or a battle name and level":"Select the wild Pokémon name and level for Windows OCR"}><ScanLine size={13}/>{busy?"Reading…":"Scan area"}</button>
    <button type="button" disabled={busy} onClick={()=>void scan(true)} title="Scan the last selected screen region">Rescan</button>
    {error&&<small role="alert">{error}</small>}
  </div>
}
