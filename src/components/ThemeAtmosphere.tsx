import type { CSSProperties } from "react";
import { createContext, useContext } from "react";
import { getInterfacePreset } from "../utils/interfacePresets";

export const ThemeVisualContext = createContext({ preset: "prism", enabled: true });
export function ThemeAtmosphere({ preset, enabled, preview = false }: { preset?: string; enabled?: boolean; preview?: boolean }) {
  const context = useContext(ThemeVisualContext);
  const effect = getInterfacePreset(preset ?? context.preset).effect;
  if (!effect || !(enabled ?? context.enabled)) return null;
  return <span className="theme-atmosphere" data-effect={effect} aria-hidden="true">
    {Array.from({ length: effect === "nynx" ? preview ? 3 : 4 : preview ? 8 : 16 }, (_, index) => <i key={index} data-depth={index % 3} style={{
      "--particle-x": `${index % 2 ? 88 + index % 9 : 3 + index % 9}%`,
      "--particle-y": `${(index * 31 + 9) % 100}%`,
      "--particle-delay": `${-index * .83}s`,
      "--particle-time": `${7 + index % 5}s`,
      "--particle-size": `${3 + index % 4 * 2}px`,
      "--particle-drift": `${index % 2 ? 28 : -28}px`,
      "--particle-sway": `${index % 2 ? -12 : 12}px`,
    } as CSSProperties} />)}
  </span>;
}
