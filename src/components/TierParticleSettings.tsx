import { DEFAULT_EVENT_TIER_PARTICLES, ACTIVE_EVENT_PARTICLE_EFFECT_OPTIONS as EVENT_PARTICLE_EFFECT_OPTIONS, getActiveEventParticleEffect, EventTierParticles, type EventTierParticleSetting, type EventParticleEffect } from "./EventTierParticles";
import { ColorInput } from "./ColorInput";
import "./SettingsSections.css";

export function TierParticleSettings({ values, onChange, onApplyPremium }: { values: EventTierParticleSetting[]; onChange: (values: EventTierParticleSetting[]) => void; onApplyPremium?: () => void }) {
  const update = (tier: number, changes: Partial<EventTierParticleSetting>) => onChange(values.map(value => value.tier === tier ? { ...value, ...changes } : value));
  return <section aria-label="Tier particle defaults"><p>Tier colors, speed and visibility apply to Pokémon. Their elemental effects always follow their own types.</p>{values.map(value => <div className="tier-editor-row" key={value.tier}>
    <span className="tier-editor-preview">{value.enabled ? <EventTierParticles tier={value.tier} effect={value.effect} color={value.color} speed={value.speed} /> : null}<strong>Tier {value.tier}</strong></span>
    <label><input type="checkbox" checked={value.enabled} onChange={event => update(value.tier, { enabled: event.target.checked })} />Enabled</label>
    <label>Preview effect<select aria-label={`Tier ${value.tier} effect`} value={getActiveEventParticleEffect(value.effect)} onChange={event => update(value.tier, { effect: event.target.value as EventParticleEffect })}>{EVENT_PARTICLE_EFFECT_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
    <label>Particle color<ColorInput aria-label={`Tier ${value.tier} particle color`} value={value.color} onValueChange={(color) => update(value.tier, { color: color })} /></label>
    <label>Speed {value.speed}%<input type="range" aria-label={`Tier ${value.tier} animation speed`} min={25} max={300} step={5} value={value.speed} onChange={event => update(value.tier, { speed: Number(event.target.value) })} /></label>
  </div>)}<button type="button" onClick={() => onApplyPremium ? onApplyPremium() : onChange(DEFAULT_EVENT_TIER_PARTICLES.map(value => ({ ...value, effect: getActiveEventParticleEffect(value.effect) })))}>Reset tier effects</button></section>;
}
