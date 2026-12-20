import { useEffect, useRef, useState } from "react";

// Keep the opening snapshot independently of the bounded per-change history.
export function useSettingsHistory<T>(value: T, restore: (value: T) => void) {
  const current = useRef(value);
  current.current = value;
  const session = useRef<{ baseline: T; last: T; steps: T[] } | null>(null);
  const [, refresh] = useState(0);
  const copy = (item: T): T => structuredClone(item);
  const changed = (a: T, b: T) => JSON.stringify(a) !== JSON.stringify(b);
  const record = () => {
    const history = session.current;
    if (!history || !changed(history.last, current.current)) return;
    history.steps.push(history.last);
    if (history.steps.length > 100) history.steps.shift();
    history.last = copy(current.current);
    refresh(n => n + 1);
  };
  useEffect(record, [value]);
  const begin = () => {
    const baseline = copy(current.current);
    session.current = { baseline, last: baseline, steps: [] };
    refresh(n => n + 1);
  };
  const apply = (next: T) => {
    if (session.current) session.current.last = copy(next);
    current.current = next;
    restore(copy(next));
    refresh(n => n + 1);
  };
  const undo = () => {
    record();
    const previous = session.current?.steps.pop();
    if (previous !== undefined) apply(previous);
  };
  const revert = () => {
    const history = session.current;
    if (!history) return;
    history.steps = [];
    apply(history.baseline);
  };
  return {
    begin, undo, revert,
    canUndo: Boolean(session.current?.steps.length),
    canRevert: Boolean(session.current && changed(session.current.baseline, value)),
  };
}
