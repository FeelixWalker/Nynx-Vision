import legacyTypeColors from "../../electron/legacyTypeColors.json";
import "./EventTierParticles.css";
import legacyParticleEffects from "../../electron/legacyParticleEffects.json";
import { createContext, lazy, Suspense, useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import { normalizePokemonLookupKey } from "../utils/pokemonLookup";
import { vfxTypeForEffect, secondaryVfxType, pokemonVfxEffect, TYPE_VFX, pokemonVfxTypes } from "../vfx/catalog";
import { observeVisualVisibility, subscribePageVisibility, subscribeSpriteReadiness } from "../utils/visualVisibility";

const PREMIUM_TYPE_EFFECTS = ["Normal", "Fire", "Water", "Electric", "Grass", "Ice", "Fighting", "Poison", "Ground", "Flying", "Psychic", "Bug", "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy"] as const;
const PREMIUM_TIER_EFFECTS = ["heavenly", "type-ghost", "type-dragon", "type-psychic", "type-water", "type-grass", "type-electric", "type-fire"] as const;
import { SpriteAura } from "./SpriteAura";
const FantasyParticles=lazy(()=>import('./GameVfxParticles').then(module=>({default:module.GameVfxParticles})));
export const EventParticlesEnabled = createContext(true);

export const MainAppTierParticles = createContext<EventTierParticleSetting[] | null>(null);
export const MainAppTypeParticles = createContext<{ settings: EventTypeParticleSetting[]; typesByName: ReadonlyMap<string, readonly string[]> } | null>(null);

export const EVENT_PARTICLE_EFFECT_OPTIONS = [
  ...PREMIUM_TYPE_EFFECTS.map(type => ({ value: `type-${type.toLowerCase()}` as `type-${Lowercase<typeof type>}`, label: `${type} · Premium` })),
  { value: "heavenly", label: "Heavenly · Premium" },
] as const;

export type EventParticleEffect = typeof EVENT_PARTICLE_EFFECT_OPTIONS[number]["value"];

export const ACTIVE_EVENT_PARTICLE_EFFECT_OPTIONS = EVENT_PARTICLE_EFFECT_OPTIONS;
export function getActiveEventParticleEffect(effect: unknown, fallback: EventParticleEffect = "heavenly"): EventParticleEffect {
  if (typeof effect !== "string") return fallback;
  const migrated = Object.prototype.hasOwnProperty.call(legacyParticleEffects, effect) ? legacyParticleEffects[effect as keyof typeof legacyParticleEffects] : effect;
  return EFFECTS.includes(migrated as EventParticleEffect) ? migrated as EventParticleEffect : fallback;
}

export interface EventTierParticleSetting {
  tier: number;
  enabled: boolean;
  effect: EventParticleEffect;
  color: string;
  textColor: string;
  boxColor: string;
  speed: number;
}

export const EVENT_POKEMON_TYPES = [
  "Normal", "Fire", "Water", "Electric", "Grass", "Ice", "Fighting", "Poison", "Ground",
  "Flying", "Psychic", "Bug", "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy",
] as const;

export type EventPokemonType = typeof EVENT_POKEMON_TYPES[number];

export interface EventTypeParticleSetting {
  type: EventPokemonType;
  enabled: boolean;
  effect: EventParticleEffect;
  color: string;
}

export interface EventPokemonParticleSetting {
  pokemon: string;
  enabled: boolean;
  tier: number;
  effect: EventParticleEffect;
  color: string;
  textColor: string;
  boxColor: string;
}

const EFFECTS: EventParticleEffect[] = EVENT_PARTICLE_EFFECT_OPTIONS.map((option) => option.value);
const TIER_COLORS = ["#ffd166", "#ff88c2", "#b18cff", "#41daff", "#70a7ff", "#67ffb0", "#ffae57", "#ff536f"];

export const DEFAULT_EVENT_TIER_PARTICLES: EventTierParticleSetting[] = TIER_COLORS.map((color, tier) => ({
  tier,
  enabled: true,
  effect: PREMIUM_TIER_EFFECTS[tier],
  color,
  textColor: color,
  boxColor: color,
  speed: 100,
}));

const TYPE_COLORS = Object.fromEntries(EVENT_POKEMON_TYPES.map(type => [type, TYPE_VFX[type].palette[0]])) as Record<EventPokemonType,string>;

export const DEFAULT_EVENT_TYPE_PARTICLES: EventTypeParticleSetting[] = EVENT_POKEMON_TYPES.map((type) => ({
  type,
  enabled: false,
  effect: `type-${type.toLowerCase()}` as EventParticleEffect,
  color: TYPE_COLORS[type],
}));

export function normalizeEventTierParticleSettings(value: unknown): EventTierParticleSetting[] {
  const supplied = Array.isArray(value) ? value : [];
  return DEFAULT_EVENT_TIER_PARTICLES.map((fallback) => {
    const candidate = supplied.find((entry) => Number((entry as Partial<EventTierParticleSetting>)?.tier) === fallback.tier) as Partial<EventTierParticleSetting> | undefined;
    return {
      tier: fallback.tier,
      enabled: typeof candidate?.enabled === "boolean" ? candidate.enabled : fallback.enabled,
      effect: getActiveEventParticleEffect(candidate?.effect, fallback.effect),
      color: typeof candidate?.color === "string" && /^#[0-9a-f]{6}$/i.test(candidate.color) ? candidate.color : fallback.color,
      textColor: typeof candidate?.textColor === "string" && /^#[0-9a-f]{6}$/i.test(candidate.textColor) ? candidate.textColor : fallback.textColor,
      boxColor: typeof candidate?.boxColor === "string" && /^#[0-9a-f]{6}$/i.test(candidate.boxColor) ? candidate.boxColor : fallback.boxColor,
      speed: Number.isFinite(Number(candidate?.speed)) ? Math.max(25, Math.min(300, Math.round(Number(candidate?.speed)))) : fallback.speed,
    };
  });
}

export function normalizeEventTypeParticleSettings(value: unknown): EventTypeParticleSetting[] {
  const supplied = Array.isArray(value) ? value : [];
  return DEFAULT_EVENT_TYPE_PARTICLES.map((fallback) => {
    const candidate = supplied.find((entry) => (entry as Partial<EventTypeParticleSetting>)?.type === fallback.type) as Partial<EventTypeParticleSetting> | undefined;
    return {
      type: fallback.type,
      enabled: typeof candidate?.enabled === "boolean" ? candidate.enabled : fallback.enabled,
      effect: fallback.effect,
      color: typeof candidate?.color === "string" && /^#[0-9a-f]{6}$/i.test(candidate.color) && candidate.color.toLowerCase() !== legacyTypeColors[fallback.type].toLowerCase() ? candidate.color : fallback.color,
    };
  });
}

export function normalizeEventPokemonParticleSettings(value: unknown): EventPokemonParticleSetting[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const normalized: EventPokemonParticleSetting[] = [];
  for (const item of value) {
    const candidate = item as Partial<EventPokemonParticleSetting>;
    const pokemon = typeof candidate?.pokemon === "string" ? candidate.pokemon.trim().slice(0, 80) : "";
    const key = pokemon.toLocaleLowerCase();
    if (!pokemon || seen.has(key)) continue;
    seen.add(key);
    const tier = normalizeEventTier(candidate.tier) ?? 0;
    const fallback = DEFAULT_EVENT_TIER_PARTICLES[tier];
    normalized.push({
      pokemon,
      enabled: candidate.enabled !== false,
      tier,
      effect: getActiveEventParticleEffect(candidate.effect, fallback.effect),
      color: typeof candidate.color === "string" && /^#[0-9a-f]{6}$/i.test(candidate.color) ? candidate.color : fallback.color,
      textColor: typeof candidate.textColor === "string" && /^#[0-9a-f]{6}$/i.test(candidate.textColor) ? candidate.textColor : fallback.textColor,
      boxColor: typeof candidate.boxColor === "string" && /^#[0-9a-f]{6}$/i.test(candidate.boxColor) ? candidate.boxColor : fallback.boxColor,
    });
    if (normalized.length >= 700) break;
  }
  return normalized;
}

export function getEventPokemonParticleSetting(
  settings: EventPokemonParticleSetting[] | undefined,
  pokemonName: string | null | undefined,
) {
  const key = pokemonName?.trim().toLocaleLowerCase();
  if (!key) return null;
  return settings?.find((entry) => entry.enabled && entry.pokemon.toLocaleLowerCase() === key) ?? null;
}

export function getEventParticlePresentation(
  tierSetting: EventTierParticleSetting | null | undefined,
  typeSettings: EventTypeParticleSetting[] | undefined,
  pokemonTypes: readonly string[] | undefined,
  pokemonSetting?: EventPokemonParticleSetting | null,
) {
  const typeOverride = pokemonTypes
    ?.map((type) => typeSettings?.find((entry) => entry.type.toLowerCase() === type.toLowerCase() && entry.enabled))
    .find((entry): entry is EventTypeParticleSetting => Boolean(entry));
  const requestedEffect = pokemonSetting?.effect ?? typeOverride?.effect ?? tierSetting?.effect;
  const selectedEffect = pokemonVfxEffect(requestedEffect === undefined ? undefined : getActiveEventParticleEffect(requestedEffect), pokemonTypes) as EventParticleEffect | undefined;
  const primary=vfxTypeForEffect(selectedEffect ?? "");
  const secondary=primary ? secondaryVfxType(primary,pokemonTypes) : null;
  return {
    effect: selectedEffect,
    color: primary ? (typeSettings?.find(entry => entry.type === primary && entry.enabled)?.color ?? TYPE_COLORS[primary]) : pokemonSetting?.color ?? tierSetting?.color,
    textColor: pokemonSetting?.textColor ?? tierSetting?.textColor,
    boxColor: pokemonSetting?.boxColor ?? tierSetting?.boxColor,
    speed: tierSetting?.speed ?? 100,
    tier: pokemonSetting?.tier ?? tierSetting?.tier,
    secondaryColor: typeSettings?.find(entry=>entry.type===secondary && entry.enabled)?.color,
  };
}

export function getEventTierParticleSetting(
  settings: EventTierParticleSetting[] | undefined,
  tier: number | null | undefined,
) {
  const normalizedTier = normalizeEventTier(tier);
  if (normalizedTier === null) return null;
  return settings?.find((entry) => entry.tier === normalizedTier) ?? DEFAULT_EVENT_TIER_PARTICLES[normalizedTier];
}

export const normalizeEventTier = (tier: number | null | undefined) => (
  Number.isFinite(tier) && Number(tier) >= 0 ? Math.min(7, Math.trunc(Number(tier))) : null
);

export function EventTierParticles({
  tier,
  effect,
  color,
  speed,
  className = "",
  viewportOnly = true,
  pokemonName,
  pokemonTypes,
  secondaryTypes,
  secondaryColor,
  typeColor,
  allowUntiered = false,
}: {
  tier: number | null | undefined;
  effect?: EventParticleEffect;
  color?: string;
  speed?: number;
  className?: string;
  viewportOnly?: boolean;
  pokemonName?: string;
  pokemonTypes?: readonly string[];
  secondaryTypes?: readonly string[];
  secondaryColor?: string;
  typeColor?: string;
  allowUntiered?: boolean;
}) {
  const mainSettings = useContext(MainAppTierParticles);
  const particlesEnabled = useContext(EventParticlesEnabled);
  const typeSettings = useContext(MainAppTypeParticles);
  const types = pokemonTypes ?? secondaryTypes ?? typeSettings?.typesByName.get(normalizePokemonLookupKey(pokemonName ?? ""));
  const typeOverride = effect === undefined ? types?.map(type => typeSettings?.settings.find(entry => entry.enabled && entry.type === type)).find(Boolean) : undefined;
  const normalizedTier = normalizeEventTier(tier);
  const knownTypes = pokemonVfxTypes(types);
  const hasUntieredTypeEffect = normalizedTier === null && allowUntiered && knownTypes.length > 0;
  const fallback = mainSettings?.find(value => value.tier === normalizedTier) ?? DEFAULT_EVENT_TIER_PARTICLES[normalizedTier ?? 0];
  const frame = useRef<HTMLSpanElement>(null);
  const unrankedEffect = hasUntieredTypeEffect ? `type-${knownTypes[0].toLowerCase()}` as EventParticleEffect : undefined;
  const normalizedEffect = pokemonVfxEffect(getActiveEventParticleEffect(effect ?? typeOverride?.effect ?? unrankedEffect, fallback.effect), types) as EventParticleEffect | undefined;
  // Register visibility only once the effect can mount. The first render
  // often has a tier but no species metadata or DOM node yet.
  const enabled = Boolean(normalizedEffect) && (!pokemonName || types !== undefined) && particlesEnabled && (normalizedTier !== null || Boolean(typeOverride) || hasUntieredTypeEffect) && !(mainSettings && normalizedTier !== null && effect === undefined && !fallback.enabled);
  const [intersects, setIntersects] = useState(false);
  const [pageVisible, setPageVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  const [spriteReady, setSpriteReady] = useState(false);
  const visible = intersects && pageVisible && spriteReady;
  useEffect(() => {
    if (!enabled) return;
    if (!viewportOnly) { setIntersects(true); return; }
    if (frame.current) return observeVisualVisibility(frame.current, setIntersects);
  }, [viewportOnly, enabled]);
  useEffect(() => { if (enabled) return subscribePageVisibility(setPageVisible); }, [enabled]);
  useEffect(() => {
    setSpriteReady(false);
    const host = frame.current?.parentElement;
    if (!enabled || !intersects || !pageVisible || !host) return;
    let scheduled = 0, nextFrame = 0;
    const cancel = () => { cancelAnimationFrame(scheduled); cancelAnimationFrame(nextFrame); };
    const unsubscribe = subscribeSpriteReadiness(host, ready => {
      cancel();
      if (!ready) { setSpriteReady(false); return; }
      scheduled = requestAnimationFrame(() => { nextFrame = requestAnimationFrame(() => setSpriteReady(true)); });
    });
    return () => { unsubscribe(); cancel(); };
  }, [enabled, intersects, pageVisible]);
  if (!enabled || !normalizedEffect) return null;
  const primaryType = knownTypes[0];
  const typedOverride = primaryType ? typeSettings?.settings.find(entry => entry.type === primaryType && entry.enabled) : undefined;
  const normalizedColor = primaryType ? (typeof typeColor === 'string' && /^#[0-9a-f]{6}$/i.test(typeColor) ? typeColor : typedOverride?.color ?? TYPE_COLORS[primaryType]) : typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? color : typeOverride?.color ?? fallback.color;
  const normalizedSpeed = Number.isFinite(Number(speed)) ? Math.max(25, Math.min(300, Number(speed))) : fallback.speed;
  const durationSeconds = 2.7 / (normalizedSpeed / 100);
  const premiumType=vfxTypeForEffect(normalizedEffect);
  const secondaryType = premiumType ? secondaryVfxType(premiumType, types) : null;
  const resolvedSecondaryColor = secondaryColor ?? typeSettings?.settings.find(entry => entry.type === secondaryType && entry.enabled)?.color;
  return (
    <span
      ref={frame}
      className={`event-tier-particles is-tier-${normalizedTier ?? "unranked"} is-effect-${normalizedEffect} ${premiumType ? 'is-premium-vfx' : ''} ${className}`.trim()}
      data-event-tier={normalizedTier}
      data-tier-visible={visible ? "true" : "false"}
      data-event-effect={normalizedEffect}
      data-event-speed={normalizedSpeed}
      data-event-primary={primaryType ?? premiumType}
      data-event-secondary={premiumType ? secondaryVfxType(premiumType,types) ?? "" : ""}
      style={{
        "--event-tier-color": normalizedColor,
        "--event-tier-speed": `${durationSeconds.toFixed(3)}s`,
        "--tier-fx-speed": `${durationSeconds.toFixed(3)}s`,
      } as CSSProperties}
      aria-hidden="true"
    >
      {visible && premiumType && <Suspense fallback={null}><SpriteAura anchor={frame.current}><FantasyParticles key={`${premiumType}/${secondaryType ?? ''}/${normalizedEffect}`} primary={premiumType} types={types} color={normalizedColor} speed={normalizedSpeed} heavenly={normalizedEffect==='heavenly'} secondaryColor={resolvedSecondaryColor}/></SpriteAura></Suspense>}
    </span>
  );
}
