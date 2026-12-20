import { useState } from "react";
import { ColorInput } from "./ColorInput";
import { Save, Copy, Trash2, RotateCcw, Play, Pause, LayoutDashboard, BarChart3, Settings2 } from "lucide-react";
import { DEFAULT_VISUAL_EFFECTS, EFFECT_SCHEMA, effectProfile, normalizeVisualEffects, normalizeEffectPresets, type EffectProfile, type SavedEffectPreset, type VisualEffectsSettings } from "../utils/visualEffects";
import { VisualEffectsRoot } from "./VisualEffectsRoot";

export function EffectsSettings({ value, presets, onChange, onPresetsChange, scope }: { value: VisualEffectsSettings; presets: SavedEffectPreset[]; onChange: (value: VisualEffectsSettings) => void; onPresetsChange: (value: SavedEffectPreset[]) => void; scope: string }) {
  const [name, setName] = useState("My effects"), [selected, setSelected] = useState("");
  const [previewTab, setPreviewTab] = useState("Dashboard"), [count, setCount] = useState(24), [paused, setPaused] = useState(false);
  const change = <K extends keyof VisualEffectsSettings>(key: K, item: VisualEffectsSettings[K]) => onChange(normalizeVisualEffects({ ...value, [key]: item }));
  const check = (key: keyof VisualEffectsSettings, label: string) => <label className="fx-check"><input type="checkbox" checked={Boolean(value[key])} onChange={e => change(key, e.target.checked as never)} />{label}</label>;
  const range = (key: keyof typeof EFFECT_SCHEMA.ranges, label: string, step = .01) => {
    const [min, max] = EFFECT_SCHEMA.ranges[key];
    return <label><span className="effects-label">{label}<output>{Number(value[key]).toFixed(step < 1 ? 2 : 0)}</output></span><input aria-label={`${scope} ${label}`} type="range" min={min} max={max} step={step} value={value[key]} onChange={e => change(key, Number(e.target.value))} /></label>;
  };
  const color = (key: "particleColor" | "glowColor", label: string) => <label><span>{label}</span><span className="effects-color"><ColorInput aria-label={`${scope} ${label}`} value={value[key] || "#c1c1c1"} onValueChange={(color) => change(key, color)} /><button type="button" title="Use theme color" aria-label={`Reset ${scope} ${label}`} onClick={() => change(key, "")}><RotateCcw size={14} /></button><span>{value[key] || "Theme"}</span></span></label>;
  const save = (duplicate: boolean) => {
    const id = !duplicate && selected ? selected : crypto.randomUUID();
    const item = { id, name: (name.trim() || "My effects") + (duplicate ? " copy" : ""), settings: { ...value } };
    onPresetsChange(normalizeEffectPresets([...presets.filter(p => p.id !== id), item].slice(-20))); setSelected(id); setName(item.name.slice(0, 48));
  };
  return <section className="effects-settings" aria-label={`${scope} interactive effects`}>
    <header><h4>Interactive effects</h4>{check("enabled", "Enable effects")}</header>
    <div className="effects-library">
      <select aria-label={`${scope} saved effects`} value={selected} onChange={e => { setSelected(e.target.value); const saved = presets.find(p => p.id === e.target.value); if (saved) { setName(saved.name); onChange(saved.settings); } }}><option value="">Saved effects</option>{presets.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      <input aria-label={`${scope} effects name`} value={name} maxLength={48} onChange={e => setName(e.target.value)} />
      <button type="button" title="Save effects" aria-label={`Save ${scope} effects`} onClick={() => save(false)}><Save size={16} /></button>
      <button type="button" title="Duplicate effects" aria-label={`Duplicate ${scope} effects`} onClick={() => save(true)}><Copy size={16} /></button>
      <button type="button" title="Delete saved effects" aria-label={`Delete ${scope} saved effects`} disabled={!selected} onClick={() => { onPresetsChange(presets.filter(p => p.id !== selected)); setSelected(""); }}><Trash2 size={16} /></button>
      <button type="button" title="Reset effects" aria-label={`Reset ${scope} effects`} onClick={() => { onChange({ ...DEFAULT_VISUAL_EFFECTS }); setSelected(""); }}><RotateCcw size={16} /></button>
    </div>
    <VisualEffectsRoot settings={paused ? { ...value, enabled: false } : value} preview navigationKey={previewTab}>
      <div className="fx-preview-layout">
        <nav className="fx-preview-nav" aria-label={`${scope} effects preview navigation`}>{[{ name: "Dashboard", Icon: LayoutDashboard }, { name: "Stats", Icon: BarChart3 }, { name: "Settings", Icon: Settings2 }].map(({ name: label, Icon }) => <button type="button" key={label} title={label} aria-label={label} aria-pressed={previewTab === label} onClick={() => setPreviewTab(label)}><Icon size={16} /></button>)}</nav>
        <div className="fx-preview-main"><section className="fx-preview-panel"><h4>{previewTab}</h4><div className="fx-preview-actions"><button type="button" onClick={() => setPaused(!paused)}>{paused ? <Play size={14} /> : <Pause size={14} />}{paused ? "Resume" : "Pause"}</button><button type="button" onClick={() => setCount(count + 1)}>Add encounter</button></div></section><section className="fx-preview-panel fx-preview-stat"><strong>{count}</strong><span>Encounters</span></section></div>
      </div>
    </VisualEffectsRoot>
    <fieldset><legend>General</legend><div className="effects-fields"><label>Effect profile<select aria-label={`${scope} Effect profile`} value={value.profile} onChange={e => onChange(effectProfile(e.target.value as EffectProfile, value.enabled))}>{Object.keys(EFFECT_SCHEMA.profiles).map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</select></label>{range("intensity", "Animation intensity")}{range("speed", "Animation speed")}</div></fieldset>
    <fieldset><legend>Particles</legend><div className="effects-fields">{check("particles", "Enable particles")}<label>Particle region<select aria-label={`${scope} Particle region`} value={value.particleScope} onChange={e => change("particleScope", e.target.value as VisualEffectsSettings["particleScope"])}><option value="background">App background</option><option value="panels">Visible panels</option></select></label>{range("density", "Particle density")}{range("particleSize", "Particle size")}{range("particleSpeed", "Particle speed")}{range("particleOpacity", "Particle opacity")}{range("cursorStrength", "Cursor interaction strength")}{color("particleColor", "Particle color")}{check("connections", "Connection lines")}{check("bloom", "Particle glow")}{check("shockwaves", "Click shockwaves")}</div></fieldset>
    <fieldset><legend>Panels</legend><div className="effects-fields">{color("glowColor", "Glow color")}{range("glowIntensity", "Glow intensity")}{range("glowRadius", "Glow radius", 10)}<label>Border effect<select aria-label={`${scope} Border effect`} value={value.border} onChange={e => change("border", e.target.value as VisualEffectsSettings["border"])}>{[{ id: "off", name: "Off" }, { id: "static", name: "Static glow" }, { id: "cursor", name: "Cursor tracking" }, { id: "flow", name: "Energy flow" }, { id: "particles", name: "Particle border" }, { id: "gradient", name: "Gradient shift" }].map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>{range("borderSpeed", "Border animation speed")}{check("tilt", "Enable 3D tilt")}{range("tiltIntensity", "Tilt intensity")}{range("perspective", "Perspective", 50)}{range("elevation", "Hover elevation", .5)}{check("parallax", "Depth parallax")}</div></fieldset>
    <fieldset><legend>Controls</legend><div className="effects-fields">{check("magnetic", "Magnetic buttons")}{check("ripples", "Click ripples")}{check("bursts", "Particle bursts")}{check("navigation", "Animated navigation highlights")}{check("entrances", "Staggered entrances")}</div></fieldset>
    <fieldset><legend>Performance</legend><div className="effects-fields"><label>Quality<select aria-label={`${scope} Effects quality`} value={value.quality} onChange={e => change("quality", e.target.value as VisualEffectsSettings["quality"])}><option value="low">Low</option><option value="balanced">Balanced</option><option value="high">High</option></select></label>{check("autoQuality", "Automatic performance adjustment")}{check("pauseHidden", "Pause when window is hidden")}{check("respectReducedMotion", "Respect reduced motion")}</div></fieldset>
  </section>;
}
