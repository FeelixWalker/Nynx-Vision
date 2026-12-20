import { VisionWallpaper } from "./VisionWallpaper";
declare const __VISION_EYE_TEST__:boolean;
import visionLayoutDefaults from "../../electron/visionLayoutDefaults.json";
import { TierParticleSettings } from "../components/TierParticleSettings";
import { normalizePremiumVfx } from "../vfx/settings";
import { pokemonVfxEffect, vfxTypeForEffect } from '../vfx/catalog';
import { findVisionSettings } from './settingsSearch';
import { ColorInput } from "../components/ColorInput";
import { OverlayButtonSettings } from "./OverlayButtonSettings";
import { normalizeButtonColors, normalizeButtonScale } from "./buttonAppearance";
import { EffectsSettings } from "../components/EffectsSettings";
import { normalizeVisualEffects, normalizeEffectPresets } from "../utils/visualEffects";
import { InterfacePresetPicker } from "../components/InterfacePresetPicker";
import { InterfaceColors } from "../components/InterfaceColors";
import { visionPreset, EMPTY_INTERFACE_COLORS, getInterfacePreset, isOriginalInterfacePreset, normalizeInterfaceColors, normalizeInterfacePreset } from "../utils/interfacePresets";
import {
  ArrowDown,
  ArrowUp,
  Download,
  Frame,
  Layers3,
  Palette,
  RotateCcw,
  Search,
  Sparkles,
  Type,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  DEFAULT_EVENT_TIER_PARTICLES,
  DEFAULT_EVENT_TYPE_PARTICLES,
  ACTIVE_EVENT_PARTICLE_EFFECT_OPTIONS as EVENT_PARTICLE_EFFECT_OPTIONS,
  getActiveEventParticleEffect,
  EVENT_POKEMON_TYPES,
  EventTierParticles,
  normalizeEventPokemonParticleSettings,
  normalizeEventTier,
  normalizeEventTierParticleSettings,
  normalizeEventTypeParticleSettings,
  type EventParticleEffect,
  type EventPokemonParticleSetting,
} from "../components/EventTierParticles";
import type { PokemonRecord } from "../types";
import { mainAppAppearanceChanges } from "../utils/mainAppAppearance";
import { isStandaloneVision } from "./personalNtfy";
import { loadPokemonSeedRecords } from "../utils/pokemonDataLoader";
import type {
  OverlayHudLayoutMode,
  OverlayHudView,
  OverlayTopButton,
  SupplyOverlayState,
  SupplyTheme,
} from "./types";

type AppearanceSection = "wallpaper" | "styles" | "effects" | "overlay" | "settings" | "text" | "tiers" | "particles" | "pokemon" | "layout";

const THEME_OPTIONS: Array<{ value: SupplyTheme; label: string }> = [
  { value: "violet", label: "Violet Neon" }, { value: "blue", label: "Blue Pulse" },
  { value: "clean", label: "Clean Steel" }, { value: "emerald", label: "Emerald Grid" },
  { value: "ember", label: "Ember Core" }, { value: "gold", label: "Gold Signal" },
  { value: "rose", label: "Rose Quartz" }, { value: "frost", label: "Frost Glass" },
  { value: "obsidian", label: "Obsidian" }, { value: "toxic", label: "Toxic Pulse" },
];

const LAYOUT_OPTIONS: Array<{ value: OverlayHudLayoutMode; label: string }> = [
  { value: "auto", label: "Adaptive" }, { value: "grid", label: "Grid" },
  { value: "stack", label: "Stack" }, { value: "spotlight", label: "Spotlight" },
  { value: "sidebar", label: "Sidebar" }, { value: "ribbon", label: "Ribbon" },
];
const PANEL_ORDER: OverlayHudView[] = ["alpha", "swarms", "roamers"];
const TOP_BUTTON_ORDER: OverlayTopButton[] = ["sprite", "items", "alpha", "swarms", "roamers", "hazards", "screenshot", "lock"];
const TITLEBAR_DEFAULTS = visionLayoutDefaults.visibleTopButtons as OverlayTopButton[];
const TOP_BUTTON_LABELS: Record<OverlayTopButton, string> = {
  sprite: "2D / 3D", items: "Item Tracker", alpha: "Alpha", swarms: "Swarms", roamers: "Roamers",
  hazards: "Hazards", screenshot: "Screenshot", lock: "Lock HUD",
};

const isColor = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
const colorOrEmpty = (value: unknown) => isColor(value) ? value : "";

function ColorSetting({ label, value, fallback, onChange }: { label: string; value: string; fallback: string; onChange: (value: string) => void }) {
  return (
    <label className="appearance-color-setting">
      <span>{label}</span>
      <span className="overlay-color-control">
        <ColorInput value={value || fallback} onValueChange={(color) => onChange(color)} />
        <button type="button" onClick={() => onChange("")}>Default</button>
      </span>
    </label>
  );
}

