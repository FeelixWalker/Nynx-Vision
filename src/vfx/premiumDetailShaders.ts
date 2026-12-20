// Narrow geometry carries the discharge detail without shading a full-screen bolt field.
export const DISCHARGE_VERTEX = `
uniform float uTime,uLayer,uPace,uCompact;
varying vec2 vUv;
varying float vPulse,vDepth;
const float PI=3.14159265;
float hash(float x){return fract(sin(x*127.1)*43758.5453);}
vec3 leader(float t,float epoch,float lane){
  float side=mod(lane,2.)*2.-1.;
  float theta=t*PI*1.4-PI*.7+floor(lane/2.)*.31;
  vec3 p=vec3(side*(.73+.28*cos(theta)),(t-.5)*2.45,sin(theta)*.28);
  float cell=t*22.,i=floor(cell),f=fract(cell);
  float jitter=mix(hash(i+epoch*31.+lane*17.),hash(i+1.+epoch*31.+lane*17.),f)-.5;
  float fine=mix(hash(floor(t*79.)+epoch*73.+lane),hash(floor(t*79.)+1.+epoch*73.+lane),fract(t*79.))-.5;
  p.x+=jitter*.23+fine*.045;
  p.y+=fine*.035;
  return p;
}
vec3 path(float t,float epoch){
  float lane=floor(uLayer/2.);
  if(mod(uLayer,2.)<.5)return leader(t,epoch,lane);
  float join=.32+hash(epoch+lane*7.)*.32;
  vec3 root=leader(join,epoch,lane);
  float side=mod(lane,2.)*2.-1.;
  vec3 tip=root+vec3(-side*.65,.48+hash(epoch+lane)*.3,.12);
  float cell=t*13.,i=floor(cell);
  float n=mix(hash(i+epoch*17.+lane*23.),hash(i+1.+epoch*17.+lane*23.),fract(cell))-.5;
  return mix(root,tip,t)+vec3(n*.19,n*.11,0.)*sin(t*PI);
}
void main(){
  float t=position.x,clock=uTime*uPace;
  float cycle=clock*1.55+floor(uLayer/2.)*.37;
  float epoch=floor(cycle);
  vec3 p=path(t,epoch),tangent=path(min(1.,t+.003),epoch)-path(max(0.,t-.003),epoch);
  vec3 normal=normalize(vec3(-tangent.y,tangent.x,.001));
  float fork=mod(uLayer,2.);
  float width=mix(.15,.075,fork)*(1.+uCompact*.15);
  p+=normal*position.y*width*pow(max(0.,sin(t*PI)),.3);
  vUv=vec2(t,position.y);
  // A secondary return stroke lights the same channel, with no spatial morphing.
  float phase=fract(cycle);
  vPulse=(.35+.65*exp(-phase*5.)+.38*exp(-pow((phase-.29)*23.,2.)))*mix(1.,.68,fork);
  vDepth=p.z;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}
`;
export const DISCHARGE_FRAGMENT = `
uniform float uTime,uGlow,uBrightness,uLayer,uDetail;
uniform vec3 uColor0,uColor1,uColor2,uAccent;
varying vec2 vUv;
varying float vPulse,vDepth;
void main(){
  float t=vUv.x,x=vUv.y;
  float taper=pow(max(0.,sin(t*3.14159265)),.28);
  float core=exp(-x*x*180.);
  float sheath=exp(-x*x*28.);
  float bloom=exp(-x*x*3.5)*uGlow;
  float fibers=0.;
  for(int i=0;i<FILAMENTS;i++){
    float k=float(i);
    float strand=sin(t*(45.+k*17.)+k*2.4+uLayer)*(.12+k*.035);
    fibers+=exp(-pow((x-strand)*75.,2.))*.13;
  }
  float beads=pow(.5+.5*sin(t*123.-uTime*10.+uLayer),18.)*sheath;
  vec3 color=mix(uColor1,uColor0,.55+.25*sin(t*15.+uLayer));
  vec3 energy=color*(sheath*1.35+bloom*.5)+uColor2*(core*2.4+fibers+beads*.7);
  float alpha=clamp((sheath*.8+core+bloom*.48+fibers)*taper*vPulse,0.,.96);
  gl_FragColor=vec4(pow(max(energy*uBrightness,vec3(0.)),vec3(.4545)),alpha);
}
`;
export const SCALE_WAKE_VERTEX = `
uniform float uTime,uLayer,uPace;
varying vec2 vUv;
varying float vDepth;
void main(){
  float t=position.x,side=mod(uLayer,2.)*2.-1.,clock=uTime*uPace;
  float x=side*(.79+.18*sin(t*5.+clock*.6+uLayer));
  float y=(t-.5)*2.5;
  vec3 p=vec3(x,y,sin(t*4.+uLayer)*.4);
  p.x-=position.y*.1*pow(max(0.,sin(t*3.14159)),.6);
  vUv=vec2(t,position.y);vDepth=p.z;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}
`;
