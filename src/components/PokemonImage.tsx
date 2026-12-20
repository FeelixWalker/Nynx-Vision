import { memo, useContext, useEffect, useMemo, useRef, useState } from "react";
import { WidgetSpritePreference } from "./WidgetSpritePreference";
import { withSpriteVariant } from "../utils/sprite";
import { invalidateSprite, loadSprite, promoteSpriteSources } from "../utils/spriteLoader";
import { observeVisualVisibility, SPRITE_STATE_EVENT, subscribePageVisibility } from "../utils/visualVisibility";

interface PokemonImageProps {
  alt: string;
  src?: string;
  sources?: string[];
  label: string;
  transitionKey?: string;
}

export const PokemonImage = memo(function PokemonImage({ alt, src, sources, label, transitionKey }: PokemonImageProps) {
  const variant = useContext(WidgetSpritePreference);
  const sourceKey = sources?.length ? sources.join('|') : src ?? '';
  const sourceList = useMemo(() => (sources?.length ? sources : src ? [src] : []).map(source => variant ? withSpriteVariant(source, variant) : source), [sourceKey, variant]);
  const identity = `${transitionKey ?? alt}|${alt}|${variant ?? ''}|${sourceList.join('|')}`;
  const [image, setImage] = useState<{ identity: string; source: string | null; status: 'loading' | 'loaded' | 'failed' }>({ identity: '', source: null, status: 'loading' });
  const [painted, setPainted] = useState('');
  const [nearViewport, setNearViewport] = useState(false);
  const [inViewport, setInViewport] = useState(false);
  const visibleRef = useRef(inViewport); visibleRef.current = inViewport;
  const [pageVisible, setPageVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  const [attempt, setAttempt] = useState(0);
  const frameRef = useRef<HTMLSpanElement>(null);
  const current = image.identity === identity ? image : { identity, source: null, status: 'loading' as const };
  const visibleSrc = current.source;
  const failed = !sourceList.length || current.status === 'failed';
  const ready = Boolean(visibleSrc && painted === `${identity}|${visibleSrc}` && inViewport && pageVisible);
  const alphaKind = /\bshalpha\b/i.test(label) || variant === 'shiny' && /\balpha\b/i.test(label)
    ? variant === 'normal' ? 'alpha' : 'shalpha' : /\balpha\b/i.test(label) ? 'alpha' : '';
  const generatedAura = Boolean(ready && alphaKind && visibleSrc && !/[\\/](?:alpha|shalpha)[\\/]/i.test(visibleSrc));

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const near = observeVisualVisibility(frame, setNearViewport, '160px 80px');
    const visible = observeVisualVisibility(frame, setInViewport);
    return () => { near(); visible(); };
  }, []);
  useEffect(() => subscribePageVisibility(setPageVisible), []);
  useEffect(() => { if (inViewport) promoteSpriteSources(sourceList); else setPainted(''); }, [inViewport, sourceList]);
  useEffect(() => { if (!pageVisible) setPainted(''); }, [pageVisible]);
  useEffect(() => {
    if (!nearViewport || !pageVisible) return;
    const controller = new AbortController();
    void loadSprite(sourceList, { signal: controller.signal, priority: () => visibleRef.current ? 0 : 1 }).then(source => {
      if (!controller.signal.aborted) setImage({ identity, source, status: source ? 'loaded' : 'failed' });
    });
    return () => controller.abort();
  }, [sourceList, identity, nearViewport, pageVisible, attempt]);
  useEffect(() => { frameRef.current?.dispatchEvent(new Event(SPRITE_STATE_EVENT, { bubbles: true })); }, [ready, failed, identity, inViewport, pageVisible]);

  return <span ref={frameRef}
    data-pokemon-name={alt || label.replace(/\s+sprite$/i, '')}
    data-sprite-state={failed ? 'failed' : ready ? 'ready' : 'loading'}
    className={failed ? 'sprite-fallback' : `sprite-image-frame ${current.status === 'loading' ? 'is-loading' : ''} ${visibleSrc ? 'has-visible-sprite' : ''} ${generatedAura ? `is-generated-alpha-aura is-generated-${alphaKind}-aura` : ''}`}
    role={failed ? 'img' : undefined} aria-label={failed ? `${alt} missing` : undefined}>
    {failed ? <><span>{alt.slice(0, 2).toUpperCase()}</span><small>{label} missing</small></> : <>
      {!visibleSrc && <span className="sprite-loading" aria-hidden="true">{alt.slice(0, 2).toUpperCase()}</span>}
      {visibleSrc && inViewport && pageVisible && <img key={`${identity}|${visibleSrc}`} className="pokemon-sprite sprite-current" src={visibleSrc} alt={alt} loading="eager" decoding="async"
        onLoad={() => setPainted(`${identity}|${visibleSrc}`)}
        onError={() => { invalidateSprite(visibleSrc); setPainted(''); setImage({ identity, source: null, status: 'loading' }); setAttempt(value => value + 1); }} />}
    </>}
  </span>;
});