function PokemonOverrides({ state, onUpdateOverlay }: { state: SupplyOverlayState; onUpdateOverlay: (changes: Partial<SupplyOverlayState["overlay"]>) => void }) {
  const [records, setRecords] = useState<PokemonRecord[]>([]);
  const [query, setQuery] = useState("");
  const [selectedName, setSelectedName] = useState("");

  useEffect(() => {
    let active = true;
    void loadPokemonSeedRecords().then((next) => { if (active) setRecords(next); }).catch(()=>{if(active)setRecords([]);});
    return () => { active = false; };
  }, []);

  const matches = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    if (!needle) return [];
    return records.filter((record) => record.name.toLocaleLowerCase().includes(needle)).slice(0, 10);
  }, [query, records]);
  const selected = state.overlay.eventPokemonParticles.find((entry) => entry.pokemon.toLocaleLowerCase() === selectedName.toLocaleLowerCase());
  const selectedTypes = records.find(record => record.name.toLocaleLowerCase() === selectedName.toLocaleLowerCase())?.types;

  const selectPokemon = (record: PokemonRecord) => {
    setQuery(record.name);
    setSelectedName(record.name);
    if (state.overlay.eventPokemonParticles.some((entry) => entry.pokemon.toLocaleLowerCase() === record.name.toLocaleLowerCase())) return;
    const tier = normalizeEventTier(record.shinyTier) ?? 0;
    const fallback = state.overlay.eventTierParticles.find((entry) => entry.tier === tier) ?? DEFAULT_EVENT_TIER_PARTICLES[tier];
    onUpdateOverlay({
      eventPokemonParticles: [...state.overlay.eventPokemonParticles, {
        pokemon: record.name, enabled: true, tier, effect: pokemonVfxEffect(fallback.effect, record.types) as EventParticleEffect, color: fallback.color,
        textColor: fallback.textColor, boxColor: fallback.boxColor,
      }],
    });
  };
  const updateSelected = (changes: Partial<EventPokemonParticleSetting>) => {
    if (!selected) return;
    onUpdateOverlay({ eventPokemonParticles: state.overlay.eventPokemonParticles.map((entry) => entry.pokemon === selected.pokemon ? { ...entry, ...changes, pokemon: entry.pokemon } : entry) });
  };

  return (
    <section className="overlay-pokemon-override-settings">
      <header><strong>Per-Pokemon styling</strong><small>Customize colors and speed. Elemental effects always match the Pokémon’s types.</small></header>
      <label className="overlay-pokemon-override-search">
        <span>Find Pokemon</span>
        <span><Search size={14} /><input value={query} onChange={(event) => { setQuery(event.target.value); if (event.target.value !== selectedName) setSelectedName(""); }} placeholder="Search by name" /></span>
      </label>
      {matches.length && query !== selectedName ? <div className="overlay-pokemon-override-results">
        {matches.map((record) => <button type="button" key={record.id} onClick={() => selectPokemon(record)}><strong>{record.name}</strong><small>Tier {normalizeEventTier(record.shinyTier) ?? 0}</small></button>)}
      </div> : null}
      {selected ? <div className="overlay-pokemon-override-editor">
        <header><strong>{selected.pokemon}</strong><button type="button" onClick={() => { onUpdateOverlay({ eventPokemonParticles: state.overlay.eventPokemonParticles.filter((entry) => entry.pokemon !== selected.pokemon) }); setSelectedName(""); setQuery(""); }}>Remove override</button></header>
        <label className="toggle-row"><input type="checkbox" checked={selected.enabled} onChange={(event) => updateSelected({ enabled: event.target.checked })} /><span>Use custom style</span></label>
        <label><span>Tier</span><select value={selected.tier} onChange={(event) => updateSelected({ tier: Number(event.target.value) })}>{DEFAULT_EVENT_TIER_PARTICLES.map((entry) => <option key={entry.tier} value={entry.tier}>Tier {entry.tier}</option>)}</select></label>
        <label><span>Particle type (automatic)</span><select disabled value={pokemonVfxEffect(getActiveEventParticleEffect(selected.effect), selectedTypes)}>{EVENT_PARTICLE_EFFECT_OPTIONS.filter(option => selectedTypes?.some(type => type === vfxTypeForEffect(option.value))).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        <div className="overlay-pokemon-override-colors">
          <label><span>Particle color</span><small>{selectedTypes?.join(" / ") || "Awaiting type data"} · primary first</small></label>
          <label><span>Tier text</span><ColorInput value={selected.textColor} onValueChange={(color) => updateSelected({ textColor: color })} /></label>
          <label><span>Tier box</span><ColorInput value={selected.boxColor} onValueChange={(color) => updateSelected({ boxColor: color })} /></label>
        </div>
        <span className="overlay-pokemon-override-preview" style={{ "--event-tier-text-color": selected.textColor, "--event-tier-box-color": selected.boxColor } as CSSProperties}><EventTierParticles pokemonName={selected.pokemon} pokemonTypes={selectedTypes} tier={selected.tier} effect={selected.effect} color={selected.color} speed={state.overlay.eventTierParticles.find((entry) => entry.tier === selected.tier)?.speed} /><b>Tier {selected.tier}</b><strong>{selected.pokemon}</strong></span>
      </div> : <p className="overlay-pokemon-override-empty">Choose a Pokemon to create or edit its style.</p>}
      {state.overlay.eventPokemonParticles.length ? <div className="overlay-pokemon-override-chips">{state.overlay.eventPokemonParticles.map((entry) => <button type="button" key={entry.pokemon} className={selectedName === entry.pokemon ? "is-active" : ""} onClick={() => { setSelectedName(entry.pokemon); setQuery(entry.pokemon); }}>{entry.pokemon}<small>T{entry.tier}</small></button>)}</div> : null}
    </section>
  );
}

