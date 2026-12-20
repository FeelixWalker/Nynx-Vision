import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import "./ColorInput.css";

export const COLOR_PICKER_ACTIVITY = "nynx-color-picker-activity";
export function ColorInput({ value, onValueChange, onFocus, onBlur, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange" | "onInput"> & { value: string; onValueChange: (color: string) => void }) {
  const [draft, setDraft] = useState(value);
  const callback = useRef(onValueChange);
  callback.current = onValueChange;
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const focused = useRef(false);
  const flush = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const color = pending.current;
    pending.current = null;
    if (color !== null) callback.current(color);
  };
  const activity = (active: boolean) => {
    focused.current = active;
    document.documentElement.classList.toggle("is-color-picking", active);
    window.dispatchEvent(new Event(COLOR_PICKER_ACTIVITY));
  };
  useEffect(() => {
    clearTimeout(timer.current);
    pending.current = null;
    setDraft(value);
  }, [value]);
  useEffect(() => () => {
    clearTimeout(timer.current);
    const color = pending.current;
    pending.current = null;
    if (color !== null) callback.current(color);
    if (focused.current) {
      document.documentElement.classList.remove("is-color-picking");
      window.dispatchEvent(new Event(COLOR_PICKER_ACTIVITY));
    }
  }, []);
  return <input {...props} type="color" value={draft} onChange={event => {
    const color = event.target.value;
    setDraft(color);
    pending.current = color;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 180);
  }} onFocus={event => { activity(true); onFocus?.(event); }} onBlur={event => { flush(); activity(false); onBlur?.(event); }} />;
}
