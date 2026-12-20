import { useEffect, useRef } from "react";
import { normalizeInterfaceColors, type InterfaceColors } from "../utils/interfacePresets";
import { COLOR_PICKER_ACTIVITY } from "../components/ColorInput";

export function usePresetPreviewUpdates(enabled: boolean, apply: (appearance: { colors: InterfaceColors; effects: boolean; eyeMotion:boolean; transparentBackground:boolean; preset?:string }) => void) {
  const callback = useRef(apply);
  callback.current = apply;
  useEffect(() => {
    if (!enabled || window.parent === window) return;
    const receive = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== location.origin) return;
      if (event.data?.type === "nynx-preset-activity") {
        document.documentElement.classList.toggle("is-color-picking", event.data.active === true);
        window.dispatchEvent(new Event(COLOR_PICKER_ACTIVITY));
        return;
      }
      if (event.data?.type !== "nynx-preset-appearance") return;
      callback.current({ colors: normalizeInterfaceColors(event.data.colors), effects: event.data.effects !== false, eyeMotion:event.data.eyeMotion !== false, transparentBackground:event.data.transparentBackground === true, preset:event.data.preset });
    };
    window.addEventListener("message", receive);
    window.parent.postMessage({ type: "nynx-preset-ready" }, location.origin === "null" ? "*" : location.origin);
    return () => window.removeEventListener("message", receive);
  }, [enabled]);
}
