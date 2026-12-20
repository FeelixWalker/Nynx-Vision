import { AdditiveBlending, DoubleSide, NormalBlending, BufferAttribute, BufferGeometry, Color, Mesh, PerspectiveCamera, PlaneGeometry, Points, Scene, ShaderMaterial, WebGLRenderer } from "three";
import { TYPE_VFX, type VfxType } from "./catalog";
import { QUALITY_BUDGETS, type PremiumVfxSettings } from "./settings";
import { AURA_FRAGMENT, AURA_VERTEX, PARTICLE_FRAGMENT, PARTICLE_VERTEX, RIBBON_FRAGMENT, RIBBON_VERTEX } from "./shaders";
import { DISTINCT_MODES, THEME_FRAGMENT, THEME_VERTEX, THEME_PARTICLE_FRAGMENT, THEME_PARTICLE_VERTEX } from './themedShaders';
import { DISCHARGE_VERTEX, DISCHARGE_FRAGMENT } from './premiumDetailShaders';
import { solidParticleGeometry, SOLID_VERTEX, SOLID_FRAGMENT, ROCK_IMPACT_FRAGMENT } from './solidParticles';
import { ELEMENTAL_CURRENT_VERTEX, ELEMENTAL_SPARK_VERTEX } from './elementalCurrents';
import { drawPanelAtmosphere } from './panelAtmosphere';
import { STEEL_COSMOS_FRAGMENT, STEEL_CURRENT_FRAGMENT } from './steelCosmos';

type Resources = { scene: Scene; materials: ShaderMaterial[]; geometries: BufferGeometry[]; lastUsed: number };
type Surface = { canvas: HTMLCanvasElement; ambient?:HTMLCanvasElement; context: CanvasRenderingContext2D; primary: VfxType; secondary: VfxType | null; color: string; speed: number; settings: PremiumVfxSettings; visible: boolean; width: number; height: number; last: number; previous?: HTMLCanvasElement; started: number; focusX: number; focusY: number; anchorAt: number; materialKey: string; heavenly: boolean; secondaryColor?: string; foreground?: Element; host?: Element };
const surfaces = new Map<Element, Surface>();
const scenes = new Map<string, Resources>();
let renderer: WebGLRenderer | undefined;
let camera: PerspectiveCamera;
let resize: ResizeObserver | undefined, visibility: IntersectionObserver | undefined, appearance: MutationObserver | undefined;
let reduced: MediaQueryList | undefined;
let raf = 0, lastTick = 0, costAverage = 0, adaptiveScale = 1;
let failed = false, shutdownTimer: ReturnType<typeof setTimeout> | undefined;
let renderWidth=0,renderHeight=0;
export const fantasyVfxStats = { contexts: 0, active: 0, frames: 0, batches: 0, fps: 0, effectFps: 0, frameMs: 0, geometries: 0, textures: 0, programs: 0, cachedScenes: 0, adaptiveScale: 1, renderedPixels: 0, fallback: false, error: "" };

