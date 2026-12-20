import { irisMarks, irisType } from "../overlay/irisTypes";
import type { CSSProperties } from "react";
import { visionReplacements, INTERFACE_PRESETS, ORIGINAL_INTERFACE_PRESETS, normalizeInterfacePreset, type InterfacePresetId, type InterfaceColors } from "../utils/interfacePresets";
import { useEffect, useRef, useState } from "react";
import { COLOR_PICKER_ACTIVITY } from "./ColorInput";

export function InterfacePresetPicker({ value, onChange, scope, effects = true, colors, eyeMotion=true, transparentBackground=false, standalone=false }: { standalone?:boolean; transparentBackground?:boolean; eyeMotion?:boolean; value: string; onChange: (value: InterfacePresetId, keepColors: boolean) => void; scope: string; effects?: boolean; colors?: InterfaceColors }) {
  const [keepColors,setKeepColors]=useState(()=>{try{return localStorage.getItem(`nynx-keep-preset-colors-${scope}`)==="true";}catch{return false;}});
  const selected = normalizeInterfacePreset(value);
  const isOverlay=scope==="Overlay" || scope==="NYNX VISION";
  const premium = INTERFACE_PRESETS.filter(preset => preset.collection === "premium");
  const originals = ORIGINAL_INTERFACE_PRESETS.filter(preset => isOverlay
    ? ["classic", "celestial-arc", "neon-circuit", "ember-sanctum"].includes(preset.value)
    : !["neon-circuit", "ember-sanctum"].includes(preset.value));
  const studio = INTERFACE_PRESETS.filter(preset => preset.collection === "studio");
  const iris = isOverlay ? INTERFACE_PRESETS.filter(p => p.collection === "iris") : [];
  const vision = scope==="NYNX VISION" && standalone;
  const groups = vision ? [
    { name:"Core", presets:originals.filter(p=>!visionReplacements[p.value]) },
    { name:"Metal finishes", presets:premium.filter(p=>!p.name.includes("//")) },
    { name:"Studio", presets:studio },
    { name:"Special editions", presets:premium.filter(p=>p.name.includes("//")) }
  ] : [...(isOverlay ? [{ name: "Iris • Types", presets: iris }] : []), { name: "Original", presets: originals }, { name: "Studio", presets: studio }, { name: "Premium", presets: premium }];
  const frame = useRef<HTMLIFrameElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const [previewVisible, setPreviewVisible] = useState(false);
  useEffect(() => {
    const node=preview.current;if(!node)return;
    let intersecting=false;
    const refresh=()=>setPreviewVisible(intersecting && !document.hidden && node.checkVisibility({visibilityProperty:true,opacityProperty:true}));
    const observer=new IntersectionObserver(entries=>{intersecting=entries[0].isIntersecting;refresh();});observer.observe(node);
    const ancestors=new MutationObserver(refresh);
    for(let parent=node.parentElement;parent;parent=parent.parentElement) ancestors.observe(parent,{attributes:true,attributeFilter:["open","hidden","class","style"]});
    document.addEventListener("visibilitychange",refresh);document.addEventListener("toggle",refresh,true);
    return()=>{observer.disconnect();ancestors.disconnect();document.removeEventListener("visibilitychange",refresh);document.removeEventListener("toggle",refresh,true);};
  }, []);
  const sendAppearance = () => frame.current?.contentWindow?.postMessage({ type: "nynx-preset-appearance", colors: colors ?? {}, effects, eyeMotion, transparentBackground, preset:selected }, location.origin === "null" ? "*" : location.origin);
  const sendActivity = () => frame.current?.contentWindow?.postMessage({ type: "nynx-preset-activity", active: document.documentElement.classList.contains("is-color-picking") }, location.origin === "null" ? "*" : location.origin);
  useEffect(() => {
    sendAppearance(); sendActivity();
    const ready = (event: MessageEvent) => {
      if (event.source === frame.current?.contentWindow && event.origin === location.origin && event.data?.type === "nynx-preset-ready") { sendAppearance(); sendActivity(); }
    };
    window.addEventListener("message", ready);
    window.addEventListener(COLOR_PICKER_ACTIVITY, sendActivity);
    return () => { window.removeEventListener("message", ready); window.removeEventListener(COLOR_PICKER_ACTIVITY, sendActivity); };
  }, [selected, colors, effects, eyeMotion, transparentBackground]);
  // Vision can recolor the live preview without reloading its renderer and textures.
  const initialPreset=useRef(selected);
  const query = new URLSearchParams({ presetPreview: scope==="NYNX VISION" ? initialPreset.current : selected }).toString();
  return <div className="interface-preset-picker">
    <label className="interface-effects-toggle"><input type="checkbox" aria-label={`${scope} keep current color palette`} checked={keepColors} onChange={event=>{setKeepColors(event.target.checked);try{localStorage.setItem(`nynx-keep-preset-colors-${scope}`,String(event.target.checked));}catch{/* Session-only preference. */}}}/>Keep current color palette</label>
    <label className="preset-style-select">Style<select aria-label={`${scope} style`} value={selected} onChange={event => onChange(event.target.value as InterfacePresetId,keepColors)}>
      {vision && iris.some(p=>p.value===selected) && <option value={selected} disabled hidden>Iris · {iris.find(p=>p.value===selected)?.name}</option>}
      {groups.map(group => <optgroup key={group.name} label={group.name}>{group.presets.map(preset => <option key={preset.value} value={preset.value}>{preset.name}</option>)}</optgroup>)}
    </select></label>
    {isOverlay && <strong className="iris-label">Iris <span>Type styles</span></strong>}
    {isOverlay && <div className="iris-library" role="group" aria-label="Iris type styles">
      {iris.map(p => {
        const type = irisType(p.value)!;
        const [name, finish] = p.name.split(" / ");
        return <button key={type} type="button" aria-pressed={p.value === selected} title={p.name}
          style={{ "--ink": p.accent, "--alloy": p.panel } as CSSProperties}
          onClick={() => onChange(p.value, keepColors)}>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" fillRule="evenodd"><path d={irisMarks[type]}/></svg>
          <span>{name}<small>{finish}</small></span>
        </button>;
      })}
    </div>}
    <div ref={preview} className="preset-live-preview">{previewVisible && <iframe ref={frame} key={query} onLoad={() => { sendAppearance(); sendActivity(); }} title={`${scope} actual style preview`} src={isOverlay ? `./overlay.html?${query}` : `./index.html?${query}#/pokemon/bulbasaur`} tabIndex={-1} aria-hidden="true" />}</div>
  </div>;
}
