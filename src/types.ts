export type PokemonType =
  | "Normal"
  | "Fire"
  | "Water"
  | "Electric"
  | "Grass"
  | "Ice"
  | "Fighting"
  | "Poison"
  | "Ground"
  | "Flying"
  | "Psychic"
  | "Bug"
  | "Rock"
  | "Ghost"
  | "Dragon"
  | "Dark"
  | "Steel"
  | "Fairy";

export type EncounterSeason = "Spring" | "Summer" | "Autumn" | "Winter";

export interface EncounterTimeRates {
  morning?: string;
  day?: string;
  night?: string;
}

export interface Encounter {
  method: string;
  region: string;
  location: string;
  levels?: string;
  rate?: string;
  rates?: EncounterTimeRates;
  seasons?: EncounterSeason[];
  notes?: string;
  sourceWarning?: string;
  subAreas?: string[];
  flags?: string[];
  isSwarm?: boolean;
  isAlpha?: boolean;
}

export interface EvolutionStage {
  id: string;
  dex: number;
  name: string;
  evolutionMethod?: string;
  isAlphaAvailable?: boolean;
}

export interface AbilityInfo {
  name: string;
  slug: string;
  isHidden: boolean;
  effect?: string;
}

export interface EvYield {
  stat: "hp" | "attack" | "defense" | "specialAttack" | "specialDefense" | "speed";
  label: string;
  value: number;
}

export interface BaseStat {
  stat: "hp" | "attack" | "defense" | "specialAttack" | "specialDefense" | "speed";
  label: string;
  value: number;
}

export interface CatchRateRow {
  condition: string;
  pokeBall?: string;
  greatBall?: string;
  ultraBall?: string;
  timerBall?: string;
  quickBall?: string;
}

export interface CatchRateTable {
  variant: "normal" | "alpha";
  label: string;
  rows: CatchRateRow[];
  source?: string;
}

export interface MoveInfo {
  name: string;
  method: string;
  level?: number;
  type?: PokemonType;
  power?: string;
  pp?: string;
  accuracy?: string;
  effect?: string;
  category?: "Physical" | "Special" | "Status";
  target?: string;
  priority?: number;
}

export interface HeldItemInfo {
  name: string;
  description?: string;
}

export interface PokemonRecord {
  id: string;
  dex: number;
  formId?: number;
  name: string;
  localizedNames?: Record<string, string>;
  types: PokemonType[];
  eggGroups: string[];
  genderRatio?: string;
  evYield: EvYield[];
  baseStats: BaseStat[];
  catchRates?: CatchRateTable[];
  catchRateValue?: number;
  baseHappiness?: number;
  heightMeters?: number;
  weightKg?: number;
  obtainable?: boolean;
  competitiveTiers?: string[];
  heldItems?: HeldItemInfo[];
  moves: MoveInfo[];
  learnableMoves?: string[];
  abilities: AbilityInfo[];
  regions: string[];
  encounters: Encounter[];
  evolutionLine: EvolutionStage[];
  notes: string[];
  isSwarmAvailable: boolean;
  isAlphaAvailable: boolean;
  shinyAvailable: boolean;
  shinyTier?: number;
  sourceUrl: string;
  spriteNameOverride?: string;
  wikiLastFetchedAt?: string;
}

export interface FilterState {
  query: string;
  region: string;
  type: string;
  alpha: "all" | "available";
  hiddenAbility: "all" | "available";
  ability: string;
  location: string;
  eggGroup: string;
  season: "all" | EncounterSeason;
  time: "all" | "morning" | "day" | "night";
  horde: "all" | "hordes" | "3" | "5";
  ev: "all" | EvYield["stat"];
  tier: "all" | string;
  pvpTier: "all" | string;
  learnableMove: string;
}