function release(resource: Resources) {
  resource.materials.forEach(material => material.dispose());
  resource.geometries.forEach(geometry => geometry.dispose());
}
function dispose() {
  cancelAnimationFrame(raf); raf = 0;
  resize?.disconnect(); visibility?.disconnect(); appearance?.disconnect();
  reduced?.removeEventListener("change", resetMotion);
  document.removeEventListener("visibilitychange", visibilityChanged);
  window.removeEventListener("nynx-color-picker-activity", wake);
  scenes.forEach(release); scenes.clear();
  const retiring=renderer; renderer=undefined;
  retiring?.dispose(); retiring?.forceContextLoss();
  renderWidth=renderHeight=0;
  fantasyVfxStats.contexts = fantasyVfxStats.geometries = fantasyVfxStats.textures = fantasyVfxStats.programs = fantasyVfxStats.cachedScenes = fantasyVfxStats.active = 0;
  failed = false; lastTick = 0;
  fantasyVfxStats.fps=fantasyVfxStats.effectFps=0;
}
function palette(surface: Surface) {
  const design = TYPE_VFX[surface.primary], secondary = surface.secondary && surface.settings.secondaryBlend > 0 ? TYPE_VFX[surface.secondary] : null;
  const color = new Color(surface.color);
  return [new Color(design.palette[0]).lerp(color, .82), new Color(design.palette[1]).lerp(color, .55), new Color(design.palette[2]), new Color(secondary ? surface.secondaryColor ?? secondary.palette[0] : design.palette[3])];
}
function build(surface: Surface, contribution = 1): Resources {
  const { settings, primary } = surface;
  const requestedSecondary = surface.settings.secondaryBlend > 0 ? surface.secondary : null;
  const layered = requestedSecondary && !surface.heavenly && (DISTINCT_MODES.has(TYPE_VFX[primary].motion) || DISTINCT_MODES.has(TYPE_VFX[requestedSecondary].motion));
  const secondary = layered ? null : requestedSecondary;
  const design = TYPE_VFX[primary], budget = QUALITY_BUDGETS[settings.quality];
  const distinct = !surface.heavenly && DISTINCT_MODES.has(design.motion);
  const colors = palette(layered ? {...surface, secondary:null} : surface), scene = new Scene();
  const materials: ShaderMaterial[] = [], geometries: BufferGeometry[] = [];
  const uniforms = (layer = 0) => ({
    uTime: { value: 0 }, uMode: { value: surface.heavenly ? 13 : design.motion }, uTurns: { value: surface.heavenly ? 1.8 : design.turns }, uLayer: { value: layer },
    uWidth: { value: design.width * 1.75 * (layer === budget.ribbons - 1 && secondary ? .6 : 1) }, uPace: { value: design.pace },
    uSignature: { value: design.signature }, uGlow: { value: settings.glow / 100 }, uBrightness: { value: settings.brightness / 100 },
    uBlend: { value: secondary ? settings.secondaryBlend / 100 : .08 }, uDpr: { value: budget.dpr }, uDensity: { value: settings.density / 100 },
    uCompact: { value: 0 },
    uDebris: { value: 0 },
    uDetail: { value: settings.ribbonDetail / 100 },
    uOpacity: { value: contribution },
    uShape: { value: surface.heavenly ? 8 : design.shape }, uSecondaryShape: { value: secondary ? TYPE_VFX[secondary].shape : surface.heavenly ? 1 : design.shape },
    uColor0: { value: colors[0].clone() }, uColor1: { value: colors[1].clone() }, uColor2: { value: colors[2].clone() }, uAccent: { value: colors[3].clone() },
  });
  const material = (vertexShader: string, fragmentShader: string, layer = 0) => {
    const compositedFragment = `uniform float uOpacity;\n${fragmentShader}`.replace(/}\s*$/, 'gl_FragColor.a *= uOpacity;\n}');
    const result = new ShaderMaterial({ uniforms: uniforms(layer), vertexShader, fragmentShader:compositedFragment, transparent: true, blending: AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false, defines: { FILAMENTS: Math.max(1, Math.round(budget.filaments * settings.ribbonDetail / 100)) } });
    materials.push(result); return result;
  };
  const aura = new PlaneGeometry(3.3, 3.3); geometries.push(aura);
  const atmosphere = distinct && design.motion!==3 && design.motion!==12 ? material(THEME_VERTEX, design.motion===16 ? STEEL_COSMOS_FRAGMENT : THEME_FRAGMENT) : material(AURA_VERTEX, AURA_FRAGMENT);
  if (distinct && design.motion===7) atmosphere.blending=NormalBlending;
  const atmosphereMesh=new Mesh(aura, atmosphere);
  scene.add(atmosphereMesh);
  if(distinct && design.motion===11) scene.add(new Mesh(aura,material(THEME_VERTEX,ROCK_IMPACT_FRAGMENT)));
  const detailedChannels = distinct && (design.motion===3 || design.motion===9);
  const elemental = distinct && [9,11,12,14,16].includes(design.motion);
  if (!distinct || detailedChannels || elemental) {
  const segments = Math.max(24, Math.round(budget.segments * settings.ribbonDetail / 100));
  const strip = new Float32Array(segments * 18);
  for (let i = 0; i < segments; i++) {
    strip.set([i / segments,-1,0, (i+1)/segments,-1,0, i/segments,1,0, i/segments,1,0, (i+1)/segments,-1,0, (i+1)/segments,1,0], i*18);
  }
  const ribbon = new BufferGeometry(); ribbon.setAttribute("position", new BufferAttribute(strip, 3)); geometries.push(ribbon);
  const layers = design.motion===3 && distinct ? budget.ribbons*2 : elemental ? (design.motion===9 ? 4 : 3) : budget.ribbons;
  for (let layer = 0; layer < layers; layer++) {
    const mat = material(elemental ? ELEMENTAL_CURRENT_VERTEX : detailedChannels ? DISCHARGE_VERTEX : RIBBON_VERTEX, distinct && design.motion===16 ? STEEL_CURRENT_FRAGMENT : detailedChannels && design.motion===3 ? DISCHARGE_FRAGMENT : RIBBON_FRAGMENT, layer);
    if (elemental) { mat.side=DoubleSide;mat.uniforms.uOpacity.value*=design.motion===9 ? .8 : .65; }
    if (secondary && layer === budget.ribbons-1) {
      const weight = settings.secondaryBlend / 50;
      mat.uniforms.uColor0.value.lerp(colors[3],weight);
      mat.uniforms.uColor1.value.lerp(new Color(TYPE_VFX[secondary].palette[1]),weight);
      mat.uniforms.uMode.value = TYPE_VFX[secondary].motion;
      mat.uniforms.uTurns.value = TYPE_VFX[secondary].turns;
    }
    const mesh = new Mesh(ribbon, mat); mesh.frustumCulled = false; scene.add(mesh);
  }
  }
  const themedLimit: Record<number,number> = { 3:90, 7:24, 9:10, 11:7, 12:9, 13:42, 14:9, 16:12 };
  const count = Math.round((distinct ? Math.min(budget.particles, themedLimit[design.motion]) : budget.particles) * settings.density / 100), seeds = new Float32Array(count * 4);
  let randomState = 8171 + design.motion * 739;
  for (let i = 0; i < seeds.length; i++) { randomState = (Math.imul(randomState, 1664525) + 1013904223) | 0; seeds[i] = (randomState >>> 0) / 4294967296; }
  if (distinct && [11,12,16].includes(design.motion)) {
    // A low-discrepancy angle keeps even the compact prefix distributed around the sprite.
    for (let i=0;i<count;i++) seeds[i*4+1]=((i+.5)*.61803398875)%1;
  }
  const particles = new BufferGeometry(); particles.setAttribute("position", new BufferAttribute(new Float32Array(count*3),3)); particles.setAttribute("seed", new BufferAttribute(seeds,4)); geometries.push(particles);
  particles.userData.compactDensity = distinct ? .45 : 1;
  const solid=elemental && design.motion===11;
  const particleMaterial = solid ? material(SOLID_VERTEX,SOLID_FRAGMENT) : distinct && design.motion!==3 ? material(THEME_PARTICLE_VERTEX,THEME_PARTICLE_FRAGMENT) : material(PARTICLE_VERTEX,PARTICLE_FRAGMENT);
  if (distinct && design.motion===3) {
    particleMaterial.uniforms.uShape.value=1;
    particleMaterial.uniforms.uSecondaryShape.value=1;
  }
  if (distinct && [7,9,11,12,14,16].includes(design.motion)) particleMaterial.blending=NormalBlending;
  if(solid) {
    particleMaterial.side=DoubleSide;
    const chunks=solidParticleGeometry(design.motion,count);geometries.push(chunks);
    const mesh=new Mesh(chunks,particleMaterial);mesh.frustumCulled=false;scene.add(mesh);
    if(design.motion===11){
      const fragments=solidParticleGeometry(11,Math.round(28*settings.density/100));geometries.push(fragments);
      const fragmentMaterial=material(SOLID_VERTEX,SOLID_FRAGMENT);fragmentMaterial.blending=NormalBlending;
      fragmentMaterial.uniforms.uDebris.value=1;
      const debris=new Mesh(fragments,fragmentMaterial);debris.frustumCulled=false;scene.add(debris);
    }
  }else if(!(distinct && [9,12,14,16].includes(design.motion))){
    const cloud = new Points(particles, particleMaterial); cloud.frustumCulled = false; scene.add(cloud);
  }
  if (elemental) {
    const sparkleCount=Math.round(Math.min(budget.particles,80)*settings.density/100);
    const sparkleSeeds=new Float32Array(sparkleCount*4);
    for(let i=0;i<sparkleSeeds.length;i++){randomState=(Math.imul(randomState,1664525)+1013904223)|0;sparkleSeeds[i]=(randomState>>>0)/4294967296;}
    const sparkleGeometry=new BufferGeometry();
    sparkleGeometry.setAttribute('position',new BufferAttribute(new Float32Array(sparkleCount*3),3));
    sparkleGeometry.setAttribute('seed',new BufferAttribute(sparkleSeeds,4));
    sparkleGeometry.userData.compactDensity=.45;geometries.push(sparkleGeometry);
    const motes=material(ELEMENTAL_SPARK_VERTEX,PARTICLE_FRAGMENT);
    if(design.motion===16){motes.uniforms.uColor0.value.lerp(new Color('#ffffff'),.8);motes.uniforms.uColor1.value.copy(motes.uniforms.uColor0.value);}
    const sparks=new Points(sparkleGeometry,motes);sparks.frustumCulled=false;scene.add(sparks);
  }
  if (layered && requestedSecondary) {
    const blend=settings.secondaryBlend/100;
    const companion=build({...surface,primary:requestedSecondary,secondary:null,color:surface.secondaryColor ?? TYPE_VFX[requestedSecondary].palette[0],settings:{...settings,density:settings.density*.55,secondaryBlend:0}},blend);
    // One scene, clock and sprite anchor; the secondary atmosphere stays behind the primary.
    for (const child of [...companion.scene.children]) {child.renderOrder=-1;scene.add(child);}
    materials.push(...companion.materials);geometries.push(...companion.geometries);
  }
  return { scene, materials, geometries, lastUsed: performance.now() };
}
function keyFor(surface: Surface) {
  return surface.materialKey;
}
function resourceFor(surface: Surface) {
  const key = keyFor(surface);
  let resource = scenes.get(key);
  if (!resource) { resource = build(surface); scenes.set(key,resource); }
  resource.lastUsed = performance.now(); return resource;
}
function paused() { return document.hidden || document.documentElement.classList.contains("is-color-picking"); }
function refreshAnchor(surface: Surface, now: number) {
  if(surface.anchorAt && now-surface.anchorAt<500) return;
  surface.anchorAt=now;
  const layer=surface.canvas.parentElement, parent=layer?.parentElement;
  if (layer?.classList.contains("optic-aura")) return;
  const image=parent?.querySelector(".sprite-image-frame,.sprite-fallback") ?? parent?.querySelector(".pokemon-sprite") ?? parent?.querySelector("img");
  if(!image || !layer || !parent) return;
  const rect=layer.getBoundingClientRect(), sprite=image.getBoundingClientRect();
  if(surface.ambient && rect.width && rect.height){
    const scale=Math.min(devicePixelRatio || 1,1.5,1024/rect.width,512/rect.height);
    const w=Math.max(1,Math.round(rect.width*scale)),h=Math.max(1,Math.round(rect.height*scale));
    if(surface.ambient.width!==w)surface.ambient.width=w;
    if(surface.ambient.height!==h)surface.ambient.height=h;
  }
  if(rect.width && rect.height && sprite.width && sprite.height) {
    // Bound both the GPU surface and its composition to the individual sprite, not the card.
    const scaleX=layer.clientWidth/rect.width, scaleY=layer.clientHeight/rect.height;
    const slot=image.closest('.vfx-sprite-slot');
    const slotRect=slot?.getBoundingClientRect();
    const width=Math.min(slotRect ? slotRect.width*scaleX : layer.clientWidth,384,Math.max(48,sprite.width*scaleX*2.1));
    const height=Math.min(slotRect ? slotRect.height*scaleY : layer.clientHeight,384,Math.max(48,sprite.height*scaleY*2.1));
    const x=(sprite.x+sprite.width/2-rect.x)*scaleX, y=(sprite.y+sprite.height/2-rect.y)*scaleY;
    const left=Math.max(0,Math.min(layer.clientWidth-width,x-width/2));
    const top=Math.max(0,Math.min(layer.clientHeight-height,y-height/2));
    for(const [key,value] of [["left",left],["top",top],["width",width],["height",height]] as const) {
      const next=`${Math.round(value)}px`, property=`--vfx-${key}`;
      if(surface.canvas.style.getPropertyValue(property)!==next) surface.canvas.style.setProperty(property,next);
    }
    surface.focusX=Math.max(0,Math.min(1,(x-left)/width));
    surface.focusY=Math.max(0,Math.min(1,(y-top)/height));
    let foreground: Element=image;
    while(foreground.parentElement && foreground.parentElement!==parent) foreground=foreground.parentElement;
    if(surface.foreground!==foreground) {
      surface.foreground?.classList.remove("nynx-vfx-foreground","nynx-vfx-static-foreground");
      surface.foreground=foreground;
      if(getComputedStyle(foreground).position==="static") foreground.classList.add("nynx-vfx-static-foreground");
      foreground.classList.add("nynx-vfx-foreground");
    }
    parent.classList.add("nynx-vfx-host"); surface.host=parent;
  }
}
function wake() { if (!raf && surfaces.size && !paused()) raf = requestAnimationFrame(tick); }
function visibilityChanged() {
  if(document.hidden) {cancelAnimationFrame(raf);raf=0;lastTick=0;fantasyVfxStats.fps=fantasyVfxStats.effectFps=0;}
  else wake();
}
function resetMotion() { surfaces.forEach(surface => { surface.last = 0; surface.previous=undefined; }); wake(); }
function fallback(surface: Surface, seconds: number) {
  // Lower-capability fallback keeps continuous magical currents, not physical fire footage.
  const c = surface.context, w = surface.width, h = surface.height, colors = TYPE_VFX[surface.primary].palette;
  c.clearRect(0,0,w,h); c.globalCompositeOperation="lighter";
  for (let layer=0;layer<2;layer++) {
    c.beginPath();
    for(let i=0;i<=70;i++) {
      const t=i/70, a=t*Math.PI*2*TYPE_VFX[surface.primary].turns+seconds*.4+layer*Math.PI;
      const x=w*surface.focusX+Math.cos(a)*Math.min(w,h)*.3, y=h*surface.focusY+(t-.5)*h*.68;
      if (!i) c.moveTo(x,y); else c.lineTo(x,y);
    }
    c.strokeStyle=layer ? colors[3] : surface.color; c.shadowColor=c.strokeStyle; c.shadowBlur=8; c.lineWidth=3; c.globalAlpha=.65; c.stroke();
    c.strokeStyle=colors[2]; c.lineWidth=.8; c.shadowBlur=2; c.stroke();
  }
  c.globalCompositeOperation="source-over"; c.shadowBlur=0; c.globalAlpha=1;
}
function tick(now: number) {
  raf = 0; if (paused()) { fantasyVfxStats.fps=fantasyVfxStats.effectFps=0;lastTick=0;return; }
  const start = performance.now();
  const active = [...surfaces.values()].filter(s => s.visible && s.width && s.height && s.canvas.checkVisibility({opacityProperty:true,visibilityProperty:true}));
  fantasyVfxStats.active = active.length;
  if (!active.length) {fantasyVfxStats.fps=fantasyVfxStats.effectFps=0;lastTick=0;return;}
  const groups = new Map<string, Surface[]>();
  for (const surface of active) {
    refreshAnchor(surface,now);
    const still = reduced?.matches || surface.settings.reducedMotion;
    if (still && surface.last && !surface.previous) continue;
    const fps=Math.min(QUALITY_BUDGETS[surface.settings.quality].fps, surface.width<=192 || active.length>8 ? 30 : 60);
    if (!still && now-surface.last<1000/fps-1) continue;
    const key = `${keyFor(surface)}:${surface.speed}:${surface.width}:${surface.height}:${surface.focusX.toFixed(2)}:${surface.focusY.toFixed(2)}`;
    const group = groups.get(key) ?? []; group.push(surface); groups.set(key,group);
  }
  const batches = [...groups.values()].sort((a,b)=>a[0].last-b[0].last);
  let rendered = 0, pixels = 0, fpsTotal = 0, fpsSamples = 0;
  const tiles:{group:Surface[];seconds:number;x:number;y:number;width:number;height:number}[]=[];
  const atlasSize=1024;
  let tileX=0,tileY=0,rowHeight=0;
  if(renderer && !failed){
    if(renderWidth!==atlasSize || renderHeight!==atlasSize){renderer.setSize(atlasSize,atlasSize,false);renderWidth=renderHeight=atlasSize;}
    renderer.setScissorTest(false);renderer.clear();renderer.setScissorTest(true);
  }
  for (const group of batches) {
    if (rendered >= 16 || (rendered >= 4 && (performance.now()-start > 8 || pixels > 750000))) break;
    const sample = group[0], still = reduced?.matches || sample.settings.reducedMotion;
    if(sample.last && !still) { fpsTotal+=1000/(now-sample.last); fpsSamples++; }
    const seconds = (still ? 4.2 : now/1000)*sample.speed/100*sample.settings.speed/100;
    if (renderer && !failed) {
      const resource = resourceFor(sample);
      const width=Math.min(512,Math.max(1,Math.round(sample.width*adaptiveScale))), height=Math.min(512,Math.max(1,Math.round(sample.height*adaptiveScale)));
      if(tileX+width>atlasSize){tileX=0;tileY+=rowHeight;rowHeight=0;}
      if(tileY+height>atlasSize)break;
      renderer.setViewport(tileX,atlasSize-tileY-height,width,height);
      renderer.setScissor(tileX,atlasSize-tileY-height,width,height);
      camera.aspect = sample.width/sample.height;
      // Wide cards use the same centered composition; narrow panels increase camera distance.
      camera.position.z = camera.aspect < .85 ? 4.1/camera.aspect*.85 : 4.1;
      camera.updateProjectionMatrix();
      camera.setViewOffset(sample.width,sample.height,sample.width*(.5-sample.focusX),sample.height*(.5-sample.focusY),sample.width,sample.height);
      const compact = Math.min(sample.canvas.clientWidth,sample.canvas.clientHeight) < 110;
      resource.materials.forEach(mat=>{ mat.uniforms.uTime.value=seconds; mat.uniforms.uDpr.value=QUALITY_BUDGETS[sample.settings.quality].dpr*adaptiveScale; mat.uniforms.uCompact.value=compact ? 1 : 0; });
      for (const points of resource.geometries.filter(geometry=>geometry.hasAttribute('seed'))) {
        points.setDrawRange(0,Math.round(points.getAttribute('position').count*(compact ? points.userData.compactDensity ?? 1 : 1)));
      }
      for(const geometry of resource.geometries) {
        if('instanceCount' in geometry && geometry.userData.solidCount!==undefined)
          geometry.instanceCount=Math.round(geometry.userData.solidCount*(compact ? .6 : 1));
      }
      renderer.clear(); renderer.render(resource.scene,camera);
      tiles.push({group,seconds,x:tileX,y:tileY,width,height});
      tileX+=width;rowHeight=Math.max(rowHeight,height);
      pixels+=width*height;
    }else tiles.push({group,seconds,x:0,y:0,width:sample.width,height:sample.height});
    rendered++; fantasyVfxStats.batches++;
  }
  // Finish every GPU tile before copying: no resize or new GPU writes between
  // panel copies, avoiding a separate GPU synchronization for each card.
  for(const {group,seconds,x,y,width,height} of tiles){
    for (const target of group) {
      if (!renderer || failed) fallback(target,seconds);
      else {
        const c=target.context; c.clearRect(0,0,target.width,target.height);
        const blend=target.previous ? Math.min(1,(now-target.started)/350) : 1;
        if(target.previous && blend<1) { c.globalAlpha=1-blend; c.drawImage(target.previous,0,0,target.width,target.height); }
        const compact=Math.min(target.canvas.clientWidth,target.canvas.clientHeight)<110;
        c.globalAlpha=blend*(compact ? .48 : .8); c.drawImage(renderer.domElement,x,y,width,height,0,0,target.width,target.height); c.globalAlpha=1;
        if(blend>=1) target.previous=undefined;
      }
      if(target.ambient)drawPanelAtmosphere(target.ambient,target.primary,target.color,seconds,target.settings.density/100,target.settings.brightness/100,target.settings.glow/100);
      target.canvas.dataset.vfxRenderer=renderer && !failed ? "webgl" : "fallback";
      target.canvas.dataset.vfxType=target.primary;
      target.canvas.dataset.vfxSecondary=target.secondary ?? "";
      target.last=now;
    }
  }
  if(fpsSamples) fantasyVfxStats.effectFps=fantasyVfxStats.effectFps*.92+(fpsTotal/fpsSamples)*.08;
  fantasyVfxStats.renderedPixels=pixels;
  const elapsed=performance.now()-start;
  costAverage=costAverage*.95+elapsed*.05;
  if (costAverage>15) adaptiveScale=Math.max(.6,adaptiveScale-.005);
  else if(costAverage<7) adaptiveScale=Math.min(1,adaptiveScale+.002);
  const activeKeys=new Set(active.map(keyFor));
  for(const [key,resource] of scenes) if(!activeKeys.has(key) && (now-resource.lastUsed>3000 || scenes.size>32)) { release(resource); scenes.delete(key); }
  fantasyVfxStats.frames++;
  if(lastTick) fantasyVfxStats.fps=fantasyVfxStats.fps*.92+(1000/(now-lastTick))*.08;
  lastTick=now; fantasyVfxStats.frameMs=costAverage; fantasyVfxStats.adaptiveScale=adaptiveScale;
  fantasyVfxStats.cachedScenes=scenes.size;
  if(renderer) { fantasyVfxStats.geometries=renderer.info.memory.geometries; fantasyVfxStats.textures=renderer.info.memory.textures; fantasyVfxStats.programs=renderer.info.programs?.length ?? 0; }
  const pending=batches.length>rendered || active.some(s=>!(reduced?.matches || s.settings.reducedMotion) || s.previous);
  if(pending) raf=requestAnimationFrame(tick);
  else { fantasyVfxStats.fps=fantasyVfxStats.effectFps=0;lastTick=0; }
}
function initialize() {
  if(resize) return;
  try {
    renderer=new WebGLRenderer({alpha:true,antialias:false,preserveDrawingBuffer:false,powerPreference:"default",depth:false,stencil:false});
    const created=renderer;
    failed=false; fantasyVfxStats.fallback=false; fantasyVfxStats.error="";
    renderer.setClearColor(0,0); renderer.setPixelRatio(1);
    renderer.debug.onShaderError=(gl,_program,vertex,fragment)=>{ failed=true; fantasyVfxStats.fallback=true; fantasyVfxStats.error=`${gl.getShaderInfoLog(vertex)} ${gl.getShaderInfoLog(fragment)}`; wake(); };
    renderer.domElement.addEventListener("webglcontextlost",()=>{if(renderer!==created)return;failed=true;fantasyVfxStats.fallback=true;wake();});
    renderer.domElement.addEventListener("webglcontextrestored",()=>{if(renderer!==created)return;failed=false;fantasyVfxStats.fallback=false;resetMotion();});
    camera=new PerspectiveCamera(45,1,.1,20); camera.position.z=4.1;
    fantasyVfxStats.contexts=1;
  } catch(error) { failed=true; fantasyVfxStats.fallback=true; fantasyVfxStats.error=String(error); }
  resize=new ResizeObserver(entries=>{
    for(const entry of entries) {
      const surface=surfaces.get(entry.target); if(!surface) continue;
      const rect=entry.contentRect, budget=QUALITY_BUDGETS[surface.settings.quality];
      const aura = surface.canvas.parentElement?.classList.contains("optic-aura");
      const solidSampling=aura ? 1.5 : ["Dragon","Rock","Ground"].includes(surface.primary) ? 1.5 : 1;
      const scale=Math.min(Math.max(devicePixelRatio || 1,solidSampling),budget.dpr,512/Math.max(1,rect.width),512/Math.max(1,rect.height));
      surface.width=Math.max(1,Math.round(rect.width*scale)); surface.height=Math.max(1,Math.round(rect.height*scale));
      if (aura && surface.ambient) {
        surface.ambient.width=surface.width;
        surface.ambient.height=surface.height;
      }
      surface.canvas.width=surface.width; surface.canvas.height=surface.height; surface.last=0;
      if(surface.previous) surface.context.drawImage(surface.previous,0,0,surface.width,surface.height);
    }
    wake();
  });
  visibility=new IntersectionObserver(entries=>{for(const entry of entries) {const s=surfaces.get(entry.target);if(s) s.visible=entry.isIntersecting;}wake();});
  appearance=new MutationObserver(wake); appearance.observe(document.documentElement,{attributes:true,subtree:true,attributeFilter:["class","style","data-tier-particles"]});
  reduced=matchMedia("(prefers-reduced-motion: reduce)"); reduced.addEventListener("change",resetMotion);
  document.addEventListener("visibilitychange",visibilityChanged); window.addEventListener("nynx-color-picker-activity",wake);
}
export function registerFantasyVfx(canvas: HTMLCanvasElement, primary: VfxType, secondary: VfxType | null, color: string, speed: number, settings: PremiumVfxSettings, heavenly=false, secondaryColor?: string, ambient?:HTMLCanvasElement) {
  const context=canvas.getContext("2d"); if(!context) return ()=>{};
  clearTimeout(shutdownTimer); initialize();
  let previous: HTMLCanvasElement | undefined;
  if(!settings.reducedMotion && !reduced?.matches && canvas.dataset.vfxRenderer && canvas.width && canvas.height) { previous=document.createElement("canvas"); previous.width=canvas.width;previous.height=canvas.height;previous.getContext("2d")?.drawImage(canvas,0,0); }
  const materialKey=JSON.stringify([primary,secondary,color,settings,heavenly,secondaryColor]);
  const surface: Surface={canvas,ambient,context,primary,secondary,color,speed,settings,visible:false,width:0,height:0,last:0,previous,started:performance.now(),focusX:.5,focusY:.5,anchorAt:0,materialKey,heavenly,secondaryColor};
  surfaces.set(canvas,surface); resize!.observe(canvas); visibility!.observe(canvas); wake();
  return ()=>{
    resize?.unobserve(canvas); visibility?.unobserve(canvas); surfaces.delete(canvas);
    if(![...surfaces.values()].some(s=>s.foreground===surface.foreground)) surface.foreground?.classList.remove("nynx-vfx-foreground","nynx-vfx-static-foreground");
    if(![...surfaces.values()].some(s=>s.host===surface.host)) surface.host?.classList.remove("nynx-vfx-host");
    if(!surfaces.size) {
      cancelAnimationFrame(raf);raf=0;fantasyVfxStats.active=0;fantasyVfxStats.fps=fantasyVfxStats.effectFps=0;
      shutdownTimer=setTimeout(()=>{if(!surfaces.size) {dispose();resize=undefined;visibility=undefined;appearance=undefined;}},250);
    }
  };
}
