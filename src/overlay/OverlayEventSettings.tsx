import { Bell, Plus, RefreshCw, Search, Sparkles, X } from "lucide-react";
import { useMemo, useState } from "react";
import { AlphapediaNtfySettings } from "../components/AlphapediaNtfySettings";
import { PersonalNtfySettings } from "./PersonalNtfySettings";
import { isStandaloneVision } from "./personalNtfy";

import { useNow } from "../hooks/useNow";
import { isAlphaFeedCurrent, useWorldEventFeed } from "../hooks/useWorldEventFeed";
import { formatPokeMmoCountdown } from "../utils/pokemmoClock";
import { usePokemonCatalog } from "../hooks/usePokemonCatalog";
import type { OverlayEventAlertKind, SupplyOverlayState } from "./types";

const formatCheckedAt = (value?: string | Date | null) => {
  if (!value) return "Not checked yet";
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "Not checked yet";
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
};

interface OverlayEventSettingsProps {
  state: SupplyOverlayState;
  onUpdateOverlay: (changes: Partial<SupplyOverlayState["overlay"]>) => void;
  onNotice: (message: string) => void;
}

export function OverlayEventSettings({ state, onUpdateOverlay, onNotice }: OverlayEventSettingsProps) {
  const standalone = isStandaloneVision();
  const now = useNow();
  const alphaFeed = useWorldEventFeed("overlay");
  
  
  
  
  
  const pokemonCatalog = usePokemonCatalog();
  
  const [alertPokemonQuery, setAlertPokemonQuery] = useState("");

  

  const alphaIsCurrent = isAlphaFeedCurrent(alphaFeed.feed, now);
  const alphaCooldownMs = Math.max(0, alphaFeed.manualRefreshAvailableAtMs - now);
  
  const alphaStatus = useMemo(() => {
    if (alphaIsCurrent && alphaFeed.feed?.alpha) {
      return `${alphaFeed.feed.alpha.name} is live until ${new Date(alphaFeed.feed.alpha.expiresAtMs).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
    }
    if (alphaFeed.isChecking) return "Checking live Alpha sources";
    if (alphaFeed.feed?.alpha) return `${alphaFeed.feed.alpha.name} is the latest saved Alpha`;
    return "No Alpha is currently displayed";
  }, [alphaFeed.feed?.alpha, alphaFeed.isChecking, alphaIsCurrent]);

  const refreshAlpha = async () => {
    const result = await alphaFeed.manualRefresh();
    onNotice(
      result.ok
        ? standalone ? "Reloaded received ntfy reports." : "Alpha data checked for new reports and corrections."
        : result.reason === "cooldown"
            ? `Alpha can refresh again in ${formatPokeMmoCountdown((result.retryAtMs ?? now) - Date.now())}.`
            : result.error || "Could not refresh Alpha data.",
    );
  };

  

  

  const shinyOptions: Array<{
    key: "shinyAlphaSprites" | "shinySwarmSprites" | "shinyRoamerSprites";
    label: string;
  }> = [
    { key: "shinyAlphaSprites", label: "Alpha" },
    { key: "shinySwarmSprites", label: "Swarms" },
    { key: "shinyRoamerSprites", label: "Roamers" },
  ];
  const availableAlertTiers = useMemo(
    () => [...new Set([
      ...pokemonCatalog.map((pokemon) => pokemon.tier),
      ...state.overlay.eventAlertTiers,
    ])].filter((tier) => Number.isInteger(tier) && tier >= 0 && tier <= 9).sort((left, right) => left - right),
    [pokemonCatalog, state.overlay.eventAlertTiers],
  );
  const selectedAlertPokemon = pokemonCatalog.find(
    (pokemon) => pokemon.name.toLocaleLowerCase() === alertPokemonQuery.trim().toLocaleLowerCase(),
  );
  const alertKindOptions: Array<{ kind: OverlayEventAlertKind; label: string }> = [
    { kind: "alpha", label: "Alphas" },
    { kind: "swarms", label: "Swarms" },
    { kind: "roamerReset", label: "Roamer resets" },
  ];

  const toggleAlertKind = (kind: OverlayEventAlertKind) => {
    const current = state.overlay.eventAlertKinds;
    onUpdateOverlay({
      eventAlertKinds: current.includes(kind)
        ? current.filter((entry) => entry !== kind)
        : [...current, kind],
    });
  };

  const toggleAlertTier = (tier: number) => {
    const current = standalone && state.overlay.eventAlertAllTiers ? availableAlertTiers : state.overlay.eventAlertTiers;
    const next = current.includes(tier) ? current.filter(entry=>entry!==tier) : [...current,tier].sort((a,b)=>a-b);
    onUpdateOverlay({
      eventAlertTiers: next,
      ...(standalone ? {eventAlertAllTiers: availableAlertTiers.every(t=>next.includes(t))} : {}),
    });
  };

  const addAlertPokemon = () => {
    if (!selectedAlertPokemon) return;
    if (!state.overlay.eventAlertPokemonNames.some(
      (name) => name.toLocaleLowerCase() === selectedAlertPokemon.name.toLocaleLowerCase(),
    )) {
      onUpdateOverlay({
        eventAlertPokemonNames: [...state.overlay.eventAlertPokemonNames, selectedAlertPokemon.name]
          .sort((left, right) => left.localeCompare(right)),
      });
    }
    setAlertPokemonQuery("");
  };

  return (
    <section className="overlay-panel overlay-event-settings" aria-label="Overlay event settings">
      <div className="overlay-event-settings-intro">
        <div>
          <strong>Live tracker controls</strong>
          <small>Manual checks are limited to once every 3 minutes and remain available during an active Alpha so corrected reports can be loaded.</small>
        </div>
      </div>

      <article className="overlay-event-source-card">
        <header>
          <span><strong>Alpha</strong><small>{alphaStatus}</small></span>
          <button
            type="button"
            onClick={() => void refreshAlpha()}
            disabled={alphaFeed.isChecking || alphaCooldownMs > 0}
            title={alphaCooldownMs > 0 ? `Refresh available in ${formatPokeMmoCountdown(alphaCooldownMs)}` : "Refresh Alpha data and check for corrections"}
          >
            <RefreshCw size={14} aria-hidden="true" className={alphaFeed.isChecking ? "is-spinning" : ""} />
            {alphaCooldownMs > 0 ? formatPokeMmoCountdown(alphaCooldownMs) : "Refresh"}
          </button>
        </header>
        <small>Last checked on this computer: {formatCheckedAt(alphaFeed.checkedAt)}</small>
      </article>

      

      {standalone && <article className="overlay-event-alert-filters vision-swarm-filter">
        <header>
          <Bell size={16} aria-hidden="true" />
          <span><strong>Visible swarm tiers</strong>
            <small>Choose shiny tiers for the overlay, popups and catch list. Unranked swarms stay visible. Sound alerts are separate.</small>
          </span>
        </header>
        <div className="overlay-event-alert-tier-grid" role="group" aria-label="Visible swarm tiers">
          {[0,1,2,3,4,5,6,7].map(tier => {
            const hidden = state.overlay.hiddenSwarmTiers;
            const visible = !hidden.includes(tier);
            return <button type="button" key={tier} aria-pressed={visible} className={visible ? "is-active" : ""}
              onClick={() => onUpdateOverlay({hiddenSwarmTiers: visible ? [...hidden, tier] : hidden.filter(t => t !== tier)})}>
              Tier {tier}
            </button>;
          })}
        </div>

      </article>}

      {standalone && <article className="overlay-event-alert-filters vision-popups">
        <header>
          <Bell size={16} aria-hidden="true" />
          <span><strong>On-screen popups</strong>
            <small>Show new arrivals over the game. Tracking and sound alerts work independently.</small>
          </span>
        </header>
        <div className="overlay-event-alert-kind-grid">
          {(["alphaPopup","swarmPopup"] as const).map(key=>
            <label className="toggle-row" key={key}>
              <input type="checkbox" checked={state.overlay[key]} onChange={event=>onUpdateOverlay({[key]:event.target.checked})}/>
              <span>{key==="alphaPopup"?"Alpha popups":"Swarm popups"}</span>
            </label>
          )}
        </div>
        {!state.overlay.interfaceEffects && <small>Popups are paused while interface effects are off.</small>}
      </article>}

      <article className="overlay-event-alert-filters">
        <header>
          <Bell size={16} aria-hidden="true" />
          <span>
            <strong>Live event alert filters</strong>
            <small>Filter alert sounds only. Alpha, Swarm, and Roamer cards always remain visible.</small>
          </span>
        </header>

        <label className="toggle-row overlay-event-alert-master">
          <input
            type="checkbox"
            checked={state.overlay.alphaAlertEnabled}
            onChange={(event) => onUpdateOverlay({ alphaAlertEnabled: event.target.checked })}
          />
          <span>Play live event alerts</span>
        </label>

        <fieldset>
          <legend>Alert sources</legend>
          <div className="overlay-event-alert-kind-grid">
            {alertKindOptions.map(({ kind, label }) => (
              <label className="toggle-row" key={kind}>
                <input
                  type="checkbox"
                  checked={state.overlay.eventAlertKinds.includes(kind)}
                  onChange={() => toggleAlertKind(kind)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Shiny tiers</legend>
          {!standalone && <label className="toggle-row overlay-event-alert-all-tiers">
            <input
              type="checkbox"
              checked={state.overlay.eventAlertAllTiers}
              onChange={(event) => onUpdateOverlay({ eventAlertAllTiers: event.target.checked })}
            />
            <span>All tiers</span>
          </label>}
          <div className="overlay-event-alert-tier-grid" aria-label="Alert shiny tiers">
            {availableAlertTiers.map((tier) => (
              <button
                type="button"
                key={tier}
                className={(standalone && state.overlay.eventAlertAllTiers) || state.overlay.eventAlertTiers.includes(tier) ? "is-active" : ""}
                aria-pressed={(standalone && state.overlay.eventAlertAllTiers) || state.overlay.eventAlertTiers.includes(tier)}
                disabled={!standalone && state.overlay.eventAlertAllTiers}
                onClick={() => toggleAlertTier(tier)}
              >
                Tier {tier}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Always alert for specific Pokémon</legend>
          <small>Alerts apply to selected tiers and to any Pokémon listed here.</small>
          <div className="overlay-event-alert-pokemon-add">
            <label>
              <Search size={14} aria-hidden="true" />
              <input
                list="event-alert-pokemon-catalog"
                value={alertPokemonQuery}
                placeholder="Search Pokémon"
                aria-label="Search Pokémon to always alert"
                onChange={(event) => setAlertPokemonQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addAlertPokemon();
                  }
                }}
              />
              <datalist id="event-alert-pokemon-catalog">
                {pokemonCatalog.map((pokemon) => <option value={pokemon.name} key={pokemon.name} />)}
              </datalist>
            </label>
            <button type="button" onClick={addAlertPokemon} disabled={!selectedAlertPokemon}>
              <Plus size={14} aria-hidden="true" /> Add
            </button>
          </div>
          <div className="overlay-event-alert-pokemon-list" aria-label="Pokémon alert allow-list">
            {state.overlay.eventAlertPokemonNames.map((name) => (
              <span key={name}>
                {name}
                <button
                  type="button"
                  aria-label={`Remove ${name} from alert list`}
                  onClick={() => onUpdateOverlay({
                    eventAlertPokemonNames: state.overlay.eventAlertPokemonNames.filter((entry) => entry !== name),
                  })}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              </span>
            ))}
            {!state.overlay.eventAlertPokemonNames.length ? <small>No specific Pokémon added.</small> : null}
          </div>
        </fieldset>

        {!state.overlay.eventAlertAllTiers && !state.overlay.eventAlertTiers.length && !state.overlay.eventAlertPokemonNames.length ? (
          <small className="overlay-event-alert-empty">No Pokémon currently pass this alert filter.</small>
        ) : null}
      </article>

      

      <article className="overlay-shiny-settings">
        <header><Sparkles size={15} aria-hidden="true" /><span><strong>Sprites and Alpha box</strong><small>Each tracker can switch independently, and the active Alpha glow can be disabled.</small></span></header>
        <div>
          {shinyOptions.map((option) => (
            <label className="toggle-row" key={option.key}>
              <input
                type="checkbox"
                checked={state.overlay[option.key]}
                onChange={(event) => onUpdateOverlay({ [option.key]: event.target.checked })}
              />
              <span>{option.label}</span>
            </label>
          ))}
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={state.overlay.alphaBoxGlowEnabled}
              onChange={(event) => onUpdateOverlay({ alphaBoxGlowEnabled: event.target.checked })}
            />
            <span>Active Alpha box glow</span>
          </label>
        </div>
      </article>
      {standalone ? <PersonalNtfySettings /> : <AlphapediaNtfySettings compact />}
    </section>
  );
}
