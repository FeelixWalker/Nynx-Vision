import { useContext, useEffect, useRef } from "react";
import { registerFantasyVfx } from "../vfx/fantasyRuntime";
import { PremiumVfxContext } from "../vfx/settings";
import { secondaryVfxType, type VfxType } from "../vfx/catalog";
import "./GameVfxParticles.css";

export function GameVfxParticles({ primary, types, color, speed, heavenly=false, secondaryColor }: { primary: VfxType; types?: readonly string[]; color: string; speed: number; heavenly?: boolean; secondaryColor?: string }) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const atmosphere=useRef<HTMLCanvasElement>(null);
  const settings=useContext(PremiumVfxContext);
  const secondary=secondaryVfxType(primary,types);
  useEffect(() => settings.enabled && settings.brightness > 0 && canvas.current ? registerFantasyVfx(canvas.current,primary,secondary,color,speed,settings,heavenly,secondaryColor,atmosphere.current ?? undefined) : undefined,[primary,secondary,color,speed,settings,heavenly,secondaryColor]);
  if(!settings.enabled || settings.brightness === 0) return null;
  return <><canvas ref={atmosphere} className="game-vfx-ambient" aria-hidden="true" /><canvas ref={canvas} className="game-vfx-particles" data-vfx-kind={primary.toLowerCase()} aria-hidden="true" /></>;
}
