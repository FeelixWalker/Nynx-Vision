import {useMemo,useState} from "react";
import {useEventPokemonMetadata, normalizePokemonLookupKey} from "../hooks/useEventPokemonMetadata";
import {useNow} from "../hooks/useNow";
import {useWorldEventFeed} from "../hooks/useWorldEventFeed";
import {getCurrentRoamerSlot} from "../utils/roamers";
import {isSwarmEventActive} from "../utils/worldEvents";
import {visionCatchPlans,type RecommendedBall} from "../utils/catchRecommendation";
import {getPokeMmoClock} from "../utils/pokemmoClock";
import type {OverlayHudView} from "./types";

type Plan = ReturnType<typeof visionCatchPlans>[number];
function formatBall(ball:RecommendedBall){
  return ball.name.replace(" Ball","")+" "+(ball.estimated?"≈":"")+Number(ball.chance!.toFixed(2))+"%";
}
function Route({plan,index}:{plan:Plan;index:number}){
  const setup=plan.steps.join(" + ") || "Throw now";
  const detail=plan.condition.replace("1% HP","Low HP").replace("100% HP","Full HP")
    .replace(" / None","").replace(" / Asleep-Frozen"," + sleep").replace(" / Para-Burn-Poison"," + paralysis");
  return <details>
    <summary title="Estimated turns include setup and retries. Assumes successful setup and maintained status.">
      <span>{index+1}. {setup}</span><b>{formatBall(plan.balls[0])}</b>
      <small>Turn {plan.turn} · {detail}</small><small>~{Number(plan.expected.toFixed(2))} turns</small>
    </summary>
    {plan.conditional && <div>Check ability before Spore</div>}
    {plan.followUp && <div><span>If missed</span><b>{plan.followUp}</b></div>}
    {plan.balls.map(ball=><div key={ball.key}><span>{ball.name}</span><span>{formatBall(ball).split(" ").pop()}</span></div>)}
  </details>;
}

export function OpticCatch({views,showSwarm}:{showSwarm:(name:string)=>boolean;views:OverlayHudView[]}) {
  const {feed}=useWorldEventFeed("overlay");
  const now=useNow();
  const {bird,beast}=getCurrentRoamerSlot(new Date(now));
  const [nightOverride,setNightOverride]=useState<boolean|null>(null);
  const [cave,setCave]=useState(false);
  const [turn,setTurn]=useState(1);
  const night=nightOverride ?? (getPokeMmoClock(now).period==="night");
  const rows=[
    ...(views.includes("alpha") && feed?.alpha ? [{name:feed.alpha.name,kind:"Alpha"}] : []),
    ...(views.includes("swarms") ? [...new Set(feed?.swarms.filter(s=>isSwarmEventActive(s,now) && showSwarm(s.pokemon)).map(s=>s.pokemon))].map(name=>({name,kind:"Swarm"})) : []),
    ...(views.includes("roamers") ? [bird,beast].map(name=>({name,kind:"Roamer"})) : [])
  ];
  const {recordsByName,status}=useEventPokemonMetadata(rows.map(r=>r.name),true);
  const [selection,setSelection]=useState("");
  // Countdown ticks do not change the plan. Cache the rankings by species and context.
  const rankings=useMemo(()=>{
    const result=new Map<string,Plan[]>();
    for (const record of new Set(recordsByName.values())) {
      for(const alpha of [true,false]){
        result.set((alpha?"alpha:":"normal:")+record.name,visionCatchPlans(record,alpha,turn,night,cave));
      }
    }
    return result;
  },[recordsByName,turn,night,cave]);
  const targets=rows.map(r=>{
    const record=recordsByName.get(normalizePokemonLookupKey(r.name));
    const plans=rankings.get((r.kind==="Alpha"?"alpha:":"normal:")+record?.name) ?? [];
    return {...r,plans,id:r.kind+"-"+r.name};
  });
  const current=targets.find(t=>t.id===selection);
  return <section className="optic-catch" aria-label="Catch rates">
    {current ? <>
      <header><button onClick={()=>setSelection("")}>‹ List</button><strong>{current.name}</strong><span>{current.kind}</span></header>
      <div className="odds-scroll" key={selection}>
      <div className="catch-plan">
        <div className="catch-turn">
          <label title="Start at full HP with no status">Start T{turn}<input aria-label="Starting turn" type="range" min={1} max={11} value={turn} onChange={e=>setTurn(Number(e.target.value))}/></label>
          <label><input type="checkbox" checked={cave} onChange={e=>setCave(e.target.checked)}/>Cave</label>
          <label title={nightOverride===null?"Following game clock":"Manual override"}><input type="checkbox" checked={night} onChange={e=>setNightOverride(e.target.checked)}/>Night</label>
        </div>
        {current.plans.map((plan,i)=><Route key={plan.condition} plan={plan} index={i}/>)}
        {!current.plans.length && <p>{status==="loading"?"Loading rates…":"No saved rates for this Pokémon."}</p>}
      </div>
      </div>
    </> : <>
      <header><strong>Catch rates</strong><span>Fastest · T{turn}{night?" · Night":""}{cave?" · Cave":""}</span></header>
      <div className="odds-scroll" key="list">
        {targets.map(t=><button key={t.id} title={t.plans[0]?.condition} onClick={()=>setSelection(t.id)}>
          <span>{t.kind}</span><strong>{t.name}{t.plans[0] && <small className="catch-method">{t.plans[0].steps.join(" + ") || "Throw now"}</small>}</strong><b>{status==="loading"?"…":t.plans.length?formatBall(t.plans[0].balls[0]):"No odds"}</b><span>›</span>
        </button>)}
        {!targets.length && <p>No reports in the selected trackers.</p>}
      </div>
    </>}
  </section>;
}
