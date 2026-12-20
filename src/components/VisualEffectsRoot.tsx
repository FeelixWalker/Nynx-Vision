import { useEffect, useRef, type ReactNode } from "react";
import { advanceParticle, particleBudget, springStep, roundedPerimeterPoint, type Particle, type Wave } from "../utils/particlePhysics";
import type { VisualEffectsSettings } from "../utils/visualEffects";
import "../visual-effects.css";
import { COLOR_PICKER_ACTIVITY } from "./ColorInput";

const PANELS = ".fx-preview-panel,.home-widget,.pokemon-row,.sprite-card,.sprite-showcase-card,.filter-shell,.detail-panel,.world-event-header-panel,.world-event-card,.world-slot-card,.world-pheno-card,.roaming-panel,.altering-cave-card,.info-hub-resource,.info-card,.team-card,.team-member-card,.item-card,.tool-card,.move-card,.type-chart-card,.breed-parent-row,.breed-step,.shiny-entry-card,.shiny-log-panel,.shiny-transfer-panel,.overlay-events-panel,.overlay-cave-panel,.overlay-roamers-panel,.overlay-item-panel,.supply-tile";
const UNSAFE = ".page-map,.map-editor-panel,.rom-map,.rom-gba-map,.react-grid-item,.team-member-drag-handle,.drag-handle,.supply-titlebar,.is-draggable,[draggable=true],.app-settings-menu,.appearance-settings,.filter-shell,.detail-panel,textarea,input,select,[contenteditable=true],[role=slider],[role=separator]";
type Panel = { el: HTMLElement; light: HTMLSpanElement; originalTransform: string; vx: number; vy: number; vl: number; visible: boolean; rect: DOMRect; radius: number; x: number; y: number; rx: number; ry: number; lift: number; targetX: number; targetY: number; targetLift: number };

