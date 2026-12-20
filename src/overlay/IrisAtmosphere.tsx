import { createIrisLight } from "./irisLight";
import { memo, useEffect, useRef } from 'react';
import type { IrisType } from './irisTypes';

type Props = { type: IrisType; accent: string; trim: string; enabled: boolean };
const tau = Math.PI * 2;
const wave = Math.sin;
const noise = (n:number) => (wave(n * 71.29 + 3.72) * 1747.3 % 1 + 1) % 1;

// One small field for the whole window. All coordinates are in CSS pixels.
export const IrisAtmosphere = memo(function IrisAtmosphere({type, accent, trim, enabled}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const root = canvas?.parentElement;
    const c = canvas?.getContext('2d');
    if (!canvas || !root || !c || !enabled) return;
    const lightField=createIrisLight(canvas,root,c,type,accent,trim);
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let w=0,h=0,frame=0,last=0,x=-500,y=-500,click=-5000,ox=0,oy=0,active=true;
    let settle=0;
    const fitBuffer=()=>{
      if (!w || !h) return;
      const ratio=Math.min(devicePixelRatio,1.6);
      const width=Math.round(w*ratio),height=Math.round(h*ratio);
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
      c.setTransform(width/w,0,0,height/h,0,0);
    };
    const resize = new ResizeObserver(([entry]) => {
      const first=!w||!h;
      w=entry.contentRect.width; h=entry.contentRect.height;
      clearTimeout(settle);
      if(!w||!h)return;
      if(first)fitBuffer();
      else {
        c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
        settle=window.setTimeout(fitBuffer,115);
      }
    });
    const move = (e:PointerEvent) => {
      const box=canvas.getBoundingClientRect();
      x=(e.clientX-box.left)*w/box.width; y=(e.clientY-box.top)*h/box.height;
    };
    const leave=()=>{x=y=-500};
    const press=(e:PointerEvent)=>{move(e);click=performance.now();ox=x;oy=y};
    const path = (points:number[], solid=false) => {
      c.beginPath(); c.moveTo(points[0],points[1]);
      for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
      if(solid)c.fill();else c.stroke();
    };
    const ring=(r:number,b=1)=>{c.beginPath();c.ellipse(0,0,r,r*b,0,0,tau);c.stroke()};
    // Reuse the falloff bitmap rather than applying a blur to every particle.
    const halo=document.createElement('canvas');
    halo.width=halo.height=48;
    const light=halo.getContext('2d')!;
    const falloff=light.createRadialGradient(24,24,0,24,24,24);
    falloff.addColorStop(0,accent+'cc');falloff.addColorStop(.34,accent+'55');falloff.addColorStop(1,accent+'00');
    light.fillStyle=falloff;light.fillRect(0,0,48,48);
    const draw=(now:number)=>{
      frame=requestAnimationFrame(draw);
      if(now-last<32 || !w || !h)return;
      last=now;
      const t=now*.001;
      c.clearRect(0,0,w,h);
      c.lineCap='round';c.lineJoin='round';
      const count=Math.min(94,Math.ceil(w*h/4600));
      const age=(now-click)/640;
      const burst=age<1?10:0;
      for(let i=0;i<count+burst;i++){
        const hit=i>=count, u=noise(i), v=noise(i+100), k=noise(i+200);
        const a=(t*(.09+.15*k)+v)%1;
        const theta=u*tau+t*.38;
        let px=u*w+9*wave(theta),py=(1-a)*h;
        const size=1.35+k*2.75;
        switch(type){
          case 'flying':case 'dragon':case 'fighting':px=a*w;py=v*h-a*(type==='flying'?52:18);break;
          case 'ice':case 'grass':case 'rock':case 'ground':py=a*h;px+=11*wave(a*6+v*7);break;
          case 'psychic':case 'ghost':case 'dark':px+=22*wave(a*7+k*5);py+=12*wave(t+u*17);break;
          case 'bug':px+=18*wave(t*2+v*16);py+=11*wave(t*1.4+theta);break;
        }
        if(hit){const d=(1-(1-age)**3)*(18+40*k);px=ox+d*Math.cos(u*tau);py=oy+d*wave(u*tau)}
        const pull=Math.max(0,1-Math.hypot(x-px,y-py)/95);
        c.save();
        c.translate(px+(x-px)*pull*.28,py+(y-py)*pull*.28);
        c.strokeStyle=c.fillStyle=i%4===0?trim:accent;
        c.globalAlpha=hit?(1-age)*.84:Math.min(.86,(.22+.28*k+.5*pull)*wave(a*Math.PI));
        c.scale(size,size);c.lineWidth=.85/size;
        if (hit || pull>.2 || ['ghost','electric','bug','fairy','fire','psychic'].includes(type)) {
          const r=type==='ghost'?5.5:3.2;
          c.drawImage(halo,-r,-r,2*r,2*r);
        }
        switch(type){
          case 'electric': {
            const phase=(t*.65+v)%1;
            if(!hit&&phase>.33){path([-1,0,1,0]);break}
            c.globalAlpha*=hit?1:1-phase*3;
            c.rotate(theta);
            c.lineWidth=1.2/size;
            const j=wave(t*26+i)*.6;
            path([-8,0,-3,-1+j,-1,-.4,-2,1,3,-.6,2,.6+j,7,0]);
            c.lineWidth=.65/size;path([-3,-1+j,-1,-2,1,-2+j,4,-3]);break;
          }
          case 'fire':c.rotate(.3*wave(t*4+v*8));c.beginPath();c.moveTo(0,-2.8);c.quadraticCurveTo(-1.6,1.6,0,1);c.quadraticCurveTo(1,1,.15,-1.3);c.fill();break;
          case 'water':ring(.65+a);c.beginPath();c.arc(0,0,.4+a,3.6,4.6);c.stroke();break;
          case 'poison':ring(.5+k);c.translate(1,-1.8);ring(.34);break;
          case 'ghost':c.beginPath();c.moveTo(0,2);c.bezierCurveTo(-2,-1,2,-1,wave(t*3+i),-4);c.bezierCurveTo(-3,0,1,-1,0,2);c.fill();break;
          case 'ice':c.rotate(theta);for(let j=0;j<3;j++){path([-1.5,0,1.5,0]);c.rotate(Math.PI/3)}break;
          case 'grass':c.rotate(t+u*9);c.beginPath();c.moveTo(0,-2);c.quadraticCurveTo(1.6,.1,0,2);c.quadraticCurveTo(-1.6,0,0,-2);c.fill();path([0,2,0,2.8]);break;
          case 'psychic':c.rotate(theta);ring(2,.45);c.fillRect(-.32,-.32,.64,.64);break;
          case 'steel':c.rotate(theta);path([-1,0,0,-1,1,0,0,1,-1,0]);path([-2,0,2,0]);break;
          case 'fighting':path([-4,1,1,-1,0,0],true);path([-2,1.6,.6,.5]);break;
          case 'ground':c.rotate(.26);c.fillRect(-1.2,-.32,2.4,.64);c.fillRect(2,0,.5,.5);break;
          case 'rock':c.rotate(theta);path([-1,-1,.4,-1,1,.3,0,1,-1.4,.2],true);break;
          case 'dragon':path([-3,-1,0,0,-2,1,2,0],true);path([0,-1,3,0,1,1]);break;
          case 'dark':c.rotate(theta);c.beginPath();c.arc(0,0,1.45,.8,5.4);c.quadraticCurveTo(-1,0,1,1);c.fill();break;
          case 'bug':c.globalAlpha*=.6+.4*wave(t*4+i);c.beginPath();c.arc(0,0,.8,0,tau);c.fill();c.globalAlpha*=.28;ring(1.6);break;
          case 'fairy':c.rotate(theta*.4);path([0,-2,.36,-.36,1.7,0,.36,.36,0,2,-.36,.36,-1.7,0,-.36,-.36],true);break;
          case 'flying':c.beginPath();c.moveTo(-5,.6);c.quadraticCurveTo(-2,1,2,-1);c.stroke();break;
          case 'normal':ring(.85);break;
        }
        c.restore();
      }
      lightField.paint(t,x,y);
    };
    const sync=()=>{
      cancelAnimationFrame(frame);
      if(active&&!document.hidden&&!motion.matches)frame=requestAnimationFrame(draw);
      else c.clearRect(0,0,w,h);
    };
    const observer=new IntersectionObserver(entries=>{active=entries[0].isIntersecting;sync()});
    observer.observe(canvas);resize.observe(canvas);
    motion.addEventListener('change',sync);document.addEventListener('visibilitychange',sync);
    root.addEventListener('pointermove',move);root.addEventListener('pointerleave',leave);root.addEventListener('pointerdown',press);
    sync();
    return ()=>{
      clearTimeout(settle);
      lightField.dispose();observer.disconnect();resize.disconnect();cancelAnimationFrame(frame);
      motion.removeEventListener('change',sync);document.removeEventListener('visibilitychange',sync);
      root.removeEventListener('pointermove',move);root.removeEventListener('pointerleave',leave);root.removeEventListener('pointerdown',press);
    };
  },[type,accent,trim,enabled]);
  return enabled?<canvas className="iris-atmosphere" ref={ref} aria-hidden="true"/>:null;
});
