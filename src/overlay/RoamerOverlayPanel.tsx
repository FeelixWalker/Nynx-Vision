import { Clock3 } from "lucide-react";
import { useMemo, type CSSProperties } from "react";
import { EventTierParticles, getEventParticlePresentation, getEventPokemonParticleSetting, getEventTierParticleSetting, normalizeEventTier, type EventPokemonParticleSetting, type EventTierParticleSetting, type EventTypeParticleSetting } from "../components/EventTierParticles";
import { PokemonImage } from "../components/PokemonImage";
import { normalizePokemonLookupKey, useEventPokemonMetadata } from "../hooks/useEventPokemonMetadata";
import { useNow } from "../hooks/useNow";
import {
  formatRoamerCountdown,
  formatRoamerPair,
  getCurrentRoamerSlot,
  getNextRoamerUtcReset,
  getRoamerSlotAtOffset,
} from "../utils/roamers";
import type { SpriteStyle } from "../utils/sprite";
import { getVisionSpriteSources } from "./visionSprites";

function OverlayRoamerSprite({ name, spriteStyle, shiny }: { name: string; spriteStyle: SpriteStyle; shiny: boolean }) {
  const sources = useMemo(
    () => getVisionSpriteSources(name, shiny ? "shiny" : "normal", spriteStyle),
    [name, shiny, spriteStyle],
  );

  return (
    <span className="overlay-roamer-sprite">
      <PokemonImage
        sources={sources}
        alt={name}
        label={`${spriteStyle === "gen5" ? "2D" : "3D"} roamer sprite`}
        transitionKey={`overlay-roamer-${name}-${spriteStyle}`}
      />
    </span>
  );
}

export function RoamerOverlayPanel({
  spriteStyle,
  showShinySprites = false,
  tierEffectsEnabled = true,
  tierParticleSettings,
  typeParticleSettings,
  pokemonParticleSettings,
}: {
  spriteStyle: SpriteStyle;
  showShinySprites?: boolean;
  tierEffectsEnabled?: boolean;
  tierParticleSettings?: EventTierParticleSetting[];
  typeParticleSettings?: EventTypeParticleSetting[];
  pokemonParticleSettings?: EventPokemonParticleSetting[];
}) {
  const nowMs = useNow();
  const now = new Date(nowMs);
  const slot = getCurrentRoamerSlot(now);
  const nextSlot = getRoamerSlotAtOffset(now, 1);
  const resetAt = getNextRoamerUtcReset(now);
  const localReset = resetAt.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const roamerNames = [slot.bird, slot.beast];
  const { recordsByName } = useEventPokemonMetadata(roamerNames);

  return (
    <section className="overlay-roamers-panel" aria-label="Roaming legendary cycle">
      <div className="overlay-roamers-heading">
        <span>
          <Clock3 size={14} aria-hidden="true" />
          Roamers
        </span>
        <small>{spriteStyle === "gen5" ? "2D" : "3D"}</small>
      </div>
      <div className="overlay-roamer-pair">
        {roamerNames.map((name) => {
          const baseTier = normalizeEventTier(recordsByName.get(normalizePokemonLookupKey(name))?.shinyTier);
          const pokemonSetting = getEventPokemonParticleSetting(pokemonParticleSettings, name);
          const effectTier = pokemonSetting?.tier ?? baseTier ?? 0;
          const particleSetting = getEventTierParticleSetting(tierParticleSettings, effectTier);
          const record = recordsByName.get(normalizePokemonLookupKey(name));
          const particlePresentation = getEventParticlePresentation(particleSetting, typeParticleSettings, record?.types, pokemonSetting);
          const showParticles = Boolean(tierEffectsEnabled && particleSetting?.enabled);
          return (
          <span
            className={`overlay-roamer-card ${showParticles ? `has-tier-effects is-tier-${effectTier}` : ""}`}
            key={name}
            style={particleSetting ? {
              "--event-tier-text-color": particlePresentation.textColor,
              "--event-tier-box-color": particlePresentation.boxColor,
            } as CSSProperties : undefined}
          >
            {showParticles ? <EventTierParticles pokemonName={name} tier={effectTier} effect={particlePresentation.effect} typeColor={particlePresentation.color} speed={particlePresentation.speed} secondaryTypes={record?.types} secondaryColor={particlePresentation.secondaryColor} /> : null}
            <OverlayRoamerSprite name={name} spriteStyle={spriteStyle} shiny={showShinySprites} />
            <strong>{name}</strong>
          </span>
          );
        })}
      </div>
      <div className="overlay-roamer-reset">
        <strong>{formatRoamerCountdown(resetAt.getTime() - nowMs)}</strong>
        <span>resets {localReset}</span>
      </div>
      <div className="overlay-roamer-next">
        <span>Next</span>
        <strong>{formatRoamerPair(nextSlot)}</strong>
      </div>
    </section>
  );
}
