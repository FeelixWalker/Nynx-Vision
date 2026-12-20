import { Activity, ExternalLink, Percent, RefreshCw } from "lucide-react";
import alphaEmblem from "../assets/locked-alpha-icon-titlebar.png";
import { useSwarmLayout } from "./useSwarmLayout";
import { OpticReadout, reportKey } from "./OpticFeed";
import { useContext, useEffect, useState, type CSSProperties } from "react";
import {
  EventTierParticles,
  getEventParticlePresentation,
  getEventPokemonParticleSetting,
  getEventTierParticleSetting,
  normalizeEventTier,
  type EventTierParticleSetting,
  type EventTypeParticleSetting,
  type EventPokemonParticleSetting,
} from "../components/EventTierParticles";
import { PokemonImage } from "../components/PokemonImage";
import { normalizePokemonLookupKey, useEventPokemonMetadata } from "../hooks/useEventPokemonMetadata";
import { useNow } from "../hooks/useNow";
import { useWorldEventFeed } from "../hooks/useWorldEventFeed";
import { resolveFeedHealth, dataAgeLabel } from "../utils/feedHealth";
import type { CatchRateTable, PokemonRecord } from "../types";
import type { SpriteStyle } from "../utils/sprite";
import { getVisionSpriteSources } from "./visionSprites";
import { isStandaloneVision } from "./personalNtfy";
import { formatLocalClock } from "../utils/time";
import { formatAlphaDuration, formatSwarmTimeLeft, getAlphaActivity, isSwarmEventActive } from "../utils/worldEvents";

const sourceUrl = "https://alpha.pokemmotools.org";
const SHALPHA_SURPRISE_CHANCE = 30_000;

function getCatchTable(
  recordsByName: Map<string, PokemonRecord>,
  pokemonName: string,
  variant: CatchRateTable["variant"],
) {
  return recordsByName.get(normalizePokemonLookupKey(pokemonName))?.catchRates?.find(
    (table) => table.variant === variant,
  );
}

function CompactCatchTable({
  label,
  table,
}: {
  label: string;
  table?: CatchRateTable;
}) {
  if (!table?.rows.length) {
    return (
      <article className="overlay-catch-card">
        <strong>{label}</strong>
        <p>No catch rows cached yet.</p>
      </article>
    );
  }

  return (
    <article className="overlay-catch-card">
      <strong>{label}</strong>
      <table>
        <thead>
          <tr>
            <th>Condition</th>
            <th>Poke</th>
            <th>Great</th>
            <th>Ultra</th>
            <th>Timer (11+)</th>
            <th>Quick (1)</th>
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.condition}>
              <td>{row.condition}</td>
              <td>{row.pokeBall ?? "-"}</td>
              <td>{row.greatBall ?? "-"}</td>
              <td>{row.ultraBall ?? "-"}</td>
              <td>{row.timerBall ?? "-"}</td>
              <td>{row.condition === "100% HP / None" ? row.quickBall ?? "-" : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </article>
  );
}

function rollShalphaSurprise() {
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    const roll = new Uint32Array(1);
    crypto.getRandomValues(roll);
    return roll[0] % SHALPHA_SURPRISE_CHANCE === 0;
  }

  return Math.floor(Math.random() * SHALPHA_SURPRISE_CHANCE) === 0;
}

