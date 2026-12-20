import { NynxVisionMark } from '../components/NynxVisionMark';

export function VisionEmblem({color}:{color:string}) {
  return <span className="vision-emblem" aria-hidden="true"><NynxVisionMark className="nynx-hud-emblem" color={color}/></span>;
}

export function VisionHudMark({color}: {color:string}) {
  return <NynxVisionMark className="vision-hud-mark" color={color}/>;
}
