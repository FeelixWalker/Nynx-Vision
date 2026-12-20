import {useState,type CSSProperties} from "react";
import {ChartBar, ChartPie, Donut} from "lucide-react";
import {PokemonImage} from "../components/PokemonImage";
import {getVisionSpriteSources} from "./visionSprites";

const modes=[["Bars",ChartBar],["Pie",ChartPie],["Donut",Donut]] as const;
type Mode=typeof modes[number][0];
const preference="nynx-vision-encounter-chart";
const colors=["var(--optic)","#51c5f6","#efb850","#67dfb8","#bd9af9","#ff905d","#91adff","#e085ba","#8797ad"];
const percent=(n:number,total:number)=>n*100/total<.05?"<0.1%":(n*100/total).toFixed(1)+"%";
function point(angle:number,radius:number){
  return [100+radius*Math.sin(angle),100-radius*Math.cos(angle)].join(" ");
}
function wedge(start:number,end:number,hole:number){
  const large=end-start>Math.PI?1:0;
  const arc="M"+point(start,96)+" A96 96 0 "+large+" 1 "+point(end,96);
  return arc+(hole?" L"+point(end,hole)+" A"+hole+" "+hole+" 0 "+large+" 0 "+point(start,hole):" L100 100")+" Z";
}

type Props={
  bars:[string,number][]; total:number; species:string; select:(name:string)=>void;
};
export function EncounterBreakdown({bars,total,species,select}:Props){
  const [mode,setMode]=useState<Mode>(()=>modes.find(([name])=>name===localStorage.getItem(preference))?.[0]??"Bars");
  const [hover,setHover]=useState("");
  const focus=hover||species;
  const toggle=(name:string)=>select(name===species?"":name);
  const circular=mode!=="Bars";
  const hole=mode==="Donut"?60:0;
  // Preserve exact proportions when many species are present. Every species
  // remains individually selectable in the full ranked list.
  const slices=bars.length>9?bars.slice(0,8):bars.slice();
  const grouped=bars.length>slices.length;
  if(grouped)slices.push(["Other",bars.slice(8).reduce((sum,[,n])=>sum+n,0)]);
  const focusIndex=bars.findIndex(([name])=>name===focus);
  const active=grouped&&(focus==="Other"||focusIndex>=8)?8:focusIndex;
  const entry=focusIndex>=0?bars[focusIndex]:slices[active];
  let sum=0;
  return <div className="encounter-breakdown">
    <div className="encounter-heading">
      <h2>Species breakdown</h2>
      <div role="group" aria-label="Chart type">
        {modes.map(([name,Icon])=><button key={name} aria-pressed={mode===name} onClick={()=>{
          setMode(name);setHover("");
          try{localStorage.setItem(preference,name)}catch{/* session only */}
        }}><Icon size={15}/>{name}</button>)}
      </div>
    </div>
    <div className="encounter-plot" data-mode={mode}>
      {circular&&<figure>
        <svg viewBox="0 0 200 200" aria-label={mode+" chart of encounter shares"} role="img">
          {slices.map(([name,n],index)=>{
            const start=sum/total*Math.PI*2;
            sum+=n;
            const label=name+" · "+n+" · "+percent(n,total);
            const style={fill:colors[index],opacity:active<0||active===index?1:.44,cursor:name==="Other"?"default":"pointer"};
            return <g key={name} style={style} onMouseEnter={()=>setHover(name)} onMouseLeave={()=>setHover("")}
              onClick={()=>{if(name!=="Other")toggle(name)}}>
              <title>{label}</title>
              {n===total?<circle cx="100" cy="100" r={(96+hole)/2} fill="none" stroke={colors[index]} strokeWidth={96-hole}/>
                :<path d={wedge(start,sum/total*Math.PI*2,hole)} stroke="#101620" strokeWidth=".8"/>}
            </g>
          })}
          {hole>0&&<g textAnchor="middle" pointerEvents="none" fill="white">
            <text x="100" y="100" fontSize="19" fontWeight="700">{entry?percent(entry[1],total):total.toLocaleString()}</text>
            <text x="100" y="116" fontSize="9" fill="#c0cede">{entry?.[0]??"Encounters"}</text>
          </g>}
        </svg>
        <figcaption>{entry?entry[0]+" · "+entry[1].toLocaleString()+" · "+percent(entry[1],total):grouped?"Other · "+(bars.length-8)+" species":"All species"}</figcaption>
      </figure>}
      <div className="encounter-ranking" aria-label="Encounters by species">
        {bars.map(([name,n],index)=><button key={name} aria-pressed={species===name}
          style={{"--series":colors[Math.min(index,8)]} as CSSProperties}
          onMouseEnter={()=>setHover(name)} onMouseLeave={()=>setHover("")}
          onFocus={()=>setHover(name)} onBlur={()=>setHover("")} onClick={()=>toggle(name)}>
          <i aria-hidden="true"/>
          <span className="encounter-sprite" aria-hidden="true"><PokemonImage sources={getVisionSpriteSources(name,"normal","gen5")} alt={name} label={name}/></span>
          <b>{name}</b>
          {!circular&&<span className="encounter-track"><i style={{width:100*n/bars[0][1]+"%"}}/></span>}
          <strong>{n.toLocaleString()}</strong><span>{percent(n,total)}</span>
        </button>)}
      </div>
    </div>
  </div>
}
