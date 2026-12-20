import type { Encounter, PokemonRecord } from '../types';

export interface CatchContext {
  level: number | null;
  turn: number;
  cave: boolean;
  night: boolean;
  water: boolean;
  repeat: 'none' | 'max' | 'unknown';
  dittoBugWater?: boolean;
  soaked?: boolean;
}
export interface RecommendedBall {
  key: string; name: string; icon: string; multiplier: number | null;
  chance: number | null; reason: string; estimated: boolean;
}

export const CATCH_BALL_NAMES: Record<string, string> = {
  pokeBall:'Poke Ball', greatBall:'Great Ball', ultraBall:'Ultra Ball', quickBall:'Quick Ball',
  nestBall:'Nest Ball', diveBall:'Dive Ball', netBall:'Net Ball', duskBall:'Dusk Ball',
  repeatBall:'Repeat Ball', timerBall:'Timer Ball',
};
export type BallPrices = Partial<Record<string, number>>;
export function normalizeBallPrices(value: unknown): BallPrices {
  if (!value || typeof value !== 'object') return {};
  return Object.fromEntries(Object.entries(value).filter(([key, price]) => Object.prototype.hasOwnProperty.call(CATCH_BALL_NAMES, key) && typeof price === 'number' && Number.isFinite(price) && price > 0 && price <= 1000000000));
}
export function rankCatchMethods(balls: RecommendedBall[], prices?: BallPrices, limit = 3) {
  const valid = balls.filter(ball => ball.multiplier !== null && (!prices || ball.chance !== null && ball.chance > 0 && Number.isFinite(prices[ball.key]) && prices[ball.key]! > 0));
  return [...valid].sort((a,b) => {
    if (prices) return prices[a.key]! / a.chance! - prices[b.key]! / b.chance! || (b.chance ?? -1) - (a.chance ?? -1);
    return (b.chance ?? -1) - (a.chance ?? -1) || (b.multiplier ?? -1) - (a.multiplier ?? -1);
  }).slice(0,limit);
}
export function catchSetupWarnings(pokemon: PokemonRecord, waterTyping = false): string[] {
  const warnings: string[] = [];
  if (!waterTyping && pokemon.types.includes('Ghost')) warnings.push('Ghost typing blocks normal False Swipe.');
  if (!waterTyping && pokemon.types.includes('Grass')) warnings.push('Grass typing blocks Spore.');
  const abilities = pokemon.abilities.map(ability => ability.name).filter(name => /^(insomnia|vital spirit|overcoat|sap sipper)$/.test(name.toLowerCase()));
  if (abilities.length) warnings.push(`Possible ability blocks Spore: ${abilities.join(', ')}. Verify the target's actual ability.`);
  return warnings;
}

export function encounterCatchLevel(encounter?: Encounter): number | null {
  const match = encounter?.levels?.match(/^(\d+)(?:-(\d+))?$/);
  if (!match) return null;
  const min = Number(match[1]), max = Number(match[2] ?? match[1]);
  return min >= 1 && min <= max && max <= 100 ? max : null;
}

export function catchEnvironment(encounter?: Encounter) {
  const method = encounter?.method ?? '';
  return {
    cave: /cave/i.test(method) || /cavern|cave/i.test(encounter?.location ?? ''),
    water: /water|rod|fishing/i.test(method) || /underwater/i.test(encounter?.location ?? ''),
  };
}

export function nestBallMultiplier(level: number | null) {
  return level !== null && Number.isInteger(level) && level >= 1 && level <= 100
    ? Math.max(1, Math.min(4, 7 - .2 * (level - 1))) : null;
}

export function timerBallMultiplier(turn: number) {
  return Number.isInteger(turn) && turn >= 1 ? Math.min(4, 1 + .3 * (turn - 1)) : null;
}

function percentage(text?: string): number | null {
  if (!text || !/^\d+(?:\.\d+)?%$/.test(text.trim())) return null;
  const value = Number.parseFloat(text);
  return value >= 0 && value <= 100 ? value : null;
}

