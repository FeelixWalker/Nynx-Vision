import { useNow } from '../hooks/useNow';
import { getPokeMmoClock, formatPokeMmoLocalTime, formatPokeMmoCountdown } from '../utils/pokemmoClock';
export function VisionGameTime() {
  const clock = getPokeMmoClock(useNow());
  return <time className="vision-game-time" dateTime={clock.timeLabel} aria-label={"PokeMMO time "+clock.timeLabel+" "+clock.periodLabel}>
    <span aria-hidden="true">{clock.period==="day" ? "☀" : clock.period==="morning" ? "☼" : "☾"}</span> {clock.timeLabel}
  </time>;
}
export function VisionTimeLabel({dashboard,startedAt}:{dashboard:boolean;startedAt:number}) {
  const now=useNow();
  const clock=getPokeMmoClock(now);
  const seconds=Math.max(0,Math.floor((now-startedAt)/1000));
  const duration=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(value=>String(value).padStart(2,'0')).join(':');
  return <span className={dashboard?`titlebar-game-clock is-${clock.period}`:undefined} title={dashboard?`Next ${clock.nextPeriodLabel} at ${formatPokeMmoLocalTime(clock.nextPeriodAtMs)} (${formatPokeMmoCountdown(clock.nextPeriodInMs)})`:undefined}>{dashboard?`PokeMMO ${clock.timeLabel} · ${clock.periodLabel}`:duration}</span>;
}