export function WorldEventOverlayPanel({
  alphaOnly = false,
  swarmOnly = false,
  spriteStyle,
  showShinySprite = false,
  showShinySwarmSprites = false,
  tierEffectsEnabled = true,
  tierParticleSettings,
  typeParticleSettings,
  pokemonParticleSettings,
  alphaBoxColor = "",
  shinyAlphaBoxColor = "",
  alphaBoxGlowEnabled = true,
}: {
  alphaOnly?: boolean;
  swarmOnly?: boolean;
  spriteStyle: SpriteStyle;
  showShinySprite?: boolean;
  showShinySwarmSprites?: boolean;
  tierEffectsEnabled?: boolean;
  tierParticleSettings?: EventTierParticleSetting[];
  typeParticleSettings?: EventTypeParticleSetting[];
  pokemonParticleSettings?: EventPokemonParticleSetting[];
  alphaBoxColor?: string;
  shinyAlphaBoxColor?: string;
  alphaBoxGlowEnabled?: boolean;
}) {
  const { feed, status, error, isChecking, checkedAt, loadedAt, manualRefresh, manualRefreshAvailableAtMs } =
    useWorldEventFeed("overlay");
  const standalone = isStandaloneVision();
  const now = useNow();
  const candidateAlpha = swarmOnly ? null : feed?.alpha;
  const alphaActivity = getAlphaActivity(candidateAlpha, now);
  const alpha = candidateAlpha ?? null;
  const nextAlphaWindow = feed?.nextAlphaWindow;
  const optic = useContext(OpticReadout);
  const activeSwarmLimit = optic ? Infinity : swarmOnly ? 6 : 3;
  const activeSwarms = alphaOnly
    ? []
    : (feed?.swarms ?? []).filter((swarm) => isSwarmEventActive(swarm, now) && (!optic || optic.showSwarm(swarm.pokemon))).slice(0, activeSwarmLimit);
  const swarmGrid=useSwarmLayout(Boolean(optic && swarmOnly),JSON.stringify(activeSwarms.map(reportKey)));
  const health = resolveFeedHealth({ hasData: Boolean(feed), status, sourceMode: feed?.sourceMode, loadedAtMs: loadedAt?.getTime(), now });
  const [showShalphaSurprise, setShowShalphaSurprise] = useState(false);
  const [manualCatch, setShowCatchInfo] = useState(false);
  const showCatchInfo = optic?.rates ?? manualCatch;
  const [refreshNotice, setRefreshNotice] = useState("");
  const { recordsByName, status: catchDataStatus } = useEventPokemonMetadata(
    [alpha?.name ?? "", ...activeSwarms.map((swarm) => swarm.pokemon)],
    showCatchInfo,
  );
  const isShalphaSprite = Boolean(showShinySprite || (alphaOnly && showShalphaSurprise));
  const alphaSpriteVariant = isShalphaSprite ? "shalpha" : "alpha";
  const alphaRefreshCooldown = Math.max(0, manualRefreshAvailableAtMs - now);
  const alphaRefreshDisabled = isChecking || alphaRefreshCooldown > 0;
  const hasCatchTargets = Boolean(alpha) || activeSwarms.length > 0;
  const alphaBaseTier = normalizeEventTier(alpha
    ? alpha.sourceDetails?.tier ?? recordsByName.get(normalizePokemonLookupKey(alpha.name))?.shinyTier ?? null
    : null);
  const alphaPokemonSetting = getEventPokemonParticleSetting(pokemonParticleSettings, alpha?.name);
  const alphaEffectTier = alpha ? alphaPokemonSetting?.tier ?? alphaBaseTier ?? 0 : null;
  const alphaTier = alphaEffectTier;
  const alphaParticleSetting = getEventTierParticleSetting(tierParticleSettings, alphaEffectTier);
  const alphaRecord = alpha ? recordsByName.get(normalizePokemonLookupKey(alpha.name)) : undefined;
  const alphaParticlePresentation = getEventParticlePresentation(alphaParticleSetting, typeParticleSettings, alphaRecord?.types, alphaPokemonSetting);
  const alphaTierClass = alphaEffectTier === null ? "" : `is-tier-${alphaEffectTier}`;
  const showTierEffects = Boolean(tierEffectsEnabled && alphaParticleSetting?.enabled && alphaActivity.isActive && alphaEffectTier !== null);
  const nextAlphaLabel = nextAlphaWindow
    ? nextAlphaWindow.isCurrent
      ? `Spawn window open · ${nextAlphaWindow.window}`
      : `Next spawn window · ${nextAlphaWindow.window}`
    : "Next spawn time unavailable";

  useEffect(() => {
    setShowShalphaSurprise(Boolean(alphaOnly && alpha && rollShalphaSurprise()));
  }, [alphaOnly, alpha?.name, alpha?.region, alpha?.location, alpha?.time]);

  return (
    <section
      className={`overlay-events-panel ${alphaActivity.isActive ? "has-active-alpha" : ""} ${
        alphaOnly ? "is-alpha-only" : swarmOnly ? "is-swarm-only" : ""
      }`}
      aria-label={swarmOnly ? "Active swarm tracker" : "Alpha tracker"}
    >
      {!(optic && alphaOnly) && <div className="overlay-events-heading">
        <span>
          <Activity size={14} aria-hidden="true" />
          {swarmOnly ? optic && activeSwarms.length > 1 ? "Swarms · " + activeSwarms.length : "Swarm Watch" : alphaOnly ? "Alpha Watch" : "Live Events"}
        </span>
        {!optic && <span className="overlay-events-heading-actions">
          <button
            type="button"
            className={showCatchInfo ? "is-active" : ""}
            onClick={() => setShowCatchInfo((current) => !current)}
            disabled={!hasCatchTargets}
            title={swarmOnly ? "Toggle swarm catch rates" : "Toggle Alpha catch rates"}
            aria-pressed={showCatchInfo}
          >
            <Percent size={13} aria-hidden="true" />
          </button>
          {!swarmOnly ? <button
            type="button"
            onClick={() => {
              void manualRefresh().then((result) => {
                setRefreshNotice(
                  result.ok
                    ? standalone ? "Reloaded received ntfy reports" : "Alpha data checked for corrections"
                    : result.reason === "cooldown"
                        ? `Refresh in ${formatAlphaDuration((result.retryAtMs ?? Date.now()) - Date.now())}`
                        : result.error || "Alpha refresh failed",
                );
              });
            }}
            disabled={alphaRefreshDisabled}
            title={
              standalone ? "Reload the received ntfy reports on this device" : alphaRefreshCooldown > 0
                ? `Refresh available in ${formatAlphaDuration(alphaRefreshCooldown)}`
                : "Check Alpha now for new reports or corrections (once every 3 minutes)"
            }
            aria-label={standalone ? "Reload received reports" : "Refresh Alpha data"}
          >
            <RefreshCw size={13} aria-hidden="true" className={isChecking ? "is-spinning" : ""} />
          </button> : null}
        </span>}
      </div>}
      <div className={`overlay-checker-line ${isChecking ? "is-checking" : ""}`}>
        <span title={`Data: ${loadedAt?.toLocaleString() ?? "Unknown"}; checked: ${checkedAt?.toLocaleString() ?? "Unknown"}`}>{isChecking ? "Checking" : health === "live" ? "Live" : health === "cached" ? "Cached" : health === "connecting" ? "Connecting" : "Unavailable"} · {dataAgeLabel(loadedAt?.getTime(), now)}</span>
        <small>{swarmOnly ? `${activeSwarms.length} active` : nextAlphaWindow ? `Next ${nextAlphaWindow.window}` : standalone ? "ntfy" : "App/overlay feeds split"}</small>
      </div>
      <div className="overlay-local-time">Local {formatLocalClock(now)}</div>
      {refreshNotice ? <small className="overlay-refresh-notice">{refreshNotice}</small> : null}
      {!standalone && (status === "error" || status === "fallback") ? (
        <a className="overlay-events-error" href={sourceUrl} target="_blank" rel="noreferrer">
          {error || "Open live board"}
          <ExternalLink size={12} aria-hidden="true" />
        </a>
      ) : null}
      <div className="overlay-event-body">
        {alpha ? (
          <a
            className={`overlay-alpha-row ${alphaActivity.isActive ? "is-active" : "is-inactive"} ${
              isShalphaSprite ? "is-shalpha-surprise" : ""
            } ${showTierEffects ? `has-tier-effects ${alphaTierClass}` : ""} ${
              alphaBoxGlowEnabled ? "" : "is-alpha-box-glow-disabled"
            }`}
            {...(!standalone ? { href: alpha.href, target: "_blank", rel: "noreferrer" } : {})}
            style={{
              ...(alphaParticleSetting ? {
                "--event-tier-text-color": alphaParticlePresentation.textColor,
                "--event-tier-box-color": alphaParticlePresentation.boxColor,
              } : {}),
              ...((isShalphaSprite ? shinyAlphaBoxColor : alphaBoxColor) ? {
                "--overlay-alpha-box-color": isShalphaSprite ? shinyAlphaBoxColor : alphaBoxColor,
              } : {}),
            } as CSSProperties}
          >
            {showTierEffects ? (
              <EventTierParticles pokemonName={alpha.name} tier={alphaEffectTier} effect={alphaParticlePresentation.effect} typeColor={alphaParticlePresentation.color} speed={alphaParticlePresentation.speed} secondaryTypes={alphaRecord?.types} secondaryColor={alphaParticlePresentation.secondaryColor} className="overlay-alpha-tier-effects" />
            ) : null}
            <span data-arrival={optic ? JSON.stringify([alpha.name,alpha.region,alpha.location]) : undefined} className="overlay-alpha-sprite" aria-hidden="true">
              <PokemonImage
                sources={getVisionSpriteSources(alpha.name, alphaSpriteVariant, spriteStyle)}
                alt={`${isShalphaSprite ? "Shalpha" : "Alpha"} ${alpha.name}`}
                label={`${isShalphaSprite ? "shalpha" : "alpha"} sprite`}
                transitionKey={`overlay-alpha-${alpha.name}`}
              />
            </span>
            {optic ? <div className="vision-alpha-details">
              <div className="vision-alpha-line">
                <strong title={alpha.name}>
                  <img className="vision-alpha-badge" alt={isShalphaSprite?"Shalpha":"Alpha"} src={alphaEmblem}/>
                  {alpha.name}
                </strong>
                <b className={`overlay-alpha-status is-${alphaActivity.tone}`} title={alphaActivity.label}>
                  {alphaActivity.label.replace(/(\d+)m\s*(\d+)s/,(_,m,s)=>m.padStart(2,"0")+":"+s.padStart(2,"0"))}
                </b>
              </div>
              <div className="vision-alpha-place" title={[alpha.location,alpha.region].filter(Boolean).join(", ")}>
                <span>{alpha.location}</span>
                {alpha.region && <span>{alpha.region}</span>}
                {alphaTier!==null && <span className="vision-alpha-tier">Tier {alphaTier}</span>}
              </div>
              {alphaOnly && <small className="overlay-alpha-next-spawn" title={nextAlphaLabel}>{nextAlphaWindow ? (nextAlphaWindow.isCurrent?"Spawn window open":"Next spawn window")+" "+nextAlphaWindow.window : nextAlphaLabel}</small>}
            </div> : <span>
              <small>{alphaActivity.isActive ? (isShalphaSprite ? "Shalpha" : "Active Alpha") : "Latest Alpha"}</small>
              <strong>{alpha.name}</strong>
              <em title={alpha.region+" / "+alpha.location}>
                {alpha.region} / {alpha.location}
              </em>
              <span className="overlay-alpha-badges">
                <b className={`overlay-alpha-status is-${alphaActivity.tone}`}>{alphaActivity.label}</b>
                {alphaTier !== null ? (
                  <b className={`overlay-alpha-tier altering-tier-chip is-tier-${alphaTier}`}>Tier {alphaTier}</b>
                ) : null}
              </span>
              <small className="overlay-alpha-next-spawn" title={nextAlphaLabel}>{nextAlphaWindow ? <><span className="optic-long">{nextAlphaWindow.isCurrent ? "Spawn window open" : "Next spawn window"}</span><span className="optic-short">{nextAlphaWindow.isCurrent ? "Open" : "Next"}</span> · {nextAlphaWindow.window}</> : nextAlphaLabel}</small>
            </span>}
          </a>
        ) : null}
        {activeSwarms.length ? (
          <div ref={swarmGrid} data-swarms={activeSwarms.length} className={swarmOnly ? "overlay-swarm-grid" : "overlay-swarm-strip"}>
            {activeSwarms.map((swarm) => {
              const baseTier = normalizeEventTier(recordsByName.get(normalizePokemonLookupKey(swarm.pokemon))?.shinyTier);
              const pokemonSetting = getEventPokemonParticleSetting(pokemonParticleSettings, swarm.pokemon);
              const effectTier = pokemonSetting?.tier ?? baseTier ?? 0;
              const tier = baseTier;
              const particleSetting = getEventTierParticleSetting(tierParticleSettings, effectTier);
              const record = recordsByName.get(normalizePokemonLookupKey(swarm.pokemon));
              const particlePresentation = getEventParticlePresentation(particleSetting, typeParticleSettings, record?.types, pokemonSetting);
              const showSwarmTierEffects = Boolean(tierEffectsEnabled && particleSetting?.enabled);
              return (
              <a
                className={showSwarmTierEffects ? `has-tier-effects is-tier-${effectTier}` : undefined}
                {...(!standalone ? { href: swarm.href, target: "_blank", rel: "noreferrer" } : {})}
                data-swarm-active="true" data-report-key={reportKey(swarm)}
                key={reportKey(swarm)}
                style={particleSetting ? {
                  "--event-tier-text-color": particlePresentation.textColor,
                  "--event-tier-box-color": particlePresentation.boxColor,
                } as CSSProperties : undefined}
              >
                {showSwarmTierEffects ? <EventTierParticles pokemonName={swarm.pokemon} tier={effectTier} effect={particlePresentation.effect} typeColor={particlePresentation.color} speed={particlePresentation.speed} secondaryTypes={record?.types} secondaryColor={particlePresentation.secondaryColor} /> : null}
                <span data-arrival={optic ? reportKey(swarm) : undefined} className="overlay-swarm-sprite" aria-hidden="true">
                  <PokemonImage
                    sources={getVisionSpriteSources(swarm.pokemon, showShinySwarmSprites ? "shiny" : "normal", spriteStyle)}
                    alt={swarm.pokemon}
                    label={`${spriteStyle === "gen5" ? "2D" : "3D"} sprite`}
                    transitionKey={`overlay-swarm-${swarm.region}-${swarm.pokemon}`}
                  />
                </span>
                <span>
                  <strong title={swarm.pokemon}>{swarm.pokemon}</strong>
                  <b className="overlay-swarm-tier altering-tier-chip">{tier === null ? "Tier N/A" : `Tier ${tier}`}</b>
                  <small title={swarm.region+" / "+swarm.location}><span className="vision-region">{swarm.region} / </span>{swarm.location}</small>
                  <em title={formatSwarmTimeLeft(swarm, now)}>{optic && <span className="optic-countdown">{swarm.expiresAtMs ? formatAlphaDuration(Math.max(0,swarm.expiresAtMs-now)).replace(/(\d+)m\s*(\d+)s/,(_,m,s)=>m+":"+s.padStart(2,"0")) : "—"}</span>}<span className="swarm-clock">{swarm.expiresAtMs && swarm.expiresAtMs > now ? <span className="optic-long">Despawns </span> : null}{formatSwarmTimeLeft(swarm, now).replace(/^Despawns /, "")}</span></em>
                </span>
              </a>
              );
            })}
          </div>
        ) : swarmOnly ? <div className="overlay-swarm-empty">{optic && feed?.swarms.some(s => isSwarmEventActive(s, now)) ? "No swarms match your filters." : "No active Swarms right now."}</div> : alphaOnly && !alpha ? <div className="overlay-swarm-empty">No Alpha report loaded yet.</div> : null}
      </div>
      {showCatchInfo ? (
        <div className="overlay-catch-panel" aria-label={swarmOnly ? "Swarm catch rates" : "Alpha catch rates"}>
          {catchDataStatus === "idle" || catchDataStatus === "loading" ? (
            <div className="overlay-catch-loading">Loading catch rates</div>
          ) : catchDataStatus === "error" ? (
            <div className="overlay-catch-loading">Catch rates unavailable</div>
          ) : (
            <>
              {alpha ? (
                <CompactCatchTable
                  label={`Alpha ${alpha.name}`}
                  table={getCatchTable(recordsByName, alpha.name, "alpha")}
                />
              ) : null}
              {activeSwarms.map((swarm) => (
                <CompactCatchTable
                  key={reportKey(swarm)}
                  label={`Swarm ${swarm.pokemon}`}
                  table={getCatchTable(recordsByName, swarm.pokemon, "normal")}
                />
              ))}
              {!alpha && !activeSwarms.length ? (
                <div className="overlay-catch-loading">No alpha or active swarms loaded.</div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
      {!standalone && !alphaOnly && !swarmOnly ? (
        <div className="overlay-events-links">
          <a href={sourceUrl} target="_blank" rel="noreferrer">Alpha</a>
          <a href={`${sourceUrl}/swarm-list`} target="_blank" rel="noreferrer">Swarms</a>
          <a href={`${sourceUrl}/pheno-list`} target="_blank" rel="noreferrer">Pheno</a>
        </div>
      ) : null}
    </section>
  );
}