// One action for lowering HP and one for applying status. These are earliest
// planned throws, not a promise that setup will succeed in that many turns.
export function firstThrowTurn(condition: string) {
  const [hp, status] = condition.split(" / ");
  return 1 + Number(hp !== "100% HP") + Number(Boolean(status && status !== "None"));
}

export function catchRecommendations(pokemon: PokemonRecord, alpha: boolean, condition: string, context: CatchContext, opening = false): RecommendedBall[] {
  const turn = opening ? 1 : context.turn;
  if (!Number.isInteger(turn) || turn < 1 || turn > 999 || (!opening && turn < firstThrowTurn(condition))) return [];
  const table = pokemon.catchRates?.find(table => table.variant === (alpha ? 'alpha' : 'normal'));
  const row = table?.rows.find(row => row.condition === (opening ? '100% HP / None' : condition));
  // An explicit all-zero table is not permission to extrapolate a catchable Alpha.
  if (row && ['pokeBall','greatBall','ultraBall','timerBall','quickBall'].every(key => (percentage(row[key as keyof typeof row]) ?? 0) === 0)) return [];
  if (pokemon.catchRateValue === 0) return [];
  const netEligible = pokemon.types.some(type => type === 'Water' || type === 'Bug');
  const nest = nestBallMultiplier(context.level);
  const timer = timerBallMultiplier(turn)!;
  const specs = [
    { key:'quickBall', name:'Quick Ball', icon:'quick-ball', multiplier:turn === 1 ? 5 : 1, reason:turn === 1 ? 'Opening-turn bonus' : 'Opening-turn bonus inactive' },
    { key:'nestBall', name:'Nest Ball', icon:'nest-ball', multiplier:nest, reason:nest === null ? 'Target level required' : `Level ${context.level}: ${Number(nest.toFixed(2))}x bonus` },
    { key:'diveBall', name:'Dive Ball', icon:'dive-ball', multiplier:context.water ? 3.5 : 1, reason:context.water ? 'Surfing, fishing or underwater encounter' : 'Water-encounter bonus inactive' },
    { key:'netBall', name:'Net Ball', icon:'net-ball', multiplier:netEligible ? 3.5 : 1, reason:netEligible ? 'Original Water/Bug typing' : 'Original typing is not Water/Bug; Soak does not qualify' },
    { key:'repeatBall', name:'Repeat Ball', icon:'repeat-ball', multiplier:context.repeat === 'max' ? 2.5 : context.repeat === 'none' ? 1 : null, reason:context.repeat === 'max' ? 'Maximum same-species streak (selected)' : context.repeat === 'none' ? 'No repeat streak bonus' : 'Partial streak multiplier unknown' },
    { key:'duskBall', name:'Dusk Ball', icon:'dusk-ball', multiplier:context.cave || context.night ? 2.5 : 1, reason:context.cave ? 'Cave encounter' : context.night ? 'Night encounter' : 'Cave/night bonus inactive' },
    { key:'ultraBall', name:'Ultra Ball', icon:'ultra-ball', multiplier:2, reason:'Unconditional bonus' },
    { key:'greatBall', name:'Great Ball', icon:'great-ball', multiplier:1.5, reason:'Unconditional bonus' },
    { key:'pokeBall', name:'Poke Ball', icon:'poke-ball', multiplier:1, reason:'Baseline' },
    { key:'timerBall', name:'Timer Ball', icon:'timer-ball', multiplier:timer, reason:`Turn ${turn}${timer === 4 ? ': maximum bonus' : ': current bonus, not maximum'}` },
  ];
  const base = percentage(row?.pokeBall);
  return specs.map((ball, priority) => {
    const cachedKey = ball.key as 'pokeBall' | 'greatBall' | 'ultraBall' | 'timerBall' | 'quickBall';
    const direct = row && (['pokeBall','greatBall','ultraBall'].includes(ball.key) || ball.key === 'timerBall' && timer === 4 || ball.key === 'quickBall' && turn === 1) ? percentage(row[cachedKey]) : null;
    const chance = ball.multiplier === null ? null : direct ?? (base !== null && base > 0 ? Math.min(100, base * ball.multiplier) : null);
    return { ...ball, chance, estimated:direct === null, priority };
  }).sort((a,b) => (b.chance ?? -1) - (a.chance ?? -1) || (b.multiplier ?? -1) - (a.multiplier ?? -1) || a.priority - b.priority);
}

