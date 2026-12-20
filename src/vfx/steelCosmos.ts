export const STEEL_COSMOS_FRAGMENT=`
uniform float uTime,uGlow,uBrightness,uDensity;
uniform vec3 uColor0,uColor2;
varying vec2 vUv;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}
void main(){
  vec2 p=(vUv-.5)*3.3;
  float r=length(p),a=atan(p.y,p.x),t=uTime*.3;
  vec2 flow=vec2(a*2.5,r*6.-t);
  float n=noise(flow+noise(flow*1.9)*1.3)*.65+noise(flow*3.1)*.35;
  float rim=exp(-pow((r-.67-.08*sin(a*3.-t))*5.,2.));
  float veil=rim*smoothstep(.28,.8,n)*.48;
  float rays=pow(.5+.5*sin(a*17.+n*5.-t),10.)*exp(-pow((r-.8)*2.4,2.))*.2;
  float fade=smoothstep(.22,.48,r)*(1.-smoothstep(1.15,1.6,r));
  vec3 silver=mix(uColor0,vec3(1.),.82);
  float alpha=(veil+rays)*fade*uGlow*min(1.,uDensity);
  gl_FragColor=vec4(silver*uBrightness,alpha);
}
`;
export const STEEL_CURRENT_FRAGMENT=`
uniform float uTime,uGlow,uBrightness,uLayer;
uniform vec3 uColor0,uColor2;
varying vec2 vUv;
varying float vDepth;
void main(){
  float s=vUv.x,x=vUv.y;
  float envelope=pow(max(0.,sin(s*3.14159265)),.7);
  float fibers=0.;
  for(int i=0;i<FILAMENTS;i++){
    float k=float(i),bend=sin(s*(16.+k*3.)-uTime*.7+k*2.4+uLayer)*(.12+k*.07);
    fibers+=exp(-pow((x-bend)*40.,2.))*.24;
  }
  float core=exp(-x*x*180.),body=exp(-x*x*15.),bloom=exp(-x*x*2.)*.2*uGlow;
  float moving=.6+.4*sin(s*11.-uTime*.6+uLayer);
  vec3 silver=mix(uColor0,vec3(1.),.85);
  vec3 color=silver*(body*1.2+fibers)+uColor2*(core*1.4+fibers*.5);
  float alpha=(body*.8+fibers*.6+bloom)*envelope*moving;
  gl_FragColor=vec4(pow(max(color*uBrightness,vec3(0.)),vec3(.4545)),alpha);
}
`;
