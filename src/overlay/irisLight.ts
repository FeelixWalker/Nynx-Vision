import type { IrisType } from './irisTypes';

type Box = [number,number,number,number];

// Cache geometry between layout changes. Keep all glow out of live text runs.
export function createIrisLight(canvas:HTMLCanvasElement,root:HTMLElement,c:CanvasRenderingContext2D,type:IrisType,accent:string,trim:string) {
  const labels:Box[]=[], panels:Box[]=[];
  let dirty=true;
  const invalidate=()=>{dirty=true};
  const watch=new MutationObserver(invalidate);
  watch.observe(root,{childList:true,characterData:true,subtree:true});
  const size=new ResizeObserver(invalidate);
  size.observe(canvas);
  root.addEventListener('scroll',invalidate,true);
  const measure=()=>{
    if(!dirty)return;
    dirty=false;
    const bounds=canvas.getBoundingClientRect();
    if(!bounds.width||!bounds.height)return;
    const sx=canvas.clientWidth/bounds.width, sy=canvas.clientHeight/bounds.height;
    labels.length=panels.length=0;
    const add=(list:Box[],b:DOMRect)=>{
      if (b.width>0&&b.height>0&&b.bottom>bounds.top&&b.top<bounds.bottom)
        list.push([(b.left-bounds.left)*sx,(b.top-bounds.top)*sy,b.width*sx,b.height*sy]);
    };
    // The frameless Vision HUD has no rectangular edges to illuminate.
    if(!root.hasAttribute("data-optic"))root.querySelectorAll('.tracker-hud-layout>*,.supply-titlebar,.manager-sticky-nav,.appearance-section,.overlay-item-panel').forEach(el=>add(panels,el.getBoundingClientRect()));
    root.querySelectorAll('button,input,select,textarea,iframe').forEach(el=>add(labels,el.getBoundingClientRect()));
    const nodes=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    const range=document.createRange();
    while(nodes.nextNode()){
      const node=nodes.currentNode;
      if(!node.textContent?.trim()||node.parentElement?.closest('button,select,svg,style,textarea'))continue;
      range.selectNodeContents(node);
      for(const box of range.getClientRects())add(labels,box);
    }
  };
  const speed=type==='electric'||type==='fighting'? .34:type==='ghost'||type==='dark'?.105:.17;
  function paint(t:number,x:number,y:number){
    measure();
    c.save();
    c.globalCompositeOperation='lighter';
    for(const [i,[left,top,width,height]] of panels.entries()){
      if(width<60)continue;
      const hover=x>left&&x<left+width&&y>top&&y<top+height;
      const phase=(t*speed+i*.347)%1;
      const center=hover?x:left+16+(width-32)*(.5-.5*Math.cos(phase*Math.PI*2));
      const span=Math.min(width/2,hover?128:85);
      c.save();
      c.beginPath();c.rect(left+4,top,width-8,height);c.clip();
      c.translate(center,top+1.25);
      const lens=c.createLinearGradient(-span,0,span,0);
      lens.addColorStop(0,accent+'00');lens.addColorStop(.35,accent+'99');
      lens.addColorStop(.5,'#ffffff');lens.addColorStop(.65,trim+'aa');lens.addColorStop(1,trim+'00');
      c.fillStyle=lens;c.globalAlpha=hover?.9:.68;c.fillRect(-span,-.75,span*2,1.5);
      c.save();c.scale(1,.22);
      const glow=c.createRadialGradient(0,0,0,0,0,span);
      glow.addColorStop(0,accent+'96');glow.addColorStop(.4,accent+'42');glow.addColorStop(1,accent+'00');
      c.fillStyle=glow;c.fillRect(-span,-span,span*2,span*2);c.restore();
      c.strokeStyle=lens;
      const electric=type==='electric',flame=type==='fire',mist=type==='ghost';
      for(let j=0;j<(flame||mist?6:3);j++){
        c.beginPath();
        for(let n=-24;n<=24;n++){
          const u=n/24, d=(1-u*u);
          const roll=Math.sin(5*u+t*2+i+j*.74);
          const offset=electric?Math.sin(n*307+Math.floor(11*t)+j)*4:
            flame?Math.abs(Math.sin(9*u+t*3+j))*Math.cos(4*u-t+j)*7:
            mist?Math.sin(4*u+t+j*.4)*6:roll*2;
          c.lineTo(span*u,2+d*(5+offset+roll*(hover?4:2)+j*1.25));
        }
        c.lineWidth=j===0?1.1:.7;c.globalAlpha=(hover?.56:.32)/(1+j*.44);c.stroke();
      }
      c.restore();
    }
    c.restore();
    for(const [l,top,w,h] of labels)c.clearRect(l-1,top-1,w+2,h+2);
  }
  return {paint,dispose(){watch.disconnect();size.disconnect();root.removeEventListener('scroll',invalidate,true)}};
}