// Compare distinct ways to reach the first throw. After a miss, choose the
// fastest continuation from the HP and status already achieved.
export function visionCatchPlans(pokemon: PokemonRecord, alpha: boolean, start: number, night: boolean, cave: boolean) {
  if (!Number.isInteger(start) || start < 1 || start > 999) return [];
  const rows = pokemon.catchRates?.find(t => t.variant === (alpha ? "alpha" : "normal"))?.rows;
  if (!rows?.length) return [];
  const abilities = (pokemon.abilities ?? []).map(a => a.name);
  const blocksSpore = (name:string) => /^(insomnia|vital spirit|overcoat|sap sipper)$/i.test(name);
  const canSleep = !pokemon.types.includes("Grass") && !(abilities.length && abilities.every(blocksSpore));
  const canSwipe = !pokemon.types.includes("Ghost");
  const canParalyze = !pokemon.types.includes("Electric") && !(abilities.length && abilities.every(a=>/^limber$/i.test(a)));
  const states = rows.map(row => ({
    condition: row.condition,
    low: row.condition.startsWith("1% HP"),
    status: row.condition.endsWith("None") ? "" : row.condition.includes("Asleep") ? "Spore" : "Paralyze"
  })).filter(s => (!s.low || canSwipe) && (s.status==="Spore" ? canSleep : !s.status || canParalyze));
  const initial = states.find(s => !s.low && !s.status);
  if (!initial) return [];
  type State = (typeof states)[number];
  type Plan = {
    condition:string; steps:string[]; balls:RecommendedBall[]; turn:number;
    expected:number; followUp:string; conditional:boolean;
  };
  const memo = new Map<string,Plan[]>();
  function choose(from:State, turn:number):Plan[] {
    const key = from.condition + turn;
    const saved = memo.get(key);
    if (saved) return saved;
    const plans:Plan[] = [];
    for (const target of states) {
      if ((from.low && !target.low) || (from.status && from.status !== target.status)) continue;
      const steps:string[] = [];
      if (target.low && !from.low) steps.push("False Swipe");
      if (target.status && !from.status) steps.push(target.status);
      const throwTurn = turn + steps.length;
      const balls = catchRecommendations(pokemon,alpha,target.condition,{
        level:null,turn:Math.min(11,throwTurn),night,cave,water:false,repeat:"unknown"
      }).filter(b => b.chance!==null && b.chance>0 && (b.key==="pokeBall" || (b.multiplier??0)>1));
      const best = balls[0];
      if (!best?.chance) continue;
      const p = best.chance / 100;
      // Once Timer is capped, repeating the same throw costs 1/p turns.
      // At that point the only other branches strictly improve HP or status.
      const retry = p<1 && (turn<11 || steps.length>0)
        ? choose(target,Math.min(11,throwTurn+1))[0] : undefined;
      const remaining = retry?.expected ?? 1/p;
      const expected = steps.length + 1 + (1-p)*remaining;
      const followUp = p===1 ? "" : retry
        ? [...retry.steps,retry.balls[0].name].join(" → ") : best.name;
      plans.push({condition:target.condition,steps,balls,turn:throwTurn,expected,followUp,
        conditional:target.status==="Spore" && abilities.some(blocksSpore)});
    }
    plans.sort((a,b)=>a.expected-b.expected || b.balls[0].chance!-a.balls[0].chance! || a.turn-b.turn);
    memo.set(key,plans);
    return plans;
  }
  return choose(initial,start).slice(0,2);
}

