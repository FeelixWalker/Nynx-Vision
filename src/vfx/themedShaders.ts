// Material-led designs use independent silhouettes instead of a shared spiral.
export const DISTINCT_MODES = new Set([3, 7, 9, 11, 12, 13, 14, 16]);
export const THEME_VERTEX = `
varying vec2 vUv;
void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const COMMON = `
uniform float uTime,uMode,uGlow,uBrightness,uDensity,uCompact,uDetail;
uniform vec3 uColor0,uColor1,uColor2,uAccent;
varying vec2 vUv;
const float PI=3.14159265;
float hash(float n){return fract(sin(n*127.1)*43758.5453);}
float segment(vec2 p,vec2 a,vec2 b){vec2 ab=b-a;return length(p-a-ab*clamp(dot(p-a,ab)/max(dot(ab,ab),.00001),0.,1.));}
mat2 rot(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
float soft(float d,float w){return exp(-d*d/(w*w));}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(dot(i,vec2(127.,311.))),hash(dot(i+vec2(1.,0.),vec2(127.,311.))),f.x),mix(hash(dot(i+vec2(0.,1.),vec2(127.,311.))),hash(dot(i+vec2(1.),vec2(127.,311.))),f.x),f.y);}
float smokeNoise(vec2 p){return noise(p)*.55+noise(p*2.03)*.28+noise(p*4.07)*.17;}
`;
export const THEME_FRAGMENT = `${COMMON}
void main(){
  vec2 p=(vUv-.5)*3.3;
  float r=length(p),a=atan(p.y,p.x),t=uTime;
  float core=0.,body=0.,fog=0.;
  vec3 tint=uColor0;
  if(uMode==3.) {
    // Bolts follow stepped leaders with separate forked discharge paths.
    float epoch=floor(t*3.5);
    float pulse=.42+.58*pow(1.-fract(t*3.5),1.8);
    for(int b=0;b<4;b++){
      if(float(b)>=mix(4.,3.,uCompact)) continue;
      float k=float(b),angle=k*PI*.5+hash(epoch+k*7.)*.7;
      vec2 q=rot(angle)*p;
      vec2 prev=vec2(-.86,-.18);
      float d=10.,fork=10.;
      for(int j=1;j<=10;j++){
        float f=float(j)/10.;
        vec2 next=vec2(-.86+f*2.05,(hash(epoch*19.+k*43.+float(j)*3.)-.5)*.62-.18+f*.3);
        d=min(d,segment(q,prev,next));
        if(j==5 || (j==7 && uDetail>.75 && uCompact<.5)){
          vec2 tip=next+vec2(.34,(hash(k+float(j)+epoch)-.5)*.9);
          vec2 bend=mix(next,tip,.55)+vec2(-.07,.12);
          fork=min(fork,min(segment(q,next,bend),segment(q,bend,tip)));
        }
        prev=next;
      }
      float strength=(.5+.5*hash(epoch+k))*pulse;
      core+=soft(d,.012+uCompact*.004)*strength*1.8+soft(fork,.007)*strength;
      body+=soft(d,.038)*strength+soft(fork,.023)*strength*.5;
      fog+=soft(d,.13)*strength*.16;
    }
    tint=mix(uColor0,uAccent,.12);
  } else if(uMode==13.) {
    // Long lateral gusts: moving pressure fronts and slender trailing filaments.
    for(int i=0;i<6;i++){
      float k=float(i),travel=fract(t*(.17+k*.009)+k*.19);
      float y=(k-2.5)*.35;
      float crest=y+.11*sin(p.x*3.-t*1.6+k)+.09*sin(p.x*6.+k);
      float trail=smoothstep(-1.45,-.8,p.x)*(1.-smoothstep(.85,1.5,p.x));
      float front=soft(p.x-(-1.5+travel*3.),.5);
      float d=abs(p.y-crest);
      core+=soft(d,.006)*front*trail*.65;
      body+=soft(d,.024)*front*trail*.45;
      fog+=soft(d,.1)*front*trail*.09;
    }
    float sweep=abs(r-(.9+.08*sin(a*3.-t)));
    body+=soft(sweep,.014)*pow(max(0.,sin(a+t*.9)),10.)*.6;
    tint=mix(uColor0,uColor2,.5);
  } else if(uMode==7.) {
    // Broad ground-born plumes with evolving, advected density, not crescent glyphs.
    float y=p.y+.99;
    vec2 flow=vec2(p.x*2.7+.3*sin(y*3.-t*.5),y*2.2-t*.42);
    float density=smokeNoise(flow+smokeNoise(flow*.7)*1.4);
    float plume=exp(-pow(p.x/(.62+y*.26),2.))*smoothstep(-.08,.2,y)*(1.-smoothstep(.6,2.4,y));
    body=plume*smoothstep(.24,.78,density)*.8;
    fog=plume*density*.25;
    tint=mix(uColor0,vec3(.035,.015,.07),.4);
  } else if(uMode==9.) {
    fog=soft(r-.8,.32)*.025;
  } else if(uMode==11. || uMode==12.) {
    // A low dust bed supports the solid, suspended boulders and earth chunks.
    for(int i=0;i<9;i++){
      float k=float(i),x=(k-4.)*.26;
      vec2 base=vec2(x,-.94+hash(k)*.12);
      vec2 tip=base+vec2((hash(k*7.)-.5)*.15,.14+hash(k+11.)*.22);
      float d=segment(p,base,tip);
      core+=soft(d,.006)*.055;body+=soft(d,.02)*.08;
    }
    fog=exp(-p.x*p.x*1.8-pow((p.y+.9)*7.,2.))*.12;
    tint=mix(uColor0,uColor1,.55);
  } else if(uMode==16.) {
    // Forged angular fragments and brief weld sparks, deliberately not an orbit.
    for(int i=0;i<4;i++){
      float k=float(i),phase=fract(t*.19+k*.27);
      vec2 origin=vec2((mod(k,2.)-.5)*1.8,(floor(k/2.)-.5)*1.3);
      vec2 q=rot(k*.8)* (p-origin);
      float len=.18+phase*.45;
      float d=segment(q,vec2(-len,-len*.6),vec2(len,len*.6));
      float fade=sin(phase*PI);
      core+=soft(d,.004)*fade*.2;body+=soft(d,.016)*fade*.08;
    }
    fog=exp(-p.x*p.x*2.-pow((p.y+.85)*8.,2.))*.1;
    tint=mix(uColor0,uColor2,.6);
  } else if(uMode==2.) {
    // Living stems frame the sprite while the detailed leaves carry the motion.
    for(int i=0;i<2;i++){
      float side=float(i)*2.-1.;
      float y=clamp(p.y,-1.05,.85);
      float stem=side*(.64+.18*sin(y*2.+t*.22));
      float d=abs(p.x-stem);
      float mask=smoothstep(-1.1,-.7,p.y)*(1.-smoothstep(.65,.95,p.y));
      core+=soft(d,.006)*mask*.2;body+=soft(d,.02)*mask*.3;
    }
    fog=soft(r-.75,.25)*.05;
  } else if(uMode==14.) {
    // Swarm wakes are scattered dashes; insects themselves are in the point layer.
    fog=soft(r-.8,.25)*(.5+.5*sin(a*7.+t*.8))*.055;
  }
  float mask=1.-smoothstep(1.35,1.62,r);
  float strength=min(uDensity,1.);
  vec3 energy=(tint*(body+fog*uGlow)+uColor2*core)*uBrightness*strength;
  gl_FragColor=vec4(pow(max(energy,vec3(0.)),vec3(.4545)),clamp((body*.65+core+fog*uGlow)*mask*strength,0.,.9));
}
`;
export const THEME_PARTICLE_VERTEX = `
attribute vec4 seed;
uniform float uTime,uMode,uPace,uDpr,uCompact;
varying vec4 vSeed;
varying float vLife,vTurn;
const float PI=3.14159265;
void main(){
  float t=uTime*uPace;
  float life=fract(seed.x+t*(.07+seed.z*.06));
  float a=seed.y*PI*2.;
  float radius=.62+seed.z*.65;
  vec3 p=vec3(cos(a)*radius,sin(a)*radius*.85,sin(a)*.3);
  vTurn=seed.w*6.28+t*.25;
  float size=5.+pow(seed.z,3.)*16.;
  if(uMode==2.){
    p=vec3(cos(a)*radius+.12*sin(t+seed.x*21.),1.28-life*2.55,sin(a)*.35);
    vTurn=sin(t*.6+seed.y*12.)*.65+seed.w*4.; size=11.+seed.z*15.;
  }else if(uMode==14.){
    p.x+=sin(t*2.1+seed.x*32.)*.09;
    p.y+=sin(t*2.8+seed.y*22.)*.09;
    vTurn=a+sin(t+seed.w*20.)*.7;size=14.+seed.z*17.;
  }else if(uMode==13.){
    p=vec3(-1.5+life*3.,(seed.y-.5)*2.+.15*sin(life*8.+t),seed.w*.3);
    vTurn=.12*sin(t+seed.x*10.); size=7.+seed.z*14.;
  }else if(uMode==11. || uMode==12.){
    p=vec3(cos(a)*(1.02+seed.z*.25),sin(a)*(.9+seed.z*.18)+.045*sin(t*.7+seed.x*20.),seed.w*.3);
    vTurn=seed.w*6.+sin(t*.4+seed.x)*.2;size=25.+seed.z*13.;
  }else if(uMode==16.){
    p=vec3(cos(a)*radius,sin(a)*radius*.8+.04*sin(t+seed.x*13.),seed.w*.25);
    vTurn=seed.w*6.+sin(t*.25+seed.x*5.)*.25;size=24.+seed.z*17.;
  }else if(uMode==7.){
    p=vec3((seed.y-.5)*(1.3+life*.8)+.15*sin(life*6.+seed.w*14.),-1.05+life*2.15,seed.z*.2);
    vTurn=seed.w*6.+life*.5;size=30.+seed.z*14.;
  }else if(uMode==9.){
    float side=seed.y<.5 ? -1. : 1.;
    p=vec3(side*(.72+seed.z*.4)+.1*sin(life*6.+seed.x*15.),1.28-life*2.56,sin(life*4.+seed.w)*.45);
    vTurn=side*.32+sin(t*.45+seed.y*8.)*.45;
    size=9.+pow(seed.z,2.)*16.;
  }else if(uMode==3.){
    size=2.+seed.z*4.;
  }
  vLife=pow(max(0.,sin(life*PI)),.6);
  if(uMode==11. || uMode==12. || uMode==16. || uMode==14.)vLife=.86+.14*sin(t*.7+seed.x*12.);
  vSeed=seed;
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  float compactScale=(uMode==11. || uMode==12. || uMode==16. || uMode==9.) ? .58 : .3;
  gl_PointSize=clamp(size*uDpr*(1.-uCompact*compactScale)*(4.1/-mv.z),2.,44.);
}
`;
export const THEME_PARTICLE_FRAGMENT = `
uniform float uTime,uMode,uGlow,uBrightness,uCompact,uDetail;
uniform vec3 uColor0,uColor1,uColor2,uAccent;
varying vec4 vSeed;
varying float vLife,vTurn;
float band(float d,float w){return exp(-d*d/(w*w));}
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float cloudNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash2(i),hash2(i+vec2(1.,0.)),f.x),mix(hash2(i+vec2(0.,1.)),hash2(i+vec2(1.)),f.x),f.y);}
void main(){
  vec2 p=(gl_PointCoord-.5)*2.;
  p=mat2(cos(vTurn),-sin(vTurn),sin(vTurn),cos(vTurn))*p;
  float r=length(p),shape=0.,detail=0.;
  vec3 color=mix(uColor0,uColor1,vSeed.y);
  if(uMode==2.){
    // Pointed, asymmetrical leaf blade with midrib and alternating side veins.
    float blade=max(0.,1.-p.x*p.x)*.4;
    float inside=(1.-smoothstep(blade-.03,blade+.04,abs(p.y)))*(1.-smoothstep(.86,.98,abs(p.x)));
    float rib=band(p.y,.025);
    float veins=band(fract((p.x+abs(p.y)*1.4)*4.)-.5,.08);
    shape=inside*.7;detail=inside*(rib*.6+veins*.25*min(uDetail,1.5));
    color*=.45+.55*(p.y+.8);
  }else if(uMode==14.){
    // Segmented carapace, hooked legs, mandibles and slit-like red eyes.
    float shell=1.-smoothstep(.65,.75,length(p*vec2(2.5,1.25)));
    float head=1.-smoothstep(.16,.21,length(p-vec2(0.,.63)));
    float legs=0.;
    for(int i=0;i<3;i++){
      float y=float(i)*.3-.3;
      vec2 q=vec2(abs(p.x),p.y-y);
      legs+=band(q.y-(q.x-.25)*.7,.035)*smoothstep(.2,.28,q.x)*(1.-smoothstep(.68,.75,q.x));
    }
    shape=max(shell,max(head,legs*.9));
    detail=shell*(band(p.x,.025)*.23+band(fract(p.y*4.)-.5,.08)*.12);
    float eyes=band(abs(p.x)-.085,.035)*band(p.y-.65,.04);
    color=mix(vec3(.025,.05,.012),uColor0,.18)*(.4+.5*abs(p.x));
    color+=vec3(.8,.025,.015)*eyes;
  }else if(uMode==16.){
    float plate=max(abs(p.x)*1.05+abs(p.y)*.3,abs(p.y)*1.2);
    shape=1.-smoothstep(.71,.76,plate);
    float bevel=band(plate-.66,.045),grain=cloudNoise(p*vec2(85.,3.));
    float face=.22+.16*step(p.x*.65,p.y)+grain*.035;
    color=mix(vec3(.18,.21,.25),uColor0,.16)*face*2.;
    detail=bevel*.38+shape*band(p.y-p.x*.65,.018)*.12;
  }else if(uMode==11. || uMode==12.){
    float edge=max(abs(p.x)*.9+abs(p.y)*.4,max(abs(p.y)*1.15,abs(p.x*.6-p.y*.7)));
    edge+=floor(cloudNoise(p*3.+vSeed.w)*4.)*.025;
    shape=1.-smoothstep(.72,.77,edge);
    float facet=step(p.x*.5+.12,p.y)+step(-p.x*.8-.25,p.y)*.45;
    float grit=cloudNoise(p*30.);
    color=mix(uColor0,vec3(.24,.22,.2),uMode==11.?.7:.45)*(.28+facet*.22+grit*.08);
    detail=shape*band(p.x*.5+p.y-.1,.014)*.06;
  }else if(uMode==13.){
    shape=band(p.y+.1*sin(p.x*3.),.055)*band(p.x,.65)*.55;
    detail=shape*.35;
  }else if(uMode==7.){
    float n=cloudNoise(p*3.+vec2(uTime*.13,-uTime*.25)+vSeed.w*9.);
    shape=exp(-r*r*3.5)*( .22+n*.65);
    shape*=1.-smoothstep(.65,.98,r);
    color=mix(vec3(.018,.01,.03),uColor0,.15+n*.09);
    // Keep the smoke dark, with a few bright cores that survive small HUD scales.
    detail=step(.55,vSeed.y)*3.2*exp(-r*r*820.);
  }else if(uMode==9.){
    // Convex overlapping armour: rounded shoulder, tapered tip, raised central keel.
    float y=p.y+.13;
    float width=.55*sqrt(max(0.,1.-pow((y-.12)/.82,2.)));
    width*=mix(.3,1.,smoothstep(-.65,.18,y));
    float edge=abs(p.x)-width;
    float cap=max(-.81-y,y-.83);
    float sdf=max(edge,cap);
    float aa=max(fwidth(sdf),.008);
    shape=1.-smoothstep(-aa,aa,sdf);
    float curve=sqrt(max(0.,1.-pow(p.x/max(width,.02),2.)));
    vec3 normal=normalize(vec3(p.x/max(width,.02)*.7,-y*.35,curve));
    vec3 lightDir=normalize(vec3(-.6+.3*sin(uTime*.7+vSeed.x*15.),.8,1.2));
    float diffuse=max(0.,dot(normal,lightDir));
    float spec=pow(max(0.,dot(normal,normalize(lightDir+vec3(0.,0.,1.)))),36.);
    float ridge=band(p.x,.026)*smoothstep(-.7,-.2,y);
    float rim=band(sdf+.028,.025);
    float striae=band(fract((y+abs(p.x)*.7)*12.)-.5,.055)*.055;
    color=mix(uColor1,uColor0,.4+curve*.45)*(.24+diffuse*.65);
    color+=uAccent*pow(1.-curve,3.)*.35;
    detail=shape*(spec*.7+ridge*.32+rim*.34+striae);
  }else{
    shape=band(p.x,.035)*band(p.y,.45)+band(p.y,.035)*band(p.x,.45);
    detail=exp(-r*r*45.);
  }
  float alpha=clamp((shape+detail)*vLife,0.,.96);
  if(uMode==7.)alpha*=mix(.58,1.,smoothstep(.1,1.,detail));
  vec3 light=(color*shape+uColor2*detail)*vLife*uBrightness*(1.+uGlow*.25);
  gl_FragColor=vec4(pow(max(light,vec3(0.)),vec3(.4545)),alpha);
}
`;