export function AdvancedAppearanceSettings({ state, onUpdateOverlay: saveOverlay, onUpdateWallpaper, onNotice, search = "", searchVisit }: {
  search?: string;
  searchVisit?: number;
  state: SupplyOverlayState;
  onUpdateOverlay: (changes: Partial<SupplyOverlayState["overlay"]>) => void;
  onUpdateWallpaper: (file: File | undefined) => Promise<void>;
  onNotice: (message: string) => void;
}) {
  const [section, setSection] = useState<AppearanceSection>("styles");
  const palette = getInterfacePreset(state.overlay.visualStyle);
  useEffect(() => {
    if (!search.trim()) return;
    const indexed=findVisionSettings(search,isStandaloneVision()).find(entry=>entry.panel==='appearance');
    if(indexed && 'section' in indexed) {setSection(indexed.section);return;}
    if (/interactive|cursor|magnetic|ripple|shockwave|quality|performance|tilt|parallax|density|reduced.motion/i.test(search)) { setSection("effects"); return; }
    const terms: Array<[AppearanceSection, string]> = [["layout", "button buttons size scaling scale color colors layout opacity panel order"], ["particles", "tier particles effect speed animation"], ["tiers", "tier box glow color"], ["text", "text font size heading"], ["pokemon", "pokemon override"], ["settings", "settings color"], ["overlay", "color wallpaper background brightness blur"], ["styles", "style theme"]];
    const match = terms.find(([, words]) => search.trim().toLowerCase().split(/\s+/).every(word => words.includes(word)));
    if (match) setSection(match[0]);
  }, [search, searchVisit]);
  const importInputRef = useRef<HTMLInputElement>(null);
  const onUpdateOverlay = (changes: Partial<SupplyOverlayState["overlay"]>) => {
    const layoutOnly = ["eyeMotion", "opacity", "scale", "buttonScale", "buttonColors", "panelBlur", "panelOpacity", "hudPanelOrder", "hudLayoutMode", "visibleTopButtons"];
    saveOverlay({ ...(changes.matchMainApp === undefined && Object.keys(changes).some(key => !layoutOnly.includes(key)) ? { matchMainApp: false } : {}), ...changes });
  };
  const updateTier = (tier: number, changes: Partial<SupplyOverlayState["overlay"]["eventTierParticles"][number]>) => onUpdateOverlay({ eventTierParticles: state.overlay.eventTierParticles.map((entry) => entry.tier === tier ? { ...entry, ...changes, tier } : entry) });
  const updateType = (type: SupplyOverlayState["overlay"]["eventTypeParticles"][number]["type"], changes: Partial<SupplyOverlayState["overlay"]["eventTypeParticles"][number]>) => onUpdateOverlay({ eventTypeParticles: state.overlay.eventTypeParticles.map((entry) => entry.type === type ? { ...entry, ...changes, type } : entry) });
  const movePanel = (view: OverlayHudView, direction: -1 | 1) => {
    const next = [...state.overlay.hudPanelOrder];
    const index = next.indexOf(view);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onUpdateOverlay({ hudPanelOrder: next });
  };
  const exportProfile = () => {
    const keys: Array<keyof SupplyOverlayState["overlay"]> = [
      "buttonScale", "buttonColors",
      "visualStyle", "interfaceColors", "interfaceEffects", "eyeMotion", "transparentBackground", "wallpaperDim", "visualEffects", "effectPresets", "theme", "accentColor", "borderColor", "panelColor", "settingsAccentColor", "settingsPanelColor",
      "textColor", "headingTextColor", "mutedTextColor", "valueTextColor", "alphaHeadingColor", "swarmHeadingColor",
      "roamerHeadingColor", "itemHeadingColor", "alphaBoxColor", "shinyAlphaBoxColor",
      "alphaTierEffectsEnabled", "alphaBoxGlowEnabled", "eventTierParticles", "eventTypeParticles", "eventPokemonParticles", "premiumVfx", "shinyAlphaSprites",
    ];
    const settings = Object.fromEntries(keys.map((key) => [key, state.overlay[key]]));
    const url = URL.createObjectURL(new Blob([JSON.stringify({ schema: "pokemmo-dex-overlay-style", version: 1, settings }, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "nynx-vision-style.json"; anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    onNotice("NYNX VISION style exported.");
  };
  const importProfile = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > 12 * 1024 * 1024) throw new Error('Style exceeds 12 MB.');
      const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
      if (parsed?.schema !== 'pokemmo-dex-overlay-style' || parsed.version !== 1 || !parsed.settings || typeof parsed.settings !== 'object' || Array.isArray(parsed.settings) || !('visualStyle' in parsed.settings) || !('interfaceColors' in parsed.settings)) throw new Error('Unsupported Vision style.');
      if (!window.confirm('Import this NYNX VISION style? Current appearance will change; settings history can undo it.')) return;
      const source = ((parsed.settings && typeof parsed.settings === "object") ? parsed.settings : parsed) as Partial<SupplyOverlayState["overlay"]>;
      if (typeof source.visualStyle !== 'string' || normalizeInterfacePreset(source.visualStyle) !== source.visualStyle || !source.interfaceColors || Array.isArray(source.interfaceColors) || Object.values(source.interfaceColors).some(value=>typeof value !== 'string' || value !== '' && !isColor(value))) throw new Error('Invalid style settings.');
      const visualStyle = source.visualStyle ? (isStandaloneVision() ? visionPreset : normalizeInterfacePreset)(source.visualStyle) : state.overlay.visualStyle;
      const theme = THEME_OPTIONS.some((option) => option.value === source.theme) ? source.theme : state.overlay.theme;
      onUpdateOverlay({
        visualStyle, theme,
        interfaceColors: normalizeInterfaceColors(source.interfaceColors),
        buttonScale: normalizeButtonScale(source.buttonScale),
        buttonColors: normalizeButtonColors(source.buttonColors),
        eyeMotion: source.eyeMotion !== false,
        transparentBackground: source.transparentBackground === true,
        wallpaperDim: typeof source.wallpaperDim==="number" ? Math.max(0,Math.min(100,source.wallpaperDim)) : state.overlay.wallpaperDim,
        interfaceEffects: source.interfaceEffects !== false,
        visualEffects: normalizeVisualEffects(source.visualEffects),
        effectPresets: normalizeEffectPresets(source.effectPresets),
        accentColor: colorOrEmpty(source.accentColor), borderColor: colorOrEmpty(source.borderColor), panelColor: colorOrEmpty(source.panelColor),
        settingsAccentColor: colorOrEmpty(source.settingsAccentColor), settingsPanelColor: colorOrEmpty(source.settingsPanelColor),
        textColor: colorOrEmpty(source.textColor), headingTextColor: colorOrEmpty(source.headingTextColor), mutedTextColor: colorOrEmpty(source.mutedTextColor), valueTextColor: colorOrEmpty(source.valueTextColor),
        alphaHeadingColor: colorOrEmpty(source.alphaHeadingColor), swarmHeadingColor: colorOrEmpty(source.swarmHeadingColor),  roamerHeadingColor: colorOrEmpty(source.roamerHeadingColor), itemHeadingColor: colorOrEmpty(source.itemHeadingColor),
        alphaBoxColor: colorOrEmpty(source.alphaBoxColor), shinyAlphaBoxColor: colorOrEmpty(source.shinyAlphaBoxColor),
        alphaTierEffectsEnabled: source.alphaTierEffectsEnabled !== false,
        alphaBoxGlowEnabled: source.alphaBoxGlowEnabled !== false,
        eventTierParticles: normalizeEventTierParticleSettings(source.eventTierParticles),
        eventTypeParticles: normalizeEventTypeParticleSettings(source.eventTypeParticles),
        eventPokemonParticles: normalizeEventPokemonParticleSettings(source.eventPokemonParticles),
        premiumVfx: source.premiumVfx ? normalizePremiumVfx(source.premiumVfx) : state.overlay.premiumVfx,
        shinyAlphaSprites: Boolean(source.shinyAlphaSprites),
      });
      onNotice("Overlay and Alpha style imported.");
    } catch {
      onNotice("That style file is not valid.");
    }
  };

  const tabs: Array<{ id: AppearanceSection; label: string }> = [
    { id: "styles", label: "Styles" }, {id:"wallpaper",label:"Wallpaper"}, { id: "effects", label: "Interactive effects" }, { id: "overlay", label: "Overlay colors" }, { id: "settings", label: "Settings colors" },
    { id: "text", label: "Text" }, { id: "tiers", label: "Tiers" }, { id: "particles", label: "Particles" },
    { id: "pokemon", label: "Pokémon" }, { id: "layout", label: isStandaloneVision() ? "Buttons" : "Layout" },
  ];

  return (
    <section className="overlay-panel appearance-settings is-organized" aria-label="Appearance settings">
      {!isStandaloneVision() && <label className="interface-effects-toggle"><input type="checkbox" checked={state.overlay.matchMainApp} onChange={event => {
        const matchMainApp = event.target.checked;
        try { onUpdateOverlay({ ...(matchMainApp ? mainAppAppearanceChanges(localStorage) : {}), matchMainApp }); }
        catch { onNotice("Could not read Main App settings."); }
      }} />Match Main App automatically</label>}
      <nav className="appearance-subtabs" aria-label="Display setting sections">{tabs.map((tab) => <button type="button" key={tab.id} aria-current={section === tab.id ? "page" : undefined} className={section === tab.id ? "is-active" : ""} onClick={event => {setSection(tab.id); event.currentTarget.closest("[data-console] .manager-settings-content")?.scrollTo({top:0});}}>{tab.label}</button>)}</nav>

      {section === "effects" ? <EffectsSettings scope="NYNX VISION" value={state.overlay.visualEffects} presets={state.overlay.effectPresets} onChange={visualEffects => onUpdateOverlay({ visualEffects })} onPresetsChange={effectPresets => onUpdateOverlay({ effectPresets })} /> : null}
      {section === "styles" ? <section className="appearance-section appearance-style-section">
        <header><Palette size={17} /><span><strong>NYNX VISION style preset</strong></span></header>
        <InterfacePresetPicker scope="NYNX VISION" standalone={isStandaloneVision()} transparentBackground={state.overlay.transparentBackground} eyeMotion={state.overlay.eyeMotion && !state.overlay.wallpaperImage} value={state.overlay.visualStyle} colors={state.overlay.interfaceColors} effects={state.overlay.interfaceEffects} onChange={(visualStyle,keepColors) => onUpdateOverlay({ matchMainApp: false, visualStyle, ...(visualStyle.startsWith("iris-") && !state.overlay.visualStyle.startsWith("iris-") ? { interfaceEffects: true } : {}), ...(!keepColors ? { interfaceColors: { ...EMPTY_INTERFACE_COLORS }, buttonColors: {}, visualEffects: { ...state.overlay.visualEffects, particleColor: "", glowColor: "" }, alphaBoxColor: "", shinyAlphaBoxColor: "", accentColor: "", borderColor: "", panelColor: "", settingsAccentColor: "", settingsPanelColor: "", textColor: "", headingTextColor: "", mutedTextColor: "", valueTextColor: "", alphaHeadingColor: "", swarmHeadingColor: "",  roamerHeadingColor: "", itemHeadingColor: "" } : {}) })} />
        {!isOriginalInterfacePreset(state.overlay.visualStyle) && <InterfaceColors scope="NYNX VISION" preset={state.overlay.visualStyle} colors={state.overlay.interfaceColors} effects={state.overlay.interfaceEffects} onEffectsChange={interfaceEffects => onUpdateOverlay({ interfaceEffects })} onChange={interfaceColors => onUpdateOverlay({ interfaceColors })} />}
        <div className="overlay-profile-actions">
          <button type="button" onClick={exportProfile}><Download size={15} /> Export NYNX VISION style</button>
          <button type="button" onClick={() => importInputRef.current?.click()}><Upload size={15} /> Import style</button>
          <input ref={importInputRef} hidden type="file" accept="application/json,.json" onChange={(event) => { void importProfile(event.target.files?.[0]); event.currentTarget.value = ""; }} />
        </div>
      </section> : null}

      {isStandaloneVision() && (section === "styles" || section === "wallpaper") && <label className="vision-eye-toggle">
        <input type="checkbox" aria-label="Transparent background" checked={state.overlay.transparentBackground} onChange={e=>onUpdateOverlay({transparentBackground:e.target.checked})}/>
        Transparent background
        <small>Keep controls, sprites and text. Your wallpaper stays saved.</small>
      </label>}
      {(section === "styles" || section === "wallpaper") && <label className="vision-eye-toggle">
        <input type="checkbox" aria-label="Eye movement" checked={state.overlay.eyeMotion} onChange={e=>onUpdateOverlay({eyeMotion:e.target.checked})}/>
        Eye movement
        <small>{state.overlay.transparentBackground ? "Paused while transparent" : state.overlay.wallpaperImage ? "Paused while wallpaper is active" : !state.overlay.interfaceEffects ? "Paused while effects are off" : "Gaze and blinking"}</small>
      </label>}
      {section === "wallpaper" && <section className="appearance-section wallpaper-page">
        <header><Frame size={17}/><span><strong>Overlay wallpaper</strong><small>PNG, JPG, WebP or animated GIF</small></span></header>
        {state.overlay.wallpaperImage && <VisionWallpaper key={state.overlay.wallpaperImage} overlay={state.overlay} preview/>}
        <div className="overlay-wallpaper-settings">
          <label className="appearance-file-field">
            <span>HUD wallpaper</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(event) => {
                void onUpdateWallpaper(event.target.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
            <small>{state.overlay.wallpaperImage ? state.overlay.transparentBackground ? "Wallpaper saved. Turn off Transparent background to show it." : "Custom wallpaper active" : "No custom wallpaper selected"}</small>
          </label>
          <label>
            <span>Wallpaper fit</span>
            <select
              value={state.overlay.wallpaperFit}
              onChange={(event) => onUpdateOverlay({
                wallpaperFit: event.target.value === "contain" || event.target.value === "stretch"
                  ? event.target.value
                  : "cover",
              })}
            >
              <option value="cover">Fill HUD</option>
              <option value="contain">Fit inside HUD</option>
              <option value="stretch">Stretch to HUD</option>
            </select>
          </label>
          {typeof __VISION_EYE_TEST__ !== "undefined" && __VISION_EYE_TEST__ && <label>
            <span>Dim wallpaper · {state.overlay.wallpaperDim}%</span>
            <small>0% keeps the original brightness. 100% covers the wallpaper in black.</small>
            <input type="range" aria-label="Dim wallpaper" min="0" max="100" value={state.overlay.wallpaperDim}
              onChange={event=>onUpdateOverlay({wallpaperDim:Number(event.target.value)})}/>
          </label>}
          <button
            type="button"
            className="appearance-wallpaper-remove"
            disabled={!state.overlay.wallpaperImage}
            onClick={() => {
              onUpdateOverlay({ wallpaperImage: "", wallpaperFit: "cover", wallpaperDim:55 });
              onNotice("Wallpaper removed.");
            }}
          >
            <RotateCcw size={16} aria-hidden="true" /> Reset wallpaper
          </button>
        </div>
      </section>}

      {section === "overlay" ? <section className="appearance-section">
        <header><Frame size={17} /><span><strong>Frame and panels</strong><small>Change heading colors under Text.</small></span></header>
        <ColorSetting label="Main frame color" value={state.overlay.accentColor} fallback={palette.accent} onChange={(accentColor) => onUpdateOverlay({ accentColor })} />
        <ColorSetting label="Main frame border" value={state.overlay.borderColor} fallback={palette.accent} onChange={(borderColor) => onUpdateOverlay({ borderColor })} />
        <ColorSetting label="HUD panel background" value={state.overlay.panelColor} fallback={palette.panel} onChange={(panelColor) => onUpdateOverlay({ panelColor })} />
        <label><span>Overlay opacity: {state.overlay.opacity}%</span><input aria-label="Overlay opacity" type="range" min={25} max={100} value={state.overlay.opacity} onChange={(event) => onUpdateOverlay({ opacity: Number(event.target.value) })} /></label>
        <label><span>Glow: {state.overlay.glow}%</span><input type="range" min={0} max={200} value={state.overlay.glow} onChange={(event) => onUpdateOverlay({ glow: Number(event.target.value) })} /></label>
        <label><span>Brightness: {state.overlay.brightness}%</span><input type="range" min={60} max={140} value={state.overlay.brightness} onChange={(event) => onUpdateOverlay({ brightness: Number(event.target.value) })} /></label>
        <label><span>Panel opacity: {state.overlay.panelOpacity}%</span><input aria-label="Overlay panel opacity" type="range" min={0} max={100} value={state.overlay.panelOpacity} onChange={(event) => onUpdateOverlay({ panelOpacity: Number(event.target.value) })} /></label>
        <label title="0 clears panel backgrounds. Blur affects the overlay wallpaper, not other desktop windows."><span>Panel blur: {state.overlay.panelBlur}px</span><input aria-label="Overlay panel blur" type="range" min={0} max={28} value={state.overlay.panelBlur} onChange={(event) => onUpdateOverlay({ panelBlur: Number(event.target.value) })} /></label>
      </section> : null}

      {section === "settings" ? <section className="appearance-section">
        <header><Layers3 size={17} /><span><strong>Settings window colors</strong><small>Customize this window independently of your overlay.</small></span></header>
        <ColorSetting label="Settings accent" value={state.overlay.settingsAccentColor} fallback={palette.accent} onChange={(settingsAccentColor) => onUpdateOverlay({ settingsAccentColor })} />
        <ColorSetting label="Settings panel background" value={state.overlay.settingsPanelColor} fallback={palette.panel} onChange={(settingsPanelColor) => onUpdateOverlay({ settingsPanelColor })} />
      </section> : null}

      {section === "text" && isStandaloneVision() ? <section className="appearance-section vision-typography">
        <header><Type size={17}/><span><strong>Tracker text</strong><small>Colors update on the overlay as you choose them. Default restores the theme color.</small></span></header>
        <label><span>Tracker text size · {state.overlay.textScale}%</span>
          <input aria-label="Tracker text size" type="range" min={80} max={150} value={state.overlay.textScale} onChange={e=>onUpdateOverlay({textScale:Number(e.target.value)})}/>
          <small>Smaller windows limit text size to keep names and timers visible.</small>
        </label>
        <div className="vision-text-sample" aria-label="Example swarm">
          <b style={{color:state.overlay.swarmHeadingColor || state.overlay.headingTextColor || "#68baff"}}>SWARMS</b>
          <strong style={{color:state.overlay.valueTextColor || state.overlay.textColor || "#f5f8ff"}}>Feebas</strong>
          <em style={{color:state.overlay.alphaHeadingColor || "#8cebd7"}}>08:24</em>
          <small style={{color:state.overlay.mutedTextColor || "#c7d1e4"}}>Hoenn / Route 119</small>
        </div>
        <h3>Pokémon and locations</h3>
        <ColorSetting label="Pokémon names" value={state.overlay.valueTextColor} fallback={state.overlay.textColor || "#f5f8ff"} onChange={valueTextColor=>onUpdateOverlay({valueTextColor})}/>
        <ColorSetting label="Regions and routes" value={state.overlay.mutedTextColor} fallback="#c7d1e4" onChange={mutedTextColor=>onUpdateOverlay({mutedTextColor})}/>
        <ColorSetting label="Alpha and Swarm countdowns" value={state.overlay.alphaHeadingColor} fallback="#8cebd7" onChange={alphaHeadingColor=>onUpdateOverlay({alphaHeadingColor})}/>
        <h3>Panel titles and tools</h3>
        <ColorSetting label="Swarms title" value={state.overlay.swarmHeadingColor} fallback={state.overlay.headingTextColor || "#68baff"} onChange={swarmHeadingColor=>onUpdateOverlay({swarmHeadingColor})}/>
        <ColorSetting label="Roamers title" value={state.overlay.roamerHeadingColor} fallback={state.overlay.headingTextColor || "#ffa55b"} onChange={roamerHeadingColor=>onUpdateOverlay({roamerHeadingColor})}/>
        <ColorSetting label="Item tracker title" value={state.overlay.itemHeadingColor} fallback={state.overlay.headingTextColor || palette.accent} onChange={itemHeadingColor=>onUpdateOverlay({itemHeadingColor})}/>
        <ColorSetting label="Default panel titles" value={state.overlay.headingTextColor} fallback={palette.accent} onChange={headingTextColor=>onUpdateOverlay({headingTextColor})}/>
        <ColorSetting label="Tool text and default names" value={state.overlay.textColor} fallback="#f5f8ff" onChange={textColor=>onUpdateOverlay({textColor})}/>
      </section> : section === "text" ? <section className="appearance-section">
        <header><Type size={17} /><span><strong>Text colors and size</strong><small>Target general text or individual tracker titles.</small></span></header>
        <ColorSetting label="Main text" value={state.overlay.textColor} fallback={palette.text} onChange={(textColor) => onUpdateOverlay({ textColor })} />
        <ColorSetting label="General headings" value={state.overlay.headingTextColor} fallback={palette.accent} onChange={(headingTextColor) => onUpdateOverlay({ headingTextColor })} />
        <ColorSetting label="Secondary text" value={state.overlay.mutedTextColor} fallback={palette.muted} onChange={(mutedTextColor) => onUpdateOverlay({ mutedTextColor })} />
        <ColorSetting label="Names and values" value={state.overlay.valueTextColor} fallback={palette.text} onChange={(valueTextColor) => onUpdateOverlay({ valueTextColor })} />
        <ColorSetting label="Alpha Watch title" value={state.overlay.alphaHeadingColor} fallback="#ff5a79" onChange={(alphaHeadingColor) => onUpdateOverlay({ alphaHeadingColor })} />
        <ColorSetting label="Swarm Watch title" value={state.overlay.swarmHeadingColor} fallback={palette.accent} onChange={(swarmHeadingColor) => onUpdateOverlay({ swarmHeadingColor })} />
        
        <ColorSetting label="Roamer title" value={state.overlay.roamerHeadingColor} fallback={palette.accent} onChange={(roamerHeadingColor) => onUpdateOverlay({ roamerHeadingColor })} />
        <ColorSetting label="Item Tracker title" value={state.overlay.itemHeadingColor} fallback={palette.accent} onChange={(itemHeadingColor) => onUpdateOverlay({ itemHeadingColor })} />
        <label><span>Text size: {state.overlay.textScale}%</span><input type="range" min={80} max={150} value={state.overlay.textScale} onChange={(event) => onUpdateOverlay({ textScale: Number(event.target.value) })} /></label>
      </section> : null}

      {section === "tiers" ? <section className="appearance-section overlay-particle-settings">
        <header><Sparkles size={17} /><span><strong>Tier colors</strong><small>Tier text and boxing are independent from particles.</small></span></header>
        <ColorSetting label="Active Alpha box" value={state.overlay.alphaBoxColor} fallback="#ff5484" onChange={(alphaBoxColor) => onUpdateOverlay({ alphaBoxColor })} />
        <ColorSetting label="Shiny Alpha box" value={state.overlay.shinyAlphaBoxColor} fallback="#ffd84f" onChange={(shinyAlphaBoxColor) => onUpdateOverlay({ shinyAlphaBoxColor })} />
        <div className="overlay-tier-color-list">{state.overlay.eventTierParticles.map((entry) => <div key={entry.tier}><strong>Tier {entry.tier}</strong><label><span>Text</span><ColorInput value={entry.textColor} onValueChange={(color) => updateTier(entry.tier, { textColor: color })} /></label><label><span>Box</span><ColorInput value={entry.boxColor} onValueChange={(color) => updateTier(entry.tier, { boxColor: color })} /></label></div>)}</div>
      </section> : null}

      {section === "particles" ? <section className="appearance-section overlay-particle-settings is-assignment-editor">
        <header><Sparkles size={17} /><span><strong>Particle assignments</strong><small>Choose tier defaults first. Type and individual Pokemon overrides take priority only when enabled.</small></span></header>
        <div className="overlay-particle-master-row">
          <span><strong>Pokémon particles</strong><small>Alpha, Swarm, and Roamer</small></span>
          <label className="toggle-row"><input type="checkbox" aria-label="Pokémon particles" checked={state.overlay.tierParticlesEnabled && state.overlay.alphaTierEffectsEnabled} onChange={(event) => onUpdateOverlay({ matchMainApp: false, tierParticlesEnabled: event.target.checked, alphaTierEffectsEnabled: event.target.checked, premiumVfx: { ...state.overlay.premiumVfx, enabled: true } })} /><span>{state.overlay.tierParticlesEnabled && state.overlay.alphaTierEffectsEnabled ? "Enabled" : "Disabled"}</span></label>
        </div>
        <section className="overlay-particle-assignment-group" aria-label="Tier particle defaults">
          <header><span><strong>Tier defaults</strong><small>Colors, speed and visibility for each Shiny Wars tier.</small></span></header>
          <TierParticleSettings values={state.overlay.eventTierParticles} onChange={eventTierParticles => onUpdateOverlay({ matchMainApp: false, eventTierParticles })} onApplyPremium={() => onUpdateOverlay({ matchMainApp: false, eventTierParticles: DEFAULT_EVENT_TIER_PARTICLES.map(entry => ({ ...entry })), eventTypeParticles: state.overlay.eventTypeParticles.map(entry => ({ ...entry, enabled: false })) })} />
        </section>
        <section className="overlay-particle-assignment-group" aria-label="Pokemon type particle overrides">
          <header><span><strong>Pokemon type overrides</strong><small>Elemental effects match each type. Disable custom colors to use tier colors.</small></span></header>
          <button type="button" onClick={() => onUpdateOverlay({ matchMainApp: false, eventTypeParticles: DEFAULT_EVENT_TYPE_PARTICLES.map(entry => ({ ...entry, enabled: true, effect: getActiveEventParticleEffect(entry.effect) })) })}>Apply type colors</button>
          <div className="overlay-type-particle-grid">{EVENT_POKEMON_TYPES.map((type) => { const entry = state.overlay.eventTypeParticles.find((item) => item.type === type) ?? DEFAULT_EVENT_TYPE_PARTICLES.find((item) => item.type === type)!; return <div className="overlay-type-particle-row" key={type}><label className="toggle-row"><input type="checkbox" checked={entry.enabled} onChange={(event) => updateType(type, { enabled: event.target.checked })} /><span>{type}</span></label><small>{type} effect</small><ColorInput value={entry.color} disabled={!entry.enabled} aria-label={`${type} particle color`} onValueChange={(color) => updateType(type, { color: color })} /></div>; })}</div>
        </section>
      </section> : null}

      {section === "pokemon" ? <PokemonOverrides state={state} onUpdateOverlay={onUpdateOverlay} /> : null}

      {section === "layout" ? <section className="appearance-section appearance-layout-section">
        <header><Layers3 size={17} /><span><strong>{isStandaloneVision() ? "Button colors and visibility" : "Layout and controls"}</strong><small>Settings and Close are permanently pinned.</small></span></header>
        {!isStandaloneVision() && <>
        <label><span>HUD scale: {state.overlay.scale}%</span><input type="range" min={70} max={140} value={state.overlay.scale} onChange={(event) => onUpdateOverlay({ scale: Number(event.target.value) })} /></label>
        <div className="overlay-layout-choice-grid">{LAYOUT_OPTIONS.map((option) => <button type="button" key={option.value} aria-pressed={state.overlay.hudLayoutMode === option.value} className={state.overlay.hudLayoutMode === option.value ? "is-active" : ""} onClick={() => onUpdateOverlay({ hudLayoutMode: option.value })}><strong>{option.label}</strong></button>)}</div>
        <div className="overlay-panel-order-list">{state.overlay.hudPanelOrder.map((view, index) => <div key={view}><span><b>{index + 1}</b>{view}</span><span><button type="button" aria-label={`Move ${view} up`} title="Move panel up" disabled={index === 0} onClick={() => movePanel(view, -1)}><ArrowUp size={16} /></button><button type="button" aria-label={`Move ${view} down`} title="Move panel down" disabled={index === state.overlay.hudPanelOrder.length - 1} onClick={() => movePanel(view, 1)}><ArrowDown size={16} /></button></span></div>)}</div>
        <h3>Overlay buttons</h3>
        </> }
        <OverlayButtonSettings state={state} onUpdateOverlay={onUpdateOverlay} />
        <div className="overlay-top-button-grid"><label className="toggle-row is-pinned"><input type="checkbox" checked disabled /><span>Settings <small>Always visible</small></span></label>{TOP_BUTTON_ORDER.map((button) => <label className="toggle-row" key={button}><input type="checkbox" checked={state.overlay.visibleTopButtons.includes(button)} onChange={(event) => onUpdateOverlay({ visibleTopButtons: TOP_BUTTON_ORDER.filter((entry) => entry === button ? event.target.checked : state.overlay.visibleTopButtons.includes(entry)) })} /><span>{TOP_BUTTON_LABELS[button]}</span></label>)}</div>
        <button type="button" className="appearance-reset-button" onClick={() => { onUpdateOverlay({ buttonScale: visionLayoutDefaults.buttonScale, buttonColors: { ...visionLayoutDefaults.buttonColors }, visualStyle: "nyx", transparentBackground:false, eyeMotion: true, interfaceEffects: true, interfaceColors: { ...EMPTY_INTERFACE_COLORS }, accentColor: "", borderColor: "", panelColor: "", settingsAccentColor: "", settingsPanelColor: "", textColor: "", headingTextColor: "", mutedTextColor: "", valueTextColor: "", alphaHeadingColor: "", swarmHeadingColor: "",  roamerHeadingColor: "", itemHeadingColor: "", textScale: 100, opacity: 100, glow: 25, brightness: 100, panelBlur: visionLayoutDefaults.panelBlur, panelOpacity: visionLayoutDefaults.panelOpacity, alphaTierEffectsEnabled: true, eventTierParticles: DEFAULT_EVENT_TIER_PARTICLES.map((entry) => ({ ...entry })), eventTypeParticles: DEFAULT_EVENT_TYPE_PARTICLES.map((entry) => ({ ...entry })), eventPokemonParticles: [], alphaBoxColor: "", shinyAlphaBoxColor: "", visibleTopButtons: TITLEBAR_DEFAULTS, hudPanelOrder: [...PANEL_ORDER], hudLayoutMode: "stack", wallpaperImage: "", wallpaperFit: "cover", wallpaperDim:55 }); onNotice("Overlay display reset."); }}>Reset display</button>
      </section> : null}
    </section>
  );
}
