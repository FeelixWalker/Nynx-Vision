const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const code=ts.transpileModule(fs.readFileSync("src/utils/catchRecommendation.ts","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText;
const api={};
new Function("exports",code)(api);
const {catchRecommendations,firstThrowTurn,timerBallMultiplier}=api;
const manifest=require("../public/data/pokemon.optimized-manifest.json");
const seed=require("../public/data/pokemon.index.json").map(row=>({...row,...require("../public/data/"+manifest.idToChunk[row.id])[row.id]}));
const ctx={level:null,cave:false,night:false,water:false,repeat:"unknown"};
let tables=0,conditions=0;
assert.equal(timerBallMultiplier(1),1);
assert.equal(timerBallMultiplier(3),1.6);
assert.equal(timerBallMultiplier(11),4);
assert.equal(timerBallMultiplier(50),4);
for(const pokemon of seed){
  for(const table of pokemon.catchRates??[]){
    tables++;
    const alpha=table.variant==="alpha";
    const fresh=catchRecommendations(pokemon,alpha,"100% HP / None",{...ctx,turn:1});
    for(const row of table.rows){
      conditions++;
      const minimum=1+Number(row.condition.startsWith("1%"))+Number(!row.condition.endsWith("None"));
      assert.equal(firstThrowTurn(row.condition),minimum);
      const run=turn=>catchRecommendations(pokemon,alpha,row.condition,{...ctx,turn});
      assert.deepEqual(catchRecommendations(pokemon,alpha,row.condition,{...ctx,turn:3},true),fresh);
      for(let t=1;t<minimum;t++)assert.deepEqual(run(t),[]);
      for(const turn of [minimum,3,11]){
        const result=run(turn);
        if(!result.length)continue;
        const quick=result.find(b=>b.key==="quickBall");
        assert.equal(quick.multiplier,turn===1?5:1);
        if(turn>1)assert.equal(quick.chance,result.find(b=>b.key==="pokeBall").chance);
        const timer=result.find(b=>b.key==="timerBall");
        assert.equal(timer.multiplier,timerBallMultiplier(turn));
        if(turn===11 && row.timerBall)assert.equal(timer.chance,parseFloat(row.timerBall));
      }
    }
  }
}
assert.ok(conditions>0);
console.log({tables,conditions});

const plans=api.visionCatchPlans;
const species=name=>seed.find(p=>p.name===name);
const arc=species("Arcanine");
assert.equal(plans(arc,true,1,false,false)[0].steps.join("+"),"False Swipe+Spore");
assert.equal(plans(arc,true,1,true,false)[0].balls[0].key,"duskBall");
assert.equal(plans(arc,true,1,false,true)[0].balls[0].key,"duskBall");
assert.equal(plans(arc,true,11,false,false)[0].balls[0].key,"timerBall");
assert.equal(plans(species("Vulpix"),false,1,false,false)[0].expected,1);
assert.ok(plans(species("Pawniard"),false,1,false,false)[0].expected<2);
assert.ok(!plans({...arc,abilities:[{name:"Insomnia"}]},true,1,false,false).some(p=>p.steps.includes("Spore")));
assert.deepEqual(plans({...arc,catchRateValue:0},true,1,true,true),[]);
let tested=0;
for(const pokemon of seed)for(const table of pokemon.catchRates??[]){
  for(const [turn,night,cave] of [[1,false,false],[1,true,false],[2,false,true],[11,false,false]]){
    const routes=plans(pokemon,table.variant==="alpha",turn,night,cave);
    assert.ok(routes.length<=2);
    if(routes.length===2){
      assert.ok(routes[0].expected<=routes[1].expected);
      assert.notEqual(routes[0].condition,routes[1].condition);
    }
    for(const plan of routes){
      tested++;
      assert.equal(plan.turn,turn+plan.steps.length);
      assert.ok(Number.isFinite(plan.expected)&&plan.expected>=plan.steps.length+1);
      assert.ok(!plan.balls.some(b=>b.key==="diveBall"));
      if(plan.turn>1)assert.ok(!plan.balls.some(b=>b.key==="quickBall"));
      if(pokemon.types.includes("Ghost"))assert.ok(!plan.steps.includes("False Swipe"));
      if(pokemon.types.includes("Grass"))assert.ok(!plan.steps.includes("Spore"));
    }
  }
}
console.log({tested});
