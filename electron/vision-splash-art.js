"use strict";
const ns='http://www.w3.org/2000/svg';
function add(p,t,a){const n=document.createElementNS(ns,t);Object.entries(a).forEach(([k,v])=>n.setAttribute(k,v));p.appendChild(n);return n}
// Mirrored circuit traces with independent signal animations.
const veins=document.getElementById('optVeins');
for(let side=0;side<2;side++){
const g=add(veins,'g',{transform:side?'translate(700 0) scale(-1 1)':''});
const paths=['M32 200H85L110 175H154L178 151H216','M52 210H102L130 238H168L199 269H236','M95 155H129L149 135H183L203 114H250','M98 249H124L151 276H188L212 300H263','M105 194H151L166 181H208','M105 218H143L160 205H207','M145 150V169L170 194H214','M167 238V221L186 202H219'];
paths.forEach((d,i)=>{add(g,'path',{d,fill:'none',stroke:i<4?'#7b294c':'#54203b','stroke-width':i<4?1.5:.9});add(g,'path',{d,fill:'none',stroke:'#ff7cab','stroke-width':1.9,class:'flow',filter:'url(#optGlow)',style:`animation-delay:${-i*.35}s`})});
for(const [x,y] of [[110,175],[130,238],[149,135],[151,276],[166,181],[160,205],[183,114],[188,276]]){add(g,'circle',{cx:x,cy:y,r:3,fill:'#0b0810',stroke:'#ff5894','stroke-width':1});add(g,'circle',{cx:x,cy:y,r:.9,fill:'#ffb0d0'})}}
// Twelve individually beveled rotating iris blades.
const blades=document.getElementById('optBlades');for(let i=0;i<12;i++){const g=add(blades,'g',{transform:`rotate(${i*30} 350 200)`});add(g,'path',{d:'M350 75Q401 79 423 113L406 135Q378 102 329 101Z',fill:'url(#optSteel)',stroke:'#863354','stroke-width':.9});add(g,'path',{d:'M350 75Q401 79 423 113',fill:'none',stroke:'#ff538e','stroke-width':1.4});add(g,'path',{d:'M354 84L375 91L393 103',fill:'none',stroke:'#e59cbb','stroke-width':.7})}
const lid=document.getElementById('optLidDetails');for(let i=0;i<17;i++){const t=(i+1)/18,x=350+(t-.5)*500,y=47+Math.pow((x-350)/255,2)*99,angle=(x-350)*.15;for(let side=0;side<2;side++){const yy=side?400-y:y;const g=add(lid,'g',{transform:`translate(${x} ${yy}) rotate(${side?-angle:angle})`});add(g,'path',{d:'M-8 -3H8L5 3H-5Z',fill:'#09080e',stroke:'#78606f','stroke-width':.5});add(g,'path',{d:'M-4 0H4',stroke:i%3===0?'#ff74a7':'#8b3257','stroke-width':1})}}
