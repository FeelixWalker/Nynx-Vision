// These paths carry the same filament material as the original Fantasy effects,
// but their choreography follows the material: swarm, scales, fracture or tremor.
export const ELEMENTAL_CURRENT_VERTEX = `
uniform float uTime,uLayer,uPace,uMode;
varying vec2 vUv;
varying float vDepth;
const float PI=3.14159265;
vec3 path(float s){
  float t=uTime*uPace,k=uLayer;
  if(uMode==16.){
    float a=k*2.094+t*.45+s*.9;
    float r=.32+s*.95;
    return vec3(cos(a)*r,sin(a)*r*.95,sin(a*1.5)*.35);
  }
  if(uMode==9.){
    float side=mod(k,2.)*2.-1.;
    float a=s*PI*2.4+t*.55+k*1.4;
    return vec3(side*(.57+.32*sin(s*PI)+.2*sin(a)),(s-.5)*2.55,.42*cos(a));
  }
  if(uMode==14.){
    float a=s*PI*1.65+t*.6+k*2.094;
    float r=.87+.13*sin(a*3.+t*.9+k);
    return vec3(cos(a)*r,sin(a)*r*.83+.1*sin(a*2.-t),sin(a)*.4);
  }
  if(uMode==11.){
    float phase=fract(t*.65),g=smoothstep(.06,.36,phase),b=smoothstep(.42,.59,phase);
    float reform=smoothstep(.78,1.,phase);
    float r=mix(mix(1.12,.5,g)+b*.65,1.12,reform);
    float a=k*2.094+s*2.2+t*.2;
    return vec3(cos(a)*(r+.12*sin(s*9.+t+k)),sin(a)*r*.86+.1*sin(s*11.+t+k),sin(a*2.)*.35);
  }
  // A shock front sweeps across the ground, with upward curling fault sparks.
  float phase=fract(t*.65+k*.07),a=s*PI*2.+k*1.6;
  float r=.25+phase*1.05;
  return vec3(cos(a)*r,-.88+sin(a)*r*.27+.1*sin(s*12.+t)*sin(s*PI),sin(a)*r*.45);
}
void main(){
  float s=position.x;
  vec3 p=path(s),tangent=path(s+.002)-path(s-.002);
  vec3 normal=normalize(vec3(-tangent.y,tangent.x,.001));
  float width=uMode==16. ? .2 : uMode==9. ? .2 : uMode==14. ? .13 : uMode==11. ? .16 : .1;
  p-=normal*position.y*width*pow(max(0.,sin(s*PI)),.55);
  vUv=vec2(s,position.y);vDepth=p.z;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}
`;

export const ELEMENTAL_SPARK_VERTEX = `
attribute vec4 seed;
uniform float uTime,uPace,uMode,uDpr,uCompact;
varying vec3 vColorMix;
varying float vLife,vShape,vTurn;
void main(){
  float t=uTime*uPace,life=fract(seed.x+t*(.16+seed.z*.1));
  float a=seed.y*6.2831853+t*.3;
  float r=.6+seed.z*.6;
  vec3 p=vec3(cos(a)*r,sin(a)*r*.85,sin(a)*.35);
  if(uMode==16.){
    r=.25+life*1.05;
    p=vec3(cos(a+life*.5)*r,sin(a+life*.5)*r*.9,sin(a)*.35);
  }
  if(uMode==9.)p=vec3(cos(a)*r,-1.25+life*2.5,sin(a)*.4);
  if(uMode==12.){
    float phase=fract(t*.65+seed.x*.13);
    p=vec3(cos(a)*(.2+phase*1.25),-.9+sin(phase*3.14159)*(.3+seed.z*.8),sin(a)*.3);
    life=phase;
  }
  if(uMode==11.){
    float phase=fract(t*.65),flight=clamp((phase-.42)/.5,0.,1.);
    r=.5+flight*(.8+seed.z*.3);
    p=vec3(cos(a)*r,sin(a)*r*.86-flight*flight*.2,sin(a)*.3);
    life=flight;
  }
  vLife=pow(max(0.,sin(life*3.14159)),.7);
  vShape=seed.z>.88 ? 1. : 0.;vTurn=a;
  vColorMix=vec3(seed.z,.08,seed.w);
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  gl_PointSize=(1.5+pow(seed.z,5.)*9.)*uDpr*(1.-uCompact*.35)*(4.1/-mv.z);
}
`;
