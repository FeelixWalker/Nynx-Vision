export const CURVE_GLSL = `
uniform float uTime, uMode, uTurns, uLayer, uWidth, uPace, uSignature;
const float PI=3.14159265;
vec3 curve(float t) {
  float clock=uTime*uPace;
  float a=t*PI*2.*uTurns+clock+uLayer*2.1;
  float r=.85+.1*sin(t*PI*3.+clock*.6+uLayer);
  vec3 p=vec3(cos(a)*r,(t-.5)*2.15,sin(a)*r*.65);
  if(uMode==1.) p=vec3(sin(a)*.88,(t-.5)*2.05,cos(a)*.55);
  if(uMode==2.) { r=(.38+.62*sin(t*PI))*(.84+.16*sin(clock*.65)); p=vec3(cos(a)*r,sin(a)*r*.72+.15*sin(a*3.),sin(a*2.)*.38); }
  if(uMode==3.) { a=t*PI*2.+clock*1.6+uLayer; p=vec3(cos(a)*.98,sin(a)*.66,sin(a)*.65); p+=vec3(sin(a*19.),cos(a*17.),0.)*.025*sin(clock*2.); }
  if(uMode==4.) p=vec3((t-.5)*2.15,sin(a)*.48+.32*sin(t*PI*3.+clock*.4),cos(a)*.5);
  if(uMode==5.) { a=t*PI*2.*uTurns+clock*(mod(uLayer,2.)<.5?1.:-1.)+uLayer*2.1; p=vec3(cos(a)*.94,sin(a)*.94,0.); float tilt=uLayer*.9+clock*.12; p=vec3(p.x,p.y*cos(tilt),p.y*sin(tilt)); }
  if(uMode==6.) p=vec3(cos(a)*(.64+.24*sin(t*5.+clock*.35)),(t-.5)*1.95,sin(a)*.7);
  if(uMode==7.) { a=t*PI*1.65+clock*.55+uLayer*1.6; p=vec3(cos(a)*1.05,sin(a)*.66,sin(a*.8)*.42); }
  if(uMode==8.) { r=.3+.76*t; p=vec3(cos(a)*r,sin(a)*r*.8,sin(a*1.3)*.38); }
  if(uMode==9.) { a=t*PI*2.*uTurns+clock+mod(uLayer,2.)*PI+floor(uLayer/2.)*.13; p=vec3(cos(a)*.88,(t-.5)*2.25,sin(a)*.8); }
  if(uMode==10.) { r=.72+.2*sin(clock*.8); a=t*PI*1.4+clock*1.5+uLayer*2.4; p=vec3(cos(a)*r,sin(a)*r*.75,sin(a)*.3); }
  if(uMode==11.) { float fac=cos(PI/6.)/cos(mod(a,PI/3.)-PI/6.); p=vec3(cos(a)*fac,sin(a)*fac*.64,sin(a)*.55); }
  if(uMode==12.) { r=.95-t*.46; p=vec3(cos(a)*r,-.83+t*1.15,sin(a)*r*.6); }
  if(uMode==13.) { a=t*PI*2.*uTurns+clock*(mod(uLayer,2.)<.5?1.:-1.)+uLayer*2.1; p=vec3(cos(a)*(.75+.22*sin(t*PI)),(t-.5)*2.25,sin(a)*.55); p.x+=.18*sin(t*PI*2.+clock*.6); }
  if(uMode==14.) { float wing=sin(a*2.); p=vec3(sin(a)*.9,wing*.55,cos(a)*.4); }
  if(uMode==15.) p=vec3(cos(a)*(.7+.17*sin(a*2.+clock*.2)),(t-.5)*1.9,sin(a)*.62);
  if(uMode==16.) { a=t*PI*2.+clock*.55+uLayer*1.7; p=vec3(cos(a)*1.02,sin(a)*.5,sin(a)*.7); }
  if(uMode==17.) { a=t*PI*2.+clock*(mod(uLayer,2.)<.5?1.:-1.)+uLayer; p=vec3(cos(a)*.93,sin(a)*.62,sin(a)*.68); }
  // A gentle tilted volume, rather than a flat ring drawn in screen coordinates.
  float tilt=.24*sin(uLayer*1.7)+.12*sin(clock*.17);
  return vec3(p.x*cos(tilt)-p.y*sin(tilt),p.x*sin(tilt)+p.y*cos(tilt),p.z);
}
`;
export const RIBBON_VERTEX = `${CURVE_GLSL}
varying vec2 vUv;
varying float vDepth;
void main() {
  float t=position.x;
  vec3 p=curve(t);
  vec3 tangent=curve(t+.002)-curve(t-.002);
  vec3 normal=normalize(vec3(-tangent.y,tangent.x,.001));
  float taper=pow(max(0.,sin(t*PI)),.55);
  float breathing=.74+.26*sin(t*13.-uTime*uPace*2.+uLayer);
  p+=normal*position.y*uWidth*taper*breathing;
  vUv=vec2(t,position.y); vDepth=p.z;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}
`;
export const RIBBON_FRAGMENT = `
uniform float uTime,uGlow,uBrightness,uPace,uLayer,uMode,uBlend,uSignature;
uniform vec3 uColor0,uColor1,uColor2,uAccent;
varying vec2 vUv;
varying float vDepth;
void main() {
  float t=vUv.x, across=vUv.y;
  float envelope=pow(max(0.,sin(t*3.14159)),.55);
  float phase=t*8.-uTime*uPace*.7+uLayer*.8;
  vec3 color=mix(uColor0,uColor1,.5+.5*sin(phase));
  color=mix(color,uAccent,smoothstep(.83,1.,sin(phase*.7))*.52);
  float filaments=0.;
  for(int i=0;i<FILAMENTS;i++) {
    float f=float(i);
    float line=sin(t*(14.+f*3.)-uTime*(.7+f*.08)+uLayer+f*2.4)*(.14+f*.085);
    filaments+=exp(-pow((across-line)*32.,2.))*(.26+.09*sin(t*42.+f));
  }
  float core=exp(-across*across*135.);
  float body=pow(max(0.,1.-across*across),2.);
  float bloom=exp(-across*across*3.)*.18*uGlow;
  float pulse=pow(.5+.5*cos(t*29.-uTime*uPace*3.+uLayer),18.);
  float electric=uMode==3. ? pow(.5+.5*sin(t*60.-uTime*8.),24.) : 0.;
  float depth=.72+clamp(vDepth+.6,0.,1.)*.3;
  float phaseFade=uMode==6. ? .08+.92*sin(t*6.+uTime*.4+uLayer)*sin(t*6.+uTime*.4+uLayer) : 1.;
  float segmentation=uMode==16. ? smoothstep(.03,.12,fract(t*12.+uTime*.04))*smoothstep(.03,.12,1.-fract(t*12.+uTime*.04)) : 1.;
  vec3 light=color*(body*1.6+bloom)+uColor2*(core*.7+filaments*.6+pulse*body*.8+electric);
  float signaturePulse=pow(.5+.5*sin(uTime*(.25+uSignature*.012)-t*6.),10.);
  light+=uColor2*signaturePulse*body*(uMode==0. || uMode==9. ? .8 : .22);
  light*=envelope*depth*phaseFade*segmentation*uBrightness;
  gl_FragColor=vec4(pow(max(light,vec3(0.)),vec3(.4545)),clamp((body*.74+bloom+core*.3)*envelope*depth*phaseFade*segmentation,0.,.9));
}
`;
export const PARTICLE_VERTEX = `${CURVE_GLSL}
attribute vec4 seed;
uniform float uDpr,uDensity,uBlend;
uniform float uShape,uSecondaryShape;
varying vec3 vColorMix;
varying float vLife,vShape,vTurn;
void main() {
  float life=fract(seed.x+uTime*(.035+seed.z*.04)*uPace);
  float angle=seed.y*6.28318+uTime*uPace*(.18+seed.z*.2);
  float radius=.45+seed.z*.77;
  vec3 p=vec3(cos(angle)*radius,sin(angle)*radius*.77,sin(angle)*radius*.7);
  if(uMode==0. || uMode==9. || uMode==12. || uMode==15.) { p.y=(life-.5)*2.5; p.x=cos(angle+life*8.)*radius; p.z=sin(angle+life*8.)*radius*.65; }
  if(uMode==1.) { p.x=sin(angle+life*5.)*radius; p.y=cos(angle)*radius*.85; }
  if(uMode==2.) { float r=radius*(.6+.4*sin(life*3.14159)); p=vec3(cos(angle)*r,sin(angle)*r*.8,sin(angle*2.)*.5); }
  if(uMode==4.) { p.y=1.2-life*2.4; p.x+=sin(life*8.+seed.y*20.)*.12; }
  if(uMode==6.) { p+=vec3(sin(uTime*.3+seed.x*7.),cos(uTime*.4+seed.y*8.),0.)*.1; }
  if(uMode==8.) { p.y=1.25-life*2.5; p.x=cos(angle+life*5.)*radius; }
  if(uMode==7.) { p*=1.15; p.y*=.8; }
  if(uMode==10.) { float wave=fract(uTime*.16+seed.x); p*=.5+wave*.8; }
  if(uMode==11. || uMode==16.) { float steps=uMode==11.?8.:12.; float aligned=floor(seed.y*steps)/steps*6.28318+uTime*uPace*.4; float formation=smoothstep(.25,.88,.5+.5*sin(uTime*.3)); angle=mix(angle,aligned,formation); p=vec3(cos(angle)*radius,sin(angle)*radius*.6,sin(angle)*radius*.6); }
  if(uMode==12.) p.y=-.95+life*1.65;
  if(uMode==13.) { p.y=(life-.5)*2.4; p.x+=sin(life*7.+uTime*.3)*.2; }
  if(uMode==14.) { float flap=sin(uTime*2.+seed.x*21.); p=vec3(sin(angle)*radius,sin(angle*2.)*radius*.62,sin(angle)*.4); p.y+=flap*.025; }
  vLife=pow(sin(life*3.14159),.65);
  vShape=seed.w<uBlend ? uSecondaryShape : uShape;
  vTurn=angle*.5+seed.x*7.;
  vColorMix=vec3(seed.w,uBlend,seed.z);
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  float size=mix(2.3,22.,pow(seed.z,6.));
  if(vShape>4.5 && vShape<5.5) size*=1.35;
  gl_PointSize=clamp(size*uDpr*(4.5/-mv.z),1.,48.);
}
`;
export const PARTICLE_FRAGMENT = `
uniform vec3 uColor0,uColor1,uColor2,uAccent;
uniform float uTime,uGlow,uBrightness;
varying vec3 vColorMix;
varying float vLife,vShape,vTurn;
void main() {
  vec2 p=(gl_PointCoord-.5)*2.;
  float turn=vTurn;
  p=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*p;
  float r=length(p), shape=exp(-r*r*12.);
  float glint=exp(-abs(p.x)*48.)*exp(-abs(p.y)*3.)+exp(-abs(p.y)*48.)*exp(-abs(p.x)*3.);
  if(vShape==1.) shape+=glint*.8;
  if(vShape==2. || vShape==5.) { float diamond=abs(p.x)+abs(p.y); shape+=smoothstep(.7,.5,diamond)*(.35+.65*smoothstep(-.6,.4,p.x)); }
  if(vShape==3.) shape+=exp(-pow((r-.46)*18.,2.))*.6;
  if(vShape==4.) { float leaf=length(vec2(p.x*.8,p.y*1.9)); shape+=smoothstep(.7,.4,leaf)*.65; }
  if(vShape==5.) shape+=glint*.4;
  if(vShape==6.) shape+=exp(-pow((r-.45)*28.,2.))*.8+glint*.25;
  if(vShape==7.) shape+=exp(-p.x*p.x*55.-p.y*p.y*3.)*.8;
  if(vShape==8.) shape+=exp(-p.x*p.x*25.-p.y*p.y*4.)*.8;
  if(vShape==9.) { vec2 wing=vec2(abs(p.x)-.3,p.y); shape+=exp(-wing.x*wing.x*28.-wing.y*wing.y*7.)*.85; }
  if(vShape==10.) {
    for(int i=0;i<3;i++) { float a=float(i)*1.04719755; vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*p; shape+=exp(-q.x*q.x*180.-q.y*q.y*3.)*.55; }
  }
  float sparkle=.62+.38*pow(.5+.5*sin(uTime*2.+vTurn*11.),6.);
  vec3 c=mix(uColor0,uColor1,vColorMix.x);
  if(vColorMix.x<vColorMix.y) c=uAccent;
  c=mix(c,uColor2,shape*.32);
  float alpha=shape*vLife*sparkle;
  c*=alpha*uBrightness*(1.+uGlow*.6);
  gl_FragColor=vec4(pow(max(c,vec3(0.)),vec3(.4545)),clamp(alpha,0.,1.));
}
`;
export const AURA_VERTEX = `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export const AURA_FRAGMENT = `
uniform float uTime,uGlow,uBrightness,uMode;
uniform vec3 uColor0,uAccent;
varying vec2 vUv;
void main(){
  vec2 p=(vUv-.5)*2.;
  float r=length(p);
  float breathing=.8+.2*sin(uTime*.65);
  float aura=exp(-pow((r-.52)*3.7,2.))*.12*breathing;
  float base=exp(-pow(p.x*1.9,2.)-pow((p.y+.57)*9.,2.))*.2;
  float phase=fract(uTime*.12);
  float wave=exp(-pow((r-phase*.95)*35.,2.))*sin(phase*3.14159)*.08;
  if(uMode==10.) aura+=wave*1.8;
  if(uMode==7.) aura+=exp(-pow((r-.54)*32.,2.))*(.08+.08*sin(uTime*.4));
  float a=(aura+base+wave)*uGlow*uBrightness;
  vec3 color=mix(uColor0,uAccent,.5+.5*sin(p.x*3.+uTime*.2));
  gl_FragColor=vec4(pow(max(color*a,vec3(0.)),vec3(.4545)),clamp(a,0.,.35));
}
`;
