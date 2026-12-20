import type { VfxType } from './catalog';
const seed=(n:number)=>{const x=Math.sin(n*127.1+31.7)*43758.5453;return x-Math.floor(x);};

// Sparse card-wide detail stays separate from the sprite's luminous core.
export function drawPanelAtmosphere(canvas:HTMLCanvasElement,type:VfxType,color:string,seconds:number,density:number,brightness:number,glow:number) {
  const c=canvas.getContext('2d');if(!c)return;
  const w=canvas.width,h=canvas.height;
  c.clearRect(0,0,w,h);if(!density || !brightness)return;
  const scale=Math.min(2,Math.max(.7,h/90));
  const count=Math.min(32,Math.max(8,Math.round(w*h/5000)))*density;
  c.strokeStyle=type==='Steel' ? '#edf5ff' : color;c.fillStyle=color;c.lineWidth=.65*scale;
  for(let i=0;i<Math.ceil(count);i++){
    const k=i+1,phase=(seconds*(.025+seed(k+9)*.025)+seed(k))%1;
    const x=((seed(k*3.1)+seconds*.008)%1)*w,y=(seed(k*7.3)*.7+.15)*h;
    const size=(1.5+seed(k*13)*3)*scale;
    c.save();c.translate(x,y);
    c.globalAlpha=Math.min(.42,brightness*(.13+glow*.08))*Math.sin(phase*Math.PI);
    c.shadowColor=color;c.shadowBlur=3*scale*glow;c.beginPath();
    if(type==='Ice'){
      c.rotate(seed(k)*Math.PI+seconds*.08);
      for(let j=0;j<3;j++){c.rotate(Math.PI/3);c.moveTo(-size,0);c.lineTo(size,0);}c.stroke();
    }else if(type==='Electric'){
      c.globalAlpha*=Math.pow(.5+.5*Math.sin(seconds*2.1+seed(k)*40),12.);
      c.moveTo(-size*3,-size);c.lineTo(-size,.4*size);c.lineTo(0,-size*.4);c.lineTo(size*3,size);c.stroke();
    }else if(type==='Grass'){
      c.rotate(seconds*.2+seed(k)*6);c.moveTo(-size,0);
      c.quadraticCurveTo(0,-size,size,0);c.quadraticCurveTo(0,size,-size,0);c.stroke();
      c.moveTo(-size,0);c.lineTo(size,0);c.stroke();
    }else if(type==='Water' || type==='Poison'){
      c.arc(0,-phase*h*.25,size*.65,0,Math.PI*2);c.stroke();
    }else if(['Fire','Fighting','Ground','Rock'].includes(type)){
      c.translate(0,-phase*h*.22);
      if(type==='Rock'){
        c.rotate(seed(k)*6+seconds*.1);c.moveTo(-size,0);c.lineTo(0,-size*.55);
        c.lineTo(size*.8,0);c.lineTo(size*.2,size*.6);c.closePath();c.stroke();
      }else{c.moveTo(0,0);c.quadraticCurveTo(size,-size,0,-size*2);c.stroke();}
    }else if(['Flying','Dragon','Bug'].includes(type)){
      c.moveTo(-size*4,0);c.bezierCurveTo(-size,-size*1.7,size,size*1.7,size*4,0);c.stroke();
    }else if(type==='Ghost' || type==='Dark'){
      c.globalAlpha*=.65;c.shadowBlur=8*scale*glow;
      c.moveTo(-size*3,0);c.bezierCurveTo(-size,-size*3,size,size*3,size*3,0);c.stroke();
    }else{
      c.moveTo(-size,0);c.lineTo(size,0);c.moveTo(0,-size);c.lineTo(0,size);c.stroke();
    }
    c.restore();
  }
}
