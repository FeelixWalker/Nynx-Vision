import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { SpriteStyle } from "../utils/sprite";
import type { OverlayHudView } from "./types";
import type { EventPokemonParticleSetting, EventTierParticleSetting, EventTypeParticleSetting } from "../components/EventTierParticles";
import type { OverlayHudLayoutMode } from "./types";

import { RoamerOverlayPanel } from "./RoamerOverlayPanel";
import { WorldEventOverlayPanel } from "./WorldEventOverlayPanel";

export type TrackerHudLayoutId = string;

interface TrackerHudLayoutProps {
  layout: TrackerHudLayoutId;
  spriteStyle: SpriteStyle;
  shinyAlphaSprites: boolean;
  alphaTierEffectsEnabled: boolean;
  alphaBoxGlowEnabled: boolean;
  tierParticleSettings: EventTierParticleSetting[];
  typeParticleSettings: EventTypeParticleSetting[];
  pokemonParticleSettings: EventPokemonParticleSetting[];
  panelOrder: OverlayHudView[];
  layoutMode: OverlayHudLayoutMode;
  shinyRoamerSprites: boolean;
  
  shinySwarmSprites: boolean;
  alphaBoxColor: string;
  shinyAlphaBoxColor: string;
}

export function TrackerHudLayout({
  layout,
  spriteStyle,
  shinyAlphaSprites,
  alphaTierEffectsEnabled,
  alphaBoxGlowEnabled,
  tierParticleSettings,
  typeParticleSettings,
  pokemonParticleSettings,
  panelOrder,
  layoutMode,
  shinyRoamerSprites,
  shinySwarmSprites,
  alphaBoxColor,
  shinyAlphaBoxColor,
}: TrackerHudLayoutProps) {
  const alpha = (key: string) => (
    <WorldEventOverlayPanel
      key={key}
      alphaOnly
      spriteStyle={spriteStyle}
      showShinySprite={shinyAlphaSprites}
      tierEffectsEnabled={alphaTierEffectsEnabled}
      tierParticleSettings={tierParticleSettings}
      typeParticleSettings={typeParticleSettings}
      pokemonParticleSettings={pokemonParticleSettings}
      alphaBoxColor={alphaBoxColor}
      shinyAlphaBoxColor={shinyAlphaBoxColor}
      alphaBoxGlowEnabled={alphaBoxGlowEnabled}
    />
  );
  const swarms = (key: string) => <WorldEventOverlayPanel key={key} swarmOnly spriteStyle={spriteStyle} showShinySwarmSprites={shinySwarmSprites} tierEffectsEnabled={alphaTierEffectsEnabled} tierParticleSettings={tierParticleSettings} typeParticleSettings={typeParticleSettings} pokemonParticleSettings={pokemonParticleSettings} />;
  
  const roamers = (key: string) => <RoamerOverlayPanel key={key} spriteStyle={spriteStyle} showShinySprites={shinyRoamerSprites} tierEffectsEnabled={alphaTierEffectsEnabled} tierParticleSettings={tierParticleSettings} typeParticleSettings={typeParticleSettings} pokemonParticleSettings={pokemonParticleSettings} />;
  const selectedViews = layout.split("-").filter((view): view is OverlayHudView => (
    view === "alpha" || view === "swarms" || view === "roamers"
  ));
  const views = panelOrder.filter((view) => selectedViews.includes(view));
  const frame=useRef<HTMLElement>(null);
  const [compact,setCompact]=useState(false);
  useLayoutEffect(()=>setCompact(false),[layoutMode,layout]);
  useLayoutEffect(()=>{
    const node=frame.current;
    if(!node?.closest("[data-optic]") || views.length<2 || layoutMode==="stack"){
      setCompact(false);
      return;
    }
    // Keep the chosen preset in settings. Fall back to the stack when a
    // column is too narrow or an incoming batch exceeds the available rows.
    let previous=node.clientWidth+"x"+node.clientHeight;
    const measure=()=>{
      const size=node.clientWidth+"x"+node.clientHeight;
      const narrow=node.clientWidth<(layoutMode==="ribbon"?views.length*174:360)||node.clientHeight<155;
      if(narrow)setCompact(true);
      if(previous!==size){
        previous=size;
        setCompact(narrow);
      }
      if(narrow || node.dataset.hudLayoutMode==="stack")return;
      const overflow=[node,...node.querySelectorAll<HTMLElement>(":scope>section,.overlay-event-body,.overlay-swarm-grid,.overlay-roamer-pair,.overlay-alpha-row em,.overlay-swarm-grid small,.overlay-swarm-grid strong")]
        .some(el=>el.scrollHeight>el.clientHeight+2||el.scrollWidth>el.clientWidth+2);
      if(overflow)setCompact(true);
    };
    const resize=new ResizeObserver(measure);
    resize.observe(node);
    const changes=new MutationObserver(measure);
    changes.observe(node,{subtree:true,childList:true});
    measure();
    return ()=>{changes.disconnect();resize.disconnect()};
  },[layoutMode,layout,views.length,compact]);
  const displayMode=compact?"stack":layoutMode;
  const content = views.map((view) => {
    if (view === "alpha") return alpha(view);
    if (view === "swarms") return swarms(view);

    return roamers(view);
  });
  const panelOrderStyle = {
    "--hud-panel-count": Math.max(1, views.length),
    "--hud-order-alpha": views.indexOf("alpha") + 1,
    "--hud-order-swarms": views.indexOf("swarms") + 1,

    "--hud-order-roamers": views.indexOf("roamers") + 1,
  } as CSSProperties;

  return (
    <section
      ref={frame}
      className={`overlay-hud-dashboard tracker-hud-layout tracker-hud-layout--${layout} is-layout-${displayMode}`}
      data-hud-layout={layout}
      data-hud-layout-mode={displayMode}
      data-hud-panel-order={views.join("-")}
      style={panelOrderStyle}
      aria-label="Selected HUD trackers"
    >
      {content}
    </section>
  );
}
