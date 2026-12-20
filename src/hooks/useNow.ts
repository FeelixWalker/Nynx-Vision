import { useCallback, useSyncExternalStore } from "react";

const clocks = new Map<number, {now:number; listeners:Set<()=>void>; timer:ReturnType<typeof setInterval>|null}>();

export function useNow(intervalMs = 1000) {
  const interval = Number.isFinite(intervalMs) ? Math.max(100,intervalMs) : 1000;
  let clock = clocks.get(interval);
  if (!clock) { clock={now:Date.now(),listeners:new Set(),timer:null}; clocks.set(interval,clock); }
  const shared = clock;
  const subscribe = useCallback((listener:()=>void) => {
    shared.listeners.add(listener);
    if (!shared.timer) { shared.now=Date.now(); shared.timer=setInterval(()=>{shared.now=Date.now(); shared.listeners.forEach(notify=>notify());},interval); }
    return () => { shared.listeners.delete(listener); if (!shared.listeners.size && shared.timer) { clearInterval(shared.timer); shared.timer=null; } };
  },[shared,interval]);
  return useSyncExternalStore(subscribe,()=>shared.now,()=>shared.now);
}
