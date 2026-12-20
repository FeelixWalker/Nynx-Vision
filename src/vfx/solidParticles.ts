import { BufferAttribute, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry } from "three";

function boulderGeometry() {
  const geometry=new IcosahedronGeometry(1,2);
  const positions=geometry.getAttribute("position");
  for(let i=0;i<positions.count;i++) {
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
    // Position-based displacement keeps duplicated face vertices watertight.
    const relief=1+.12*Math.sin(x*4.7+y*2.3)*Math.cos(z*4.1-x)+.055*Math.sin(y*9+z*7);
    positions.setXYZ(i,x*relief,y*relief*.91,z*relief*.85);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function solidParticleGeometry(mode:number,count:number) {
  const base=boulderGeometry();
  const geometry=new InstancedBufferGeometry();
  geometry.setIndex(base.getIndex());
  for(const [name,attribute] of Object.entries(base.attributes)) geometry.setAttribute(name,attribute);
  if(!geometry.hasAttribute('part'))geometry.setAttribute('part',new BufferAttribute(new Float32Array(base.getAttribute('position').count),1));
  const seeds=new Float32Array(count*4);
  let state=8171+mode*739;
  for(let i=0;i<count;i++) {
    state=(Math.imul(state,1664525)+1013904223)|0;
    seeds.set([((i+.5)*.754877666)%1,((i+.5)*.61803398875)%1,(state>>>0)/4294967296,((i+.25)*.38196601125)%1],i*4);
  }
  geometry.setAttribute("instanceSeed",new InstancedBufferAttribute(seeds,4));
  geometry.instanceCount=count;
  geometry.userData.solidCount=count;
  // Attributes now belong to the instanced resource and are disposed with it.
  return geometry;
}

export const SOLID_VERTEX=`
attribute vec4 instanceSeed;
attribute float part;
uniform float uTime,uMode,uPace,uCompact,uDebris;
varying vec3 vNormal,vLocal,vView;
varying vec2 vUv;
varying float vLife,vSeed,vCharge,vPart;
mat3 rotation(vec3 a){
  float cx=cos(a.x),sx=sin(a.x),cy=cos(a.y),sy=sin(a.y),cz=cos(a.z),sz=sin(a.z);
  return mat3(cz,-sz,0.,sz,cz,0.,0.,0.,1.)*mat3(cy,0.,sy,0.,1.,0.,-sy,0.,cy)*mat3(1.,0.,0.,0.,cx,-sx,0.,sx,cx);
}
void main(){
  vec4 seed=instanceSeed;
  float t=uTime*uPace,angle=seed.y*6.2831853,life=fract(seed.x+t*.075);
  float size=.19+seed.z*.08;
  vec3 centre,turn;
  vLife=1.;vCharge=0.;
  if(uMode==9.){
    float a=angle+t*.58,r=.91+.12*sin(t*.7+seed.w*8.);
    centre=vec3(cos(a)*r,sin(a)*r*.94,sin(a*2.)*.3);
    turn=vec3(.24*sin(a*2.),.4*sin(a+1.),a-1.5708+.2*sin(t+angle));
    size=.2+seed.z*.08;
    vCharge=.6+.4*sin(t*2.-angle*2.);
  }else if(uMode==14.){
    float a=angle+t*(.48+seed.z*.16),r=.87+.15*sin(t*1.1+angle*3.);
    centre=vec3(cos(a)*r,sin(a)*r*.85+.065*sin(t*4.+angle),sin(a)*.3);
    turn=vec3(.18*sin(t*3.+angle),.3*cos(a),a+.3*sin(t*2.+seed.w*8.));
    size=.15+seed.z*.08;
    vCharge=.5+.5*sin(t*2.+angle);
  }else if(uMode==11.){
    float phase=fract(t*.65),gather=smoothstep(.06,.36,phase),burst=smoothstep(.42,.59,phase);
    float reform=smoothstep(.78,1.,phase);
    float radius=mix(mix(1.12,.5,gather)+burst*.65,1.12,reform);
    vCharge=gather*(1.-smoothstep(.46,.75,phase));
    float orbit=angle+t*.2;
    centre=vec3(cos(orbit)*radius,sin(orbit)*radius*.86+.045*sin(t+angle),sin(orbit*2.)*.24);
    float spin=floor(t*.65)+burst;
    turn=vec3(angle+t*.24+spin*1.3,seed.w*6.+t*.17+spin,angle*.4+t*.1);
    float fracture=smoothstep(.47,.64,phase)*(1.-reform);
    size=(.18+seed.z*.11)*(1.-fracture*.8);
    vLife=1.-fracture*.85;
    if(uDebris>.5){
      float flight=clamp((phase-.425)/.43,0.,1.);
      float travel=1.-pow(1.-flight,2.);
      float spread=.48+travel*(.65+seed.z*.33);
      centre=vec3(cos(orbit)*spread,sin(orbit)*spread*.83-flight*flight*.25,sin(orbit*2.)*.3);
      turn=vec3(angle+flight*5.,seed.w*6.+flight*7.,angle*.4+flight*4.);
      size=(.035+seed.z*.055)*(1.-flight*.4);
      vLife=smoothstep(.422,.45,phase)*(1.-smoothstep(.7,.88,phase));
      vCharge=(1.-flight)*1.5;
    }
  }else{
    float phase=fract(t*.65),shock=exp(-phase*9.);
    float jump=sin(phase*3.14159)*exp(-phase*5.)*(.55+seed.z*.6);
    centre=vec3((seed.y-.5)*2.25+sin(t*23.+angle)*shock*.018,-.94+jump,cos(angle)*.28);
    turn=vec3(angle+shock*.2,seed.w*6.+shock*.28,angle*.4+shock*.1);
    size=.075+seed.z*.085;
  }
  mat3 orient=rotation(turn);
  vec3 local=position,localNormal=normal;
  if(uMode==14. && abs(part)==1.){
    mat3 flap=rotation(vec3(0.,part*(.3+.55*sin(uTime*29.+seed.w*20.)),part*.22));
    local=flap*local;localNormal=flap*localNormal;
  }
  vec3 p=centre+orient*local*size;
  vNormal=normalize(normalMatrix*orient*localNormal);
  vPart=part;
  vLocal=position;vUv=uv;vSeed=seed.w;
  vec4 mv=modelViewMatrix*vec4(p,1.);
  vView=normalize(-mv.xyz);
  gl_Position=projectionMatrix*mv;
}
`;
export const SOLID_FRAGMENT=`
uniform float uTime,uMode,uGlow,uBrightness,uDetail;
uniform vec3 uColor0,uColor1,uColor2,uAccent;
varying vec3 vNormal,vLocal,vView;
varying vec2 vUv;
varying float vLife,vSeed,vCharge,vPart;
float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float noise(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
void main(){
  vec3 n=normalize(vNormal),view=normalize(vView);
  vec3 key=normalize(vec3(-.65,.9,1.1)),fill=normalize(vec3(.8,-.2,.6));
  float diffuse=max(0.,dot(n,key)),rim=pow(1.-max(0.,dot(n,view)),3.);
  vec3 color;
  if(uMode==9.){
    float u=vUv.x*2.-1.,v=vUv.y;
    float keel=exp(-u*u*700.)*sin(v*3.14159);
    float lip=exp(-pow((abs(u)-.92)*30.,2.))*.5+exp(-pow((v-.95)*55.,2.))*.3;
    float growth=sin((v+.18*abs(u))*65.)*.5+.5;
    float grain=noise(vLocal*65.)*.09;
    vec3 enamel=mix(uColor1,uColor0,.3+.5*diffuse);
    float spec=pow(max(0.,dot(n,normalize(key+view))),85.);
    float glancing=pow(max(0.,dot(n,normalize(fill+view))),18.);
    color=enamel*(.09+diffuse*.34+max(0.,dot(n,fill))*.12-grain*.4);
    color+=uColor2*(spec*.8+keel*.18+lip*.8)*(1.+uGlow*.4);
    color+=mix(uColor1,uAccent,.2)*glancing*.4+uColor0*rim*.32*uGlow;
    color*=1.-growth*.13*min(uDetail,1.);
    float inset=exp(-pow((v-.38-abs(u)*.25)*75.,2.))*(1.-smoothstep(.6,.9,abs(u)));
    color+=uColor2*inset*.22*uGlow;
  }else if(uMode==14.){
    float ribs=pow(.5+.5*sin(vLocal.y*55.+abs(vLocal.x)*14.),12.);
    float spec=pow(max(0.,dot(n,normalize(key+view))),65.);
    color=mix(uColor1*.05,uColor0*.12,diffuse)*(.4+diffuse)+uColor0*rim*.18*uGlow;
    color+=uColor2*spec*.65+uColor0*ribs*.06;
    color+=uColor0*exp(-abs(vLocal.x)*95.)*.45*uGlow;
    if(abs(vPart)==1.){
      float veins=pow(.5+.5*sin(vUv.y*48.+vUv.x*14.),20.);
      color=uColor0*(.08+veins*.25)+uColor2*rim*.2;
    }
    if(vPart==2.)color=uColor2*2.;
  }else{
    float coarse=noise(vLocal*4.+vSeed*6.),grain=noise(vLocal*37.);
    float strata=sin(vLocal.y*24.+noise(vLocal*6.)*3.)*.5+.5;
    float veins=abs(noise(vLocal*8.)-.5);
    float fissure=1.-smoothstep(.008,.035,veins);
    vec3 mineral=mix(vec3(.095,.085,.073),vec3(.3,.28,.24),coarse);
    mineral=mix(mineral,uColor0*.25,.22);
    if(uMode==12.) mineral=mix(vec3(.075,.045,.023),uColor1*.24,coarse*.7)*(.7+strata*.3);
    mineral*=.68+grain*.42;
    mineral*=1.-fissure*.36;
    float spec=pow(max(0.,dot(n,normalize(key+view))),16.)*.15;
    color=mineral*(.38+diffuse*1.65+max(0.,dot(n,fill))*.3);
    color+=uColor2*spec*(.35+grain*.65)+uColor0*rim*.025*uGlow;
    if(uMode==11.)color+=(uColor0*.85+uColor2*.28)*fissure*(.2+vCharge*1.5)*uGlow+uColor0*rim*(.15+vCharge*.65)*uGlow;
    if(uMode==12.)color+=uColor0*fissure*.5*uGlow+uColor2*rim*.15;
  }
  float alpha=vLife;
  if(uMode==14. && abs(vPart)==1.)alpha*=.32;
  gl_FragColor=vec4(pow(max(color*uBrightness,vec3(0.)),vec3(.4545)),alpha);
}
`;



export const ROCK_IMPACT_FRAGMENT=`
uniform float uTime,uPace,uGlow,uBrightness;
uniform vec3 uColor0,uColor1,uColor2;
varying vec2 vUv;
float band(float d,float width){return exp(-d*d/(width*width));}
void main(){
  vec2 p=(vUv-.5)*3.3;
  float r=length(p),a=atan(p.y,p.x),phase=fract(uTime*uPace*.65);
  float charge=smoothstep(.06,.36,phase)*(1.-smoothstep(.42,.48,phase));
  float flight=clamp((phase-.42)/.43,0.,1.);
  float impact=step(.42,phase)*exp(-flight*12.);
  float shock=step(.42,phase)*pow(1.-flight,2.);
  float radius=.48+(1.-pow(1.-flight,2.))*1.03;
  float wave=abs(r-radius-.018*sin(a*19.));
  float rim=band(wave,.014)*shock,halo=band(wave,.09)*shock*.35;
  float rays=0.;
  for(int i=0;i<12;i++){
    float k=float(i),angle=k*.523599+.12*sin(k*3.);
    vec2 q=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*p;
    float head=.48+flight*(.7+fract(k*.618)*.35);
    float trail=band(q.y,.009)*smoothstep(head-.35,head,q.x)*(1.-smoothstep(head,head+.04,q.x));
    rays+=trail*shock*.7;
    float inward=1.3-fract(phase*2.8+k*.23)*.8;
    rays+=band(q.y+.018*sin(q.x*13.+k),.012)*band(q.x-inward,.14)*charge*.45;
  }
  float flash=exp(-r*r*4.)*impact*.55;
  float corona=band(r-.53,.2)*charge*.22;
  vec3 energy=uColor0*(halo+corona+flash)*uGlow+uColor2*(rim+rays+flash*.65);
  float alpha=clamp(rim+rays+(halo+corona+flash)*uGlow,0.,.9)*(1.-smoothstep(1.38,1.63,r));
  gl_FragColor=vec4(pow(max(energy*uBrightness,vec3(0.)),vec3(.4545)),alpha);
}
`;
