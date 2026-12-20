import type { MoveInfo } from "../types";

export type MoveHazardTone = "danger" | "warning" | "status" | "field";

export interface MoveHazardRule {
  label: string;
  tone: MoveHazardTone;
  moves: readonly string[];
}

export interface MatchedMoveHazard extends MoveHazardRule {
  matched: string[];
}

// Hunting-focused risks through the move set currently available in PokeMMO.
// Names are normalized before comparison so Wiki spellings such as Selfdestruct,
// Self-Destruct, and Self Destruct resolve to the same move.
export const MOVE_HAZARD_RULES: readonly MoveHazardRule[] = [
  {
    label: "Can end the encounter",
    tone: "danger",
    moves: ["Selfdestruct", "Explosion", "Memento", "Final Gambit", "Healing Wish", "Lunar Dance", "Destiny Bond"],
  },
  {
    label: "Can force a switch or escape",
    tone: "danger",
    moves: ["Roar", "Whirlwind", "Teleport", "Dragon Tail", "Circle Throw"],
  },
  {
    label: "Recoil or crash damage",
    tone: "warning",
    moves: [
      "Take Down",
      "Double-Edge",
      "Submission",
      "Volt Tackle",
      "Flare Blitz",
      "Brave Bird",
      "Wood Hammer",
      "Head Smash",
      "Wild Charge",
      "Head Charge",
      "Jump Kick",
      "High Jump Kick",
      "Struggle",
    ],
  },
  {
    label: "Traps or adds passive damage",
    tone: "warning",
    moves: [
      "Mean Look",
      "Block",
      "Spider Web",
      "Leech Seed",
      "Curse",
      "Perish Song",
      "Sand Tomb",
      "Whirlpool",
      "Fire Spin",
      "Bind",
      "Wrap",
      "Clamp",
      "Magma Storm",
    ],
  },
  {
    label: "Can put you to sleep",
    tone: "status",
    moves: ["Hypnosis", "Spore", "Sleep Powder", "Lovely Kiss", "Sing", "GrassWhistle", "Yawn", "Dark Void", "Relic Song"],
  },
  {
    label: "Can paralyze you",
    tone: "status",
    moves: [
      "Thunder Wave",
      "Glare",
      "Stun Spore",
      "Body Slam",
      "Lick",
      "ThunderShock",
      "ThunderPunch",
      "Thunderbolt",
      "Thunder",
      "Spark",
      "DragonBreath",
      "Force Palm",
      "Discharge",
      "Bounce",
      "Zap Cannon",
    ],
  },
  {
    label: "Can burn you",
    tone: "status",
    moves: [
      "Will-O-Wisp",
      "Ember",
      "Fire Punch",
      "Flame Wheel",
      "Flamethrower",
      "Fire Blast",
      "Sacred Fire",
      "Heat Wave",
      "Lava Plume",
      "Blaze Kick",
      "Scald",
      "Inferno",
    ],
  },
  {
    label: "Can poison you",
    tone: "status",
    moves: [
      "Toxic",
      "PoisonPowder",
      "Poison Gas",
      "Poison Sting",
      "Smog",
      "Sludge",
      "Sludge Bomb",
      "Poison Tail",
      "Poison Fang",
      "Cross Poison",
      "Gunk Shot",
      "Sludge Wave",
    ],
  },
  {
    label: "Can freeze you",
    tone: "status",
    moves: ["Ice Punch", "Ice Beam", "Blizzard", "Powder Snow", "Ice Fang"],
  },
  {
    label: "Can confuse you",
    tone: "status",
    moves: [
      "Confuse Ray",
      "Supersonic",
      "Sweet Kiss",
      "Swagger",
      "Flatter",
      "Teeter Dance",
      "Confusion",
      "Psybeam",
      "Dizzy Punch",
      "DynamicPunch",
      "Water Pulse",
      "Signal Beam",
      "Rock Climb",
      "Chatter",
      "Hurricane",
    ],
  },
  {
    label: "Can restore its health",
    tone: "warning",
    moves: [
      "Recover",
      "Roost",
      "Softboiled",
      "Milk Drink",
      "Slack Off",
      "Synthesis",
      "Morning Sun",
      "Moonlight",
      "Heal Order",
      "Wish",
      "Aqua Ring",
      "Ingrain",
      "Rest",
    ],
  },
  {
    label: "Battlefield hazard",
    tone: "field",
    moves: ["Stealth Rock", "Spikes", "Toxic Spikes"],
  },
] as const;

export const normalizeMoveName = (value: string) => value
  .normalize("NFKD")
  .replace(/^[-•]\s*/, "")
  .replace(/[^a-z0-9]/gi, "")
  .toLowerCase();

export function detectMoveHazards(moveNames: string[]): MatchedMoveHazard[] {
  const normalized = new Map(moveNames.map((name) => [normalizeMoveName(name), name]));

  return MOVE_HAZARD_RULES.map((rule) => ({
    ...rule,
    matched: rule.moves
      .map((move) => normalized.get(normalizeMoveName(move)))
      .filter((move): move is string => Boolean(move)),
  })).filter((rule) => rule.matched.length > 0);
}

export function estimateWildMoves(moves: MoveInfo[], level: number): MoveInfo[] {
  const available = moves
    .map((move, sourceIndex) => ({ ...move, sourceIndex }))
    .filter((move) => {
      const method = move.method.toLowerCase();
      return method === "start" || (method === "level" && Number(move.level ?? 0) <= level);
    })
    .sort((left, right) => Number(left.level ?? 0) - Number(right.level ?? 0) || left.sourceIndex - right.sourceIndex);
  const selected: typeof available = [];
  const seen = new Set<string>();

  for (let index = available.length - 1; index >= 0 && selected.length < 4; index -= 1) {
    const move = available[index];
    const key = normalizeMoveName(move.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    selected.unshift(move);
  }

  return selected.map(({ sourceIndex: _sourceIndex, ...move }) => move);
}
