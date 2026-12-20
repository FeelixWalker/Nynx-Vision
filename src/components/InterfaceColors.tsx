import { RotateCcw } from "lucide-react";
import { ColorInput } from "./ColorInput";
import { EMPTY_INTERFACE_COLORS, getInterfacePreset, normalizeInterfaceColors, type InterfaceColors as Colors } from "../utils/interfacePresets";

export function InterfaceColors({ preset, colors, onChange, scope, effects, onEffectsChange }: { preset: string; colors: Colors; onChange: (colors: Colors) => void; scope: string; effects?: boolean; onEffectsChange?: (enabled: boolean) => void }) {
  const defaults = getInterfacePreset(preset);
  const fields = [{ key: "accent", label: "Buttons", fallback: defaults.accent }, { key: "trim", label: "Trim", fallback: defaults.secondary }, { key: "surface", label: "Panels", fallback: defaults.panel }, { key: "background", label: "Background", fallback: defaults.background }] as const;
  const normalized = normalizeInterfaceColors(colors);
  return <section className="interface-colors" aria-label={`${scope} frame colors`}>
    <header><h4>Frame colors</h4><button type="button" title="Reset frame colors" aria-label={`Reset ${scope} frame colors`} onClick={() => onChange({ ...EMPTY_INTERFACE_COLORS })}><RotateCcw size={15} /></button></header>
    {defaults.effect && onEffectsChange && <label className="interface-effects-toggle"><input type="checkbox" checked={effects !== false} onChange={event => onEffectsChange(event.target.checked)} />Theme particles</label>}
    <div>{fields.map(field => <label key={field.key}><span>{field.label}</span><span className="interface-color-field"><ColorInput aria-label={`${scope} ${field.label.toLowerCase()} color`} value={normalized[field.key] || field.fallback} onValueChange={(color) => onChange({ ...normalized, [field.key]: color })} /><code>{normalized[field.key] || field.fallback}</code></span></label>)}</div>
  </section>;
}
