import { useEffect, useState } from "react";
import type { SupplyOverlayState } from "./types";

export function VisionWallpaper({overlay,preview=false}:{overlay:SupplyOverlayState["overlay"];preview?:boolean}){
  const {wallpaperImage:source,wallpaperFit,wallpaperDim}=overlay;
  const local=location.protocol==="file:" && source.startsWith("/desktop-wallpaper/");
  const [resolved,setResolved]=useState("");
  const [failed,setFailed]=useState("");
  useEffect(()=>{
    if(!local)return;
    let current=true;
    const [name,version]=source.slice("/desktop-wallpaper/".length).split("?");
    window.pokemmoDesktop?.visionWallpaperURL?.(name).then(url=>{
      if(current && url)setResolved(url+"?"+version);
      else if(current)setFailed(source);
    }).catch(()=>{if(current)setFailed(source)});
    return ()=>{current=false};
  },[source,local]);
  const url=local?resolved:source;
  if(failed===source)return preview?<small>Wallpaper unavailable. Choose the image again.</small>:null;
  if(!url)return null;
  return <div className={preview?"wallpaper-sample":"optic-wallpaper"} style={{backgroundColor:"#000"}}>
    <img src={url} alt={preview?"Wallpaper preview":""} draggable={false} onError={()=>setFailed(source)}
      style={{objectFit:wallpaperFit==="stretch"?"fill":wallpaperFit,opacity:1-wallpaperDim/100}}/>
    {preview&&<strong>NYNX VISION</strong>}
  </div>
}