export function VisualEffectsRoot({ settings, children, preview = false, navigationKey = "", paletteKey = "", headerClearance = 0 }: { settings: VisualEffectsSettings; children: ReactNode; preview?: boolean; navigationKey?: string; paletteKey?: string; headerClearance?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const previousNavigation = useRef(navigationKey);
  const previousIndicator = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  useEffect(() => {
    const root = host.current, surface = canvas.current;
    if (!root || !surface || !settings.enabled) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const ctx = surface.getContext("2d");
    if (!ctx) return;
    const panels = new Map<HTMLElement, Panel>();
    let width = 0, height = 0, originX = 0, originY = 0, raf = 0, last = 0, dirty = true, alive = true, visible = true, drawing = false;
    let quality = settings.quality, slowFrames = 0, frameCount = 0, elapsed = 0;
    let particles: Particle[] = [], waves: Wave[] = [], bursts: { x: number; y: number; age: number }[] = [];
    let cursor: { x: number; y: number } | null = null, hover: Panel | null = null, button: HTMLElement | null = null;
    let bx = 0, by = 0, bvx = 0, bvy = 0, targetBx = 0, targetBy = 0;
    const animations = new Set<Animation>();
    const motionAllowed = () => !(settings.respectReducedMotion && media.matches);
    const continuous = settings.particles || settings.border === "particles";
    const wake = () => {
      if (!raf && !drawing && alive && visible && motionAllowed() && !(settings.pauseHidden && document.hidden) && !document.documentElement.classList.contains("is-color-picking")) raf = requestAnimationFrame(frame);
    };
    const stepSpring = (position: number, velocity: number, target: number, dt: number) => {
      const next = springStep(position, velocity, target, dt);
      return Math.abs(next[0] - target) < .001 && Math.abs(next[1]) < .001 ? [target, 0] as const : next;
    };
    let pixelRatio = devicePixelRatio || 1;
    const unsafe = (target: HTMLElement) => { const ancestor = target.closest(UNSAFE); return ancestor !== null && root.contains(ancestor); };
    let color = "#c1c1c1", glow = color;
    const refreshPalette = () => {
      if (!alive) return;
      const palette = getComputedStyle(root.querySelector(".supply-shell") ?? root);
      color = settings.particleColor || palette.getPropertyValue("--preset-accent").trim() || palette.getPropertyValue("--teal").trim() || "#c1c1c1";
      glow = settings.glowColor || color;
      root.style.setProperty("--fx-color", glow);
    };
    refreshPalette(); queueMicrotask(refreshPalette);
    const paletteObserver = new MutationObserver(refreshPalette);
    paletteObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "data-app-theme"] });
    if (document.body) paletteObserver.observe(document.body, { attributes: true, attributeFilter: ["style", "data-app-theme", "data-interface-preset"] });
    const shell = root.querySelector(".supply-shell") ?? root.closest(".supply-shell");
    if (shell) paletteObserver.observe(shell, { attributes: true, attributeFilter: ["style", "data-interface-preset"] });
    root.style.setProperty("--fx-radius", `${settings.glowRadius}px`);
    root.style.setProperty("--fx-glow", `${settings.glowIntensity * settings.intensity}`);
    root.style.setProperty("--fx-intensity", `${settings.intensity}`);
    root.style.setProperty("--fx-transition", `${.24 / settings.speed}s`);
    root.style.setProperty("--fx-duration", `${6 / (settings.borderSpeed * settings.speed)}s`);
    root.dataset.fxBorder = settings.border;
    root.dataset.fxMotion = motionAllowed() ? "on" : "off";
    const animate = (el: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) => {
      if (!motionAllowed()) return;
      const animation = el.animate(frames, options);
      animations.add(animation);
      animation.onfinish = () => animations.delete(animation);
    };
    const selection = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || target.closest(".visual-effects-root") !== root || target.closest(".page-map,.map-editor-panel") || !target.matches("input[type=checkbox],[role=switch]")) return;
      let scale = 1 + .08 * settings.intensity, velocity = 0;
      const keyframes: Keyframe[] = [{ scale: `${scale}` }];
      for (let i = 0; i < 30; i++) { [scale, velocity] = springStep(scale, velocity, 1, 1 / 60); keyframes.push({ scale: `${scale}` }); }
      keyframes.push({ scale: "1" });
      animate(target, keyframes, { duration: 280 / settings.speed });
    };
    const resetPanel = (p: Panel) => {
      p.targetX = 0; p.targetY = 0; p.targetLift = 0;
      p.el.classList.remove("fx-hover");
    };
    const resize = () => {
      const rect = preview ? root.getBoundingClientRect() : null;
      width = rect?.width ?? innerWidth; height = rect?.height ?? innerHeight;
      originX = rect?.left ?? 0; originY = rect?.top ?? 0;
      pixelRatio = devicePixelRatio || 1;
      const dpr = Math.min(pixelRatio, quality === "high" ? 2 : quality === "low" ? 1 : 1.5);
      const nextWidth = Math.round(width * dpr), nextHeight = Math.round(height * dpr);
      const count = settings.particles ? particleBudget(width * height, settings.density, quality) : 0;
      // A profile change creates a new simulation even if its canvas retains its size.
      if (particles.length !== count) particles = Array.from({ length: count }, () => ({ x: Math.random() * width, y: Math.random() * height, vx: (Math.random() - .5) * 8, vy: -Math.random() * 5, phase: Math.random() * 10, depth: Math.random(), size: .5 + Math.random() }));
      if (surface.width === nextWidth && surface.height === nextHeight) { dirty = true; if (continuous) wake(); return; }
      surface.width = nextWidth; surface.height = nextHeight;
      surface.style.width = `${width}px`; surface.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dirty = true;
      if (continuous) wake();
    };
    const intersection = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const p = panels.get(entry.target as HTMLElement);
        if (p) {
          const entering = !p.visible && entry.isIntersecting;
          p.visible = entry.isIntersecting;
          if (!p.visible) { resetPanel(p); p.light.remove(); p.el.classList.remove("fx-panel"); if (!p.el.matches(".react-grid-item")) p.el.style.transform = p.originalTransform; }
          else { p.el.append(p.light); p.el.classList.add("fx-panel"); if (entering && settings.entrances && !unsafe(p.el)) animate(p.el, [{ opacity: .4 }, { opacity: 1 }], { duration: 260 / settings.speed, delay: ([...panels.keys()].indexOf(p.el) % 6) * 25 }); }
        }
      }
      dirty = true;
      if (continuous) wake();
    });
    const discover = () => {
      for (const [el, p] of panels) if (!root.contains(el)) { intersection.unobserve(el); p.light.remove(); panels.delete(el); }
      root.querySelectorAll<HTMLElement>(PANELS).forEach(el => {
        // Grid panels keep lighting; every transform write below leaves layout-owned transforms alone.
        if (panels.has(el) || el.closest("[data-fx-preview]") && !preview || el.closest(".page-map,.map-editor-panel") || el.closest(".visual-effects-root") !== root) return;
        const light = document.createElement("span");
        light.className = "fx-panel-light"; light.setAttribute("aria-hidden", "true");
        panels.set(el, { el, light, originalTransform: el.style.transform, vx: 0, vy: 0, vl: 0, visible: false, rect: el.getBoundingClientRect(), radius: parseFloat(getComputedStyle(el).borderRadius) || 0, x: 0, y: 0, rx: 0, ry: 0, lift: 0, targetX: 0, targetY: 0, targetLift: 0 });
        intersection.observe(el);
      });
      dirty = true;
    };
    const observer = new MutationObserver(records => {
      if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(n => n instanceof Element && !n.classList.contains("fx-panel-light")))) discover();
    });
    observer.observe(root, { childList: true, subtree: true });
    const sizeObserver = new ResizeObserver(() => { resize(); });
    sizeObserver.observe(preview ? root : document.documentElement);
    const scroll = () => { dirty = true; cursor = null; if (hover) resetPanel(hover); hover = null; targetBx = targetBy = 0; wake(); };
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !motionAllowed()) return;
      const target = event.target as HTMLElement;
      if (target.closest(".visual-effects-root") !== root) return;
      if (preview) { const r = root.getBoundingClientRect(); originX = r.left; originY = r.top; }
      cursor = { x: event.clientX - originX, y: event.clientY - originY };
      const panelEl = target.closest<HTMLElement>(PANELS);
      const p = panelEl ? panels.get(panelEl) : null;
      if (hover !== p) { if (hover) resetPanel(hover); hover = p ?? null; }
      if (p) {
        const r = p.el.getBoundingClientRect();
        p.x = event.clientX - r.left; p.y = event.clientY - r.top;
        p.el.style.setProperty("--fx-x", `${p.x}px`); p.el.style.setProperty("--fx-y", `${p.y}px`);
        p.el.classList.add("fx-hover");
        const safe = !unsafe(target) && !unsafe(p.el) && !p.el.querySelector("input,textarea,select,[draggable=true],canvas");
        p.targetX = safe && settings.tilt ? -(p.y / r.height - .5) * settings.tiltIntensity * settings.intensity : 0;
        p.targetY = safe && settings.tilt ? (p.x / r.width - .5) * settings.tiltIntensity * settings.intensity : 0;
        p.targetLift = safe ? settings.elevation * settings.intensity : 0;
      }
      const nextButton = target.closest<HTMLElement>("button,a.page-tab,.page-tabs a,.nynx-navigation-button");
      const safeButton = nextButton && !unsafe(nextButton) && !nextButton.matches(":disabled,.interface-preset-option");
      if (button !== nextButton) { if (button) { button.style.removeProperty("translate"); button.style.removeProperty("scale"); } bx = by = bvx = bvy = targetBx = targetBy = 0; button = safeButton ? nextButton : null; }
      if (button) button.classList.add("fx-control");
      if (button && settings.magnetic) { const r = button.getBoundingClientRect(); targetBx = Math.max(-3, Math.min(3, (event.clientX - r.left - r.width / 2) * .05 * settings.intensity)); targetBy = Math.max(-2, Math.min(2, (event.clientY - r.top - r.height / 2) * .05 * settings.intensity)); }
      if (settings.tilt || settings.elevation || settings.magnetic) wake();
    };
    const leave = () => { cursor = null; if (hover) resetPanel(hover); hover = null; targetBx = targetBy = 0; wake(); };
    const click = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!motionAllowed() || target.closest(".visual-effects-root") !== root || unsafe(target)) return;
      const x = event.clientX - originX, y = event.clientY - originY;
      if (event.detail && settings.shockwaves) waves.push({ x, y, age: 0 });
      const control = target.closest<HTMLElement>("button,.page-tabs a,.nynx-navigation-button");
      if (control && !control.matches(":disabled,.interface-preset-option")) {
        animate(control, [{ scale: "1" }, { scale: `${1 - .03 * settings.intensity}`, offset: .25 }, { scale: "1" }], { duration: 220 / settings.speed, easing: "cubic-bezier(.2,.8,.2,1)" });
        if (event.detail && settings.bursts) bursts.push({ x, y, age: 0 });
        if (settings.ripples) {
          const r = control.getBoundingClientRect(), size = Math.min(240, Math.max(r.width, r.height) * 2);
          const ripple = document.createElement("span"); ripple.className = "fx-ripple"; ripple.setAttribute("aria-hidden", "true");
          ripple.style.cssText = `width:${size}px;height:${size}px;left:${event.detail ? event.clientX - r.left : r.width / 2}px;top:${event.detail ? event.clientY - r.top : r.height / 2}px;`;
          const layer = document.createElement("span"); layer.className = "fx-ripple-layer"; layer.setAttribute("aria-hidden", "true");
          control.classList.add("fx-control"); layer.append(ripple); control.append(layer);
          const animation = ripple.animate([{ transform: "translate(-50%,-50%) scale(0)", opacity: .2 * settings.intensity }, { transform: "translate(-50%,-50%) scale(1)", opacity: 0 }], { duration: 450 / settings.speed });
          animations.add(animation); animation.onfinish = () => { layer.remove(); animations.delete(animation); };
        }
      }
      waves = waves.slice(-6); bursts = bursts.slice(-8);
      if (!raf && (waves.length || bursts.length) && visible && !(settings.pauseHidden && document.hidden)) raf = requestAnimationFrame(frame);
    };
    const frame = (now: number) => {
      raf = 0;
      if (!alive || !visible || settings.pauseHidden && document.hidden || !motionAllowed() || document.documentElement.classList.contains("is-color-picking")) return;
      drawing = true;
      if (pixelRatio !== (devicePixelRatio || 1)) resize();
      const dt = last ? Math.min(.04, (now - last) / 1000) : 1 / 60;
      if (last && now - last > 25) slowFrames++; frameCount++;
      if (settings.autoQuality && frameCount >= 180) { if (slowFrames > 60 && quality !== "low") { quality = quality === "high" ? "balanced" : "low"; resize(); } slowFrames = frameCount = 0; }
      last = now; elapsed += dt * settings.speed;
      ctx.clearRect(0, 0, width, height);
      const visiblePanels = [...panels.values()].filter(p => p.visible).slice(0, 32);
      if (dirty) { for (const p of visiblePanels) p.rect = p.el.getBoundingClientRect(); dirty = false; }
      ctx.save();
      if (settings.particleScope === "panels") { ctx.beginPath(); for (const p of visiblePanels) ctx.roundRect(p.rect.left - originX, p.rect.top - originY, p.rect.width, p.rect.height, p.radius); ctx.clip(); }
      else { ctx.beginPath(); ctx.rect(0, 0, width, height); for (const p of visiblePanels.filter(p => !visiblePanels.some(parent => parent !== p && parent.el.contains(p.el)))) ctx.roundRect(p.rect.left - originX, p.rect.top - originY, p.rect.width, p.rect.height, p.radius); ctx.clip("evenodd"); }
      ctx.fillStyle = color; ctx.strokeStyle = color;
      const alpha = settings.particleOpacity * settings.intensity;
      for (const p of particles) {
        advanceParticle(p, dt, width, height, settings.particleSpeed * settings.speed, cursor, settings.cursorStrength, waves);
        ctx.globalAlpha = alpha * (.4 + p.depth * .6);
        ctx.shadowColor = color; ctx.shadowBlur = settings.bloom && quality !== "low" ? 5 : 0;
        const parallax = settings.parallax && cursor ? (cursor.x / Math.max(width, 1) - .5) * p.depth * 6 : 0;
        ctx.beginPath(); ctx.arc(p.x + parallax, p.y, p.size * settings.particleSize, 0, Math.PI * 2); ctx.fill();
      }
      ctx.shadowBlur = 0;
      if (settings.connections && quality !== "low") {
        for (let i = 0; i < particles.length; i++) for (let j = i + 1; j < particles.length; j++) {
          const a = particles[i], b = particles[j], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 65) { ctx.globalAlpha = alpha * .18 * (1 - d / 65); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
        }
      }
      for (const wave of waves) { wave.age += dt * settings.speed; ctx.globalAlpha = alpha * (1 - wave.age / 1.4); ctx.beginPath(); ctx.arc(wave.x, wave.y, wave.age * 180, 0, Math.PI * 2); ctx.stroke(); }
      waves = waves.filter(w => w.age < 1.4);
      for (const burst of bursts) { burst.age += dt * settings.speed; ctx.globalAlpha = settings.intensity * .6 * (1 - burst.age / .65); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.arc(burst.x + Math.cos(a) * burst.age * 45, burst.y + Math.sin(a) * burst.age * 45, 1, 0, Math.PI * 2); ctx.fill(); } }
      bursts = bursts.filter(b => b.age < .65);
      ctx.restore();
      let moving = false;
      for (const p of visiblePanels) {
        [p.rx, p.vx] = stepSpring(p.rx, p.vx, p.targetX, dt * settings.speed);
        [p.ry, p.vy] = stepSpring(p.ry, p.vy, p.targetY, dt * settings.speed);
        [p.lift, p.vl] = stepSpring(p.lift, p.vl, p.targetLift, dt * settings.speed);
        moving ||= p.vx !== 0 || p.vy !== 0 || p.vl !== 0 || p.rx !== p.targetX || p.ry !== p.targetY || p.lift !== p.targetLift;
        if ((settings.tilt || settings.elevation) && !unsafe(p.el)) {
          const transform = p.rx === 0 && p.ry === 0 && p.lift === 0 ? p.originalTransform : `perspective(${settings.perspective}px) translateY(${-p.lift}px) rotateX(${p.rx}deg) rotateY(${p.ry}deg) ${p.originalTransform}`;
          if (!p.el.matches(".react-grid-item") && p.el.style.transform !== transform) p.el.style.transform = transform;
        }
        if (settings.border === "particles") {
          const r = p.rect, perimeter = (r.width + r.height) * 2;
          ctx.save(); ctx.beginPath(); ctx.roundRect(r.left - originX - 1, r.top - originY - 1, r.width + 2, r.height + 2, p.radius); ctx.clip(); ctx.fillStyle = glow; ctx.globalAlpha = .5 * settings.intensity;
          for (let i = 0; i < 3; i++) { const point = roundedPerimeterPoint(r.width, r.height, p.radius, elapsed * 35 * settings.borderSpeed / perimeter + i / 3); ctx.beginPath(); ctx.arc(r.left + point.x - originX, r.top + point.y - originY, 1.5, 0, Math.PI * 2); ctx.fill(); }
          ctx.restore();
        }
      }
      if (button && settings.magnetic) {
        [bx, bvx] = stepSpring(bx, bvx, targetBx, dt); [by, bvy] = stepSpring(by, bvy, targetBy, dt);
        const translate = `${bx}px ${by}px`;
        if (button.style.translate !== translate) button.style.translate = translate;
        moving ||= bvx !== 0 || bvy !== 0 || bx !== targetBx || by !== targetBy;
      }
      drawing = false;
      if (continuous || moving || waves.length || bursts.length) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const resume = () => {
      const running = motionAllowed() && !(settings.pauseHidden && document.hidden) && visible && !document.documentElement.classList.contains("is-color-picking");
      root.dataset.fxMotion = running ? "on" : "off";
      root.dataset.fxStatus = running ? "active" : motionAllowed() ? "paused" : "reduced-motion";
      if (!running) {
        cancelAnimationFrame(raf); raf = 0; last = 0; ctx.clearRect(0, 0, width, height); leave();
        for (const p of panels.values()) { if (!p.el.matches(".react-grid-item")) p.el.style.transform = p.originalTransform; p.rx = p.ry = p.lift = p.vx = p.vy = p.vl = 0; }
        if (button) button.style.removeProperty("translate");
        for (const a of animations) a.cancel(); animations.clear();
      } else if (!raf) { last = 0; resize(); if (continuous) wake(); }
    };
    const rootIntersection = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? true; resume(); });
    const expand = (event: Event) => { const detail = event.target; if (settings.entrances && detail instanceof HTMLDetailsElement && detail.open && !unsafe(detail)) for (const child of [...detail.children].filter(el => el.tagName !== "SUMMARY").slice(0, 6)) animate(child as HTMLElement, [{ opacity: 0, translate: "0 4px" }, { opacity: 1, translate: "0 0" }], { duration: 240 / settings.speed }); };
    root.addEventListener("toggle", expand, true);
    root.addEventListener("change", selection);
    if (preview) rootIntersection.observe(root);
    root.addEventListener("pointermove", move); root.addEventListener("pointerleave", leave); root.addEventListener("click", click);
    document.addEventListener("visibilitychange", resume); media.addEventListener("change", resume);
    window.addEventListener(COLOR_PICKER_ACTIVITY, resume);
    window.addEventListener("scroll", scroll, true); window.addEventListener("resize", resize);
    discover(); resize(); resume();
    return () => {
      alive = false; cancelAnimationFrame(raf); observer.disconnect(); paletteObserver.disconnect(); intersection.disconnect(); rootIntersection.disconnect(); sizeObserver.disconnect();
      root.removeEventListener("toggle", expand, true);
      root.removeEventListener("change", selection);
      root.removeEventListener("pointermove", move); root.removeEventListener("pointerleave", leave); root.removeEventListener("click", click);
      document.removeEventListener("visibilitychange", resume); media.removeEventListener("change", resume); window.removeEventListener("scroll", scroll, true); window.removeEventListener("resize", resize);
      window.removeEventListener(COLOR_PICKER_ACTIVITY, resume);
      for (const a of animations) a.cancel();
      root.querySelectorAll(".fx-ripple-layer").forEach(el => el.remove());
      for (const p of panels.values()) { p.light.remove(); if (!p.el.matches(".react-grid-item")) p.el.style.transform = p.originalTransform; p.el.classList.remove("fx-panel", "fx-hover"); for (const key of ["--fx-x", "--fx-y"]) p.el.style.removeProperty(key); }
      if (button) { button.style.removeProperty("translate"); button.style.removeProperty("scale"); }
      root.querySelectorAll(".fx-control").forEach(el => el.classList.remove("fx-control"));
      ctx.clearRect(0, 0, width, height); root.removeAttribute("data-fx-motion"); root.removeAttribute("data-fx-status");
    };
  }, [settings, preview, paletteKey]);
  useEffect(() => {
    const changed = previousNavigation.current !== navigationKey;
    previousNavigation.current = navigationKey;
    if (!settings.enabled || !settings.navigation) { previousIndicator.current = null; return; }
    const root = host.current;
    const nav = root?.querySelector<HTMLElement>(preview ? ".fx-preview-nav" : ".nynx-hardware-navigation,.page-tabs,.panel-tabs");
    const active = nav?.querySelector<HTMLElement>(".is-active,[aria-pressed=true],[aria-current=page]");
    if (!nav || !active) return;
    const indicator = document.createElement("span"); indicator.className = "fx-nav-indicator"; indicator.setAttribute("aria-hidden", "true");
    nav.classList.add("fx-navigation"); nav.append(indicator);
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let animations: Animation[] = [];
    const position = (transition = false) => {
      const n = nav.getBoundingClientRect(), a = active.getBoundingClientRect();
      const next = { x: a.left - n.left + nav.scrollLeft, y: a.top - n.top + nav.scrollTop, width: a.width, height: a.height };
      indicator.style.cssText = `left:${next.x}px;top:${next.y}px;width:${next.width}px;height:${next.height}px;`;
      if (transition && previousIndicator.current && !(settings.respectReducedMotion && media.matches)) {
        const old = previousIndicator.current;
        animations.push(indicator.animate([{ transform: `translate(${old.x - next.x}px,${old.y - next.y}px) scale(${old.width / next.width},${old.height / next.height})` }, { transform: "none" }], { duration: 280 / settings.speed, easing: "cubic-bezier(.2,.8,.2,1)" }));
        const content = preview ? root?.querySelector<HTMLElement>(".fx-preview-main") : nav.classList.contains('nynx-hardware-navigation') ? root?.querySelector<HTMLElement>('.workspace-center') : nav.nextElementSibling;
        if (content instanceof HTMLElement && !content.closest(".page-map,.map-editor-panel")) animations.push(content.animate([{ opacity: .75, translate: "0 3px" }, { opacity: 1, translate: "0 0" }], { duration: 200 / settings.speed }));
      }
      previousIndicator.current = next;
    };
    const cancel = () => { animations.forEach(animation => animation.cancel()); animations = []; };
    const motionChange = () => { if (settings.respectReducedMotion && media.matches || settings.pauseHidden && document.hidden) cancel(); };
    const observer = new ResizeObserver(() => position()); observer.observe(nav); observer.observe(active);
    const scroll = () => position(); nav.addEventListener('scroll', scroll, { passive: true });
    media.addEventListener("change", motionChange); document.addEventListener("visibilitychange", motionChange);
    position(changed);
    return () => { cancel(); observer.disconnect(); nav.removeEventListener('scroll', scroll); media.removeEventListener("change", motionChange); document.removeEventListener("visibilitychange", motionChange); indicator.remove(); nav.classList.remove("fx-navigation"); };
  }, [navigationKey, settings.enabled, settings.navigation, settings.respectReducedMotion, settings.pauseHidden, settings.speed, preview]);
  return <div ref={host} className={`visual-effects-root${preview ? " is-preview" : ""}`} data-fx-enabled={settings.enabled ? "true" : undefined} data-fx-preview={preview ? "true" : undefined}>
    {children}<canvas ref={canvas} className="fx-canvas" aria-hidden="true" style={headerClearance > 0 ? {clipPath:`inset(${headerClearance}px 0 0)`} : undefined} />
  </div>;
}

