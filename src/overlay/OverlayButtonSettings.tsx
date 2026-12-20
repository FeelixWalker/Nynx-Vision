import { isStandaloneVision } from "./personalNtfy";
import { Copy, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ColorInput } from "../components/ColorInput";
import { getInterfacePreset } from "../utils/interfacePresets";
import { BUTTON_COLOR_LABELS } from "./buttonAppearance";
import type { OverlayButtonColorKey, SupplyOverlayState } from "./types";

function ButtonColor({label,value,onChange}:{label:string;value:string;onChange:(value:string)=>void}) {
  const [hex,setHex]=useState(value);
  const [copied,setCopied]=useState(false);
  const field=useRef<HTMLInputElement>(null);
  useEffect(()=>{setHex(value);},[value]);
  const commit=()=>{const color=hex.startsWith("#")?hex:`#${hex}`;if(/^#[0-9a-f]{6}$/i.test(color))onChange(color);else setHex(value);};
  return <div className="vision-button-color">
    <ColorInput aria-label={`${label} button color`} value={value} onValueChange={onChange}/>
    <input ref={field} className="vision-color-hex" aria-label={`${label} button hex`} value={hex} maxLength={7} spellCheck={false} onFocus={e=>e.currentTarget.select()} onChange={e=>{setHex(e.target.value);setCopied(false);}} onBlur={commit} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();commit();}if(e.key==="Escape")setHex(value);}}/>
    <button type="button" aria-label={`Copy ${label} color`} title={copied?"Copied":"Copy hex color"} onClick={async()=>{try{await navigator.clipboard.writeText(value);setCopied(true);}catch{field.current?.focus();field.current?.select();}}}><Copy size={14}/></button>
    <button type="button" aria-label={`Reset ${label} color`} title="Use theme color" onClick={()=>{onChange("");setCopied(false);}}><RotateCcw size={14}/></button>
    <span className="vision-color-copy-status" role="status">{copied?"Copied":""}</span>
  </div>;
}

export function OverlayButtonSettings({state,onUpdateOverlay}:{state:SupplyOverlayState;onUpdateOverlay:(changes:Partial<SupplyOverlayState["overlay"]>)=>void}) {
  const accent=state.overlay.interfaceColors.accent||getInterfacePreset(state.overlay.visualStyle).accent;
  return <section className="vision-button-settings" aria-label="HUD button appearance">
    {!isStandaloneVision() && <label className="vision-button-scale"><span>Button size <output>{state.overlay.buttonScale}%</output></span><input aria-label="HUD button size" type="range" min={60} max={100} step={1} value={state.overlay.buttonScale} onChange={e=>onUpdateOverlay({buttonScale:Number(e.target.value)})}/></label>}
    <div className="vision-button-color-grid">{(Object.entries(BUTTON_COLOR_LABELS) as [OverlayButtonColorKey,string][]).map(([key,label])=><div className="vision-button-color-row" key={key}><strong>{label}</strong><ButtonColor label={label} value={state.overlay.buttonColors[key]||accent} onChange={color=>{const buttonColors={...state.overlay.buttonColors};if(color)buttonColors[key]=color;else delete buttonColors[key];onUpdateOverlay({buttonColors});}}/></div>)}</div>
  </section>;
}
