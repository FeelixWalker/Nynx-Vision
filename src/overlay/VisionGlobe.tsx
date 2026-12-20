import { memo, useEffect, useRef } from "react";
import globe from "../assets/brand/orbit-globe.webp";
import lids from "../assets/brand/orbit-lids.webp";

// Fixations in radians. The last fixation meets the first across the loop.
const fixations = [
  [0,0,0,.1], [1.32,-.157,.034,.145], [1.62,-.151,.03,.07],
  [3.22,.19,-.048,.184], [3.56,.18,-.045,.08], [4.84,.116,.062,.115],
  [6.14,.008,.014,.136], [8.55,-.19,-.052,.16], [8.96,-.18,-.05,.08],
  [10.3,-.06,.06,.132], [11.33,.144,.036,.156], [13.6,.05,-.047,.12],
  [15.56,-.11,.008,.135], [16.9,0,0,.12]
];
const blinks = [2.66,6.07,9.7,10.16,14.88,17.72];
function ease(t:number) {
  const x = Math.min(1, Math.max(0,t));
  return x*x*x*(10+x*(6*x-15));
}
function pose(seconds:number) {
  const t = seconds % 18.6;
  let yaw = 0, pitch = 0;
  for (const [start,x,y,duration] of fixations) {
    if (start > t) break;
    const w = ease((t-start)/duration);
    yaw += (x-yaw)*w;
    pitch += (y-pitch)*w;
  }
  const drift = t*2*Math.PI/18.6;
  yaw += .0026*Math.sin(9*drift);
  pitch += .0017*Math.sin(13*drift);
  const age = t - (blinks.find(b=>t>=b && t<b+.32) ?? -1);
  const frame = Math.round(15*ease(Math.min(age/.104,(.32-age)/.18)));
  return { yaw, pitch, frame, seconds, fast: age<.36 || fixations.some(([s,,,d])=>t>s-.055 && t<s+d) || blinks.some(b=>t>b-.055 && t<b) };
}
type Pose = ReturnType<typeof pose>;
type Renderer = { tint?:(color:number[])=>void; draw:(p:Pose)=>void; dispose:()=>void };

const fragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D sphere, shutter;
uniform vec4 rotation;
uniform vec3 tint;
uniform float frame, time;
void main(){
  vec2 p=(uv-.5)*vec2(320.,160.);
  // Inverse yaw and pitch at the visible intersection with the eyeball.
  float z=sqrt(max(0.,142.*142.-dot(p,p)));
  vec2 local=vec2(p.x*rotation.x-z*rotation.y,
    p.y*rotation.z-(p.x*rotation.y+z*rotation.x)*rotation.w);
  // Extend the vascular bed around the sides, past the maximum exposed arc.
  vec2 samplePoint=local;
  samplePoint.x-=sign(local.x)*.32*max(0.,abs(local.x)-57.);
  vec4 tissue=texture2D(sphere,.5+samplePoint/vec2(320.,147.));
  float red=max(0.,tissue.r-max(tissue.g,tissue.b));
  float r=length(local);
  float pulse=pow(.5+.5*cos(.17*r+time*2.35+sin(local.y*.08)),5.);
  vec3 color=(tissue.rgb-vec3(red,0.,0.))*1.23
    +red*tint*(1.35+smoothstep(54.,64.,r)*(.55+pulse*1.6));
  color+=vec3(.073,.084,.108)*(1.-tissue.a);
  float edge=length(p/vec2(136.,65.));
  color*=1.-.74*smoothstep(.57,1.,edge);
  // The housing and its occlusion stay in camera space through every saccade.
  vec2 tile=vec2(mod(frame,4.),floor(frame/4.));
  vec4 lid=texture2D(shutter,(tile+clamp(uv,.0014,.9986))*.25);
  gl_FragColor=vec4(lid.rgb*1.36,lid.a)+vec4(color,1.)*(1.-lid.a)*(1.-smoothstep(.953,1.,edge));
}`;

function hardware(gl:WebGLRenderingContext, images:HTMLImageElement[], tint:number[]):Renderer {
  const program = gl.createProgram()!;
  function attach(type:number,source:string) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER,"attribute vec2 p; varying vec2 uv; void main(){uv=.5+p*vec2(.5,-.5);gl_Position=vec4(p,0.,1.);}");
  attach(gl.FRAGMENT_SHADER,fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) || "Vision eye shader");
  gl.useProgram(program);
  const uniform = (name:string)=>gl.getUniformLocation(program,name);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program,"p");
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,1);
  const textures = images.map((image,i)=>{
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+i);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    for (const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.uniform1i(uniform(i ? "shutter":"sphere"),i);
    return tex;
  });
  const color=uniform("tint");
  gl.uniform3fv(color,tint);
  const rot=uniform("rotation"), tile=uniform("frame"), time=uniform("time");
  return {
    tint(next){gl.uniform3fv(color,next)},
    draw({yaw,pitch,frame,seconds}){
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.uniform4f(rot,Math.cos(yaw),Math.sin(yaw),Math.cos(pitch),Math.sin(pitch));
      gl.uniform1f(tile,frame);
      gl.uniform1f(time,seconds);
      gl.drawArrays(gl.TRIANGLES,0,3);
    },
    dispose(){
      textures.forEach(tex=>gl.deleteTexture(tex));
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    }
  };
}

// Software rendering for machines with GPU acceleration disabled. Cache the
// sphere intersections and sample both the vessels and iris from one map.
function software(canvas:HTMLCanvasElement,[eye,lid]:HTMLImageElement[],tint:number[]):Renderer {
  const ctx=canvas.getContext("2d")!;
  const map=document.createElement("canvas");
  map.width=eye.width; map.height=eye.height;
  const m=map.getContext("2d")!;
  m.drawImage(eye,0,0);
  const src=m.getImageData(0,0,map.width,map.height).data;
  for(let i=0;i<src.length;i+=4){
    const red=Math.max(0,src[i]-Math.max(src[i+1],src[i+2]));
    src[i]-=red;
    for(let k=0;k<3;k++) src[i+k]=src[i+k]*1.23+tint[k]*red*1.5;
  }
  const surface=ctx.createImageData(320,160);
  const points:number[]=[];
  for(let y=-80;y<80;y++) for(let x=-160;x<160;x++){
    if((x/133)**2+(y/64)**2<=1) points.push(((y+80)*320+x+160)*4,x,y,Math.sqrt(142**2-x*x-y*y));
  }
  const normals=new Float32Array(points);
  return {
    draw({yaw,pitch,frame}){
      const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch);
      for(let i=0;i<normals.length;i+=4){
        const x=normals[i+1],y=normals[i+2],z=normals[i+3],out=normals[i];
        const lx=x*c-z*s;
        const u=Math.floor((.5+(lx-Math.sign(lx)*.32*Math.max(0,Math.abs(lx)-57))/320)*map.width);
        const v=Math.floor((.5+(y*a-(x*s+z*c)*b)/147)*map.height);
        const j=(u+map.width*v)*4;
        const alpha=(src[j+3]||0)/255;
        for(let k=0;k<3;k++) surface.data[out+k]=alpha*(src[j+k]||0)+(1-alpha)*(18+4*k);
        surface.data[out+3]=255;
      }
      ctx.putImageData(surface,0,0);
      ctx.drawImage(lid,frame%4*768,Math.floor(frame/4)*384,768,384,0,0,320,160);
    },
    dispose(){}
  };
}

export const VisionGlobe=memo(function VisionGlobe({motion,accent}:{motion:boolean;accent:string}) {
  const ref=useRef<HTMLCanvasElement>(null);
  const refresh=useRef<()=>void>(()=>{});
  const animate=useRef(motion);
  useEffect(()=>{animate.current=motion; refresh.current()},[motion,accent]);
  useEffect(()=>{
    const canvas=ref.current!;
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    const images=[globe,lids].map(src=>{const img=new Image();img.src=src;return img});
    const readTint=()=>(getComputedStyle(canvas).color.match(/\d+/g) || []).slice(0,3).map(n=>Number(n)/255);
    let renderer:Renderer|undefined, gl:WebGLRenderingContext|null=null;
    let disposed=false, raf=0, last=-Infinity, elapsed=0, previous=0, fast=false;
    function tick(now:number){
      if(!renderer || document.hidden) return;
      elapsed+=Math.max(0,Math.min(100,now-previous));
      previous=now;
      if(now-last>=(fast ? 15 : 41)){
        const p=pose(elapsed/1000);
        renderer.draw(p);
        fast=p.fast;
        last=now;
      }
      raf=requestAnimationFrame(tick);
    }
    function restart(){
      cancelAnimationFrame(raf);
      if(!renderer || document.hidden) return;
      previous=performance.now();
      last=-Infinity;
      if(animate.current && !reduced.matches) raf=requestAnimationFrame(tick);
      else renderer.draw(pose(0));
    }
    function init(){
      if(disposed) return;
      gl=canvas.getContext("webgl",{alpha:true,antialias:false,depth:false,preserveDrawingBuffer:true,powerPreference:"low-power"});
      // Supersample the small settings emblem without running a HUD-sized
      // fragment shader. Leave the HUD and software projection unchanged.
      const mark=canvas.closest(".console-mark");
      const iconWidth=Math.max(192,2*Math.ceil((mark?.clientWidth||65)*devicePixelRatio));
      canvas.width=gl ? (mark?Math.min(768,iconWidth):768):320;
      canvas.height=canvas.width/2;
      renderer=gl ? hardware(gl,images,readTint()):software(canvas,images,readTint());
      restart();
    }
    let timer=0;
    refresh.current=()=>{
      if(!renderer)return;
      if(renderer.tint){renderer.tint(readTint());restart()}
      else {clearTimeout(timer);timer=window.setTimeout(init,120)}
    };
    function lost(e:Event){e.preventDefault();cancelAnimationFrame(raf);renderer=undefined}
    canvas.addEventListener("webglcontextlost",lost);
    canvas.addEventListener("webglcontextrestored",init);
    document.addEventListener("visibilitychange",restart);
    reduced.addEventListener("change",restart);
    Promise.all(images.map(img=>img.decode())).then(init).catch(err=>console.warn("Vision eye unavailable",err));
    return ()=>{
      disposed=true;
      clearTimeout(timer);refresh.current=()=>{};
      cancelAnimationFrame(raf);
      renderer?.dispose();
      document.removeEventListener("visibilitychange",restart);
      reduced.removeEventListener("change",restart);
      canvas.removeEventListener("webglcontextlost",lost);
      canvas.removeEventListener("webglcontextrestored",init);
    };
  },[]);
  return <canvas ref={ref} style={{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"contain",color:accent}}/>;
});
