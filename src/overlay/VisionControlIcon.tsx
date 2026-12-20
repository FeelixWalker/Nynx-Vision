import { memo, useId } from "react";
import redAlphaArtwork from "../assets/locked-alpha-icon-titlebar.png";

const emblems = {
  clock: {body:"M16 5a11 11 0 1 0 0 22 11 11 0 1 0 0-22M16 7.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 1 1 0-17M14.7 9.5h2.6v5.8l4.8 2.8-1.3 2.3-6.1-3.6Z",highlight:"M7 13Q9 6 16 6"},
  items: { body: "M7.5 11.7 16 7l8.5 4.7v8.5L16 25l-8.5-4.8Z", cuts: "M8 12l8 4.7 8-4.7M16 17v7", highlight: "m12.5 10 8 4.5v2l-2.2 1.2v-2l-8-4.5" },
  swarms: { body: "M22.5 8v3.7h-8.8l-1.3 1.4 1.4 1.2h5.8l3.3 3v4.1l-3.3 3.1H9.3v-3.7h8.6l1.3-1.3-1.3-1.4h-5.8l-3.4-3v-4L12 8Z", highlight: "M12.7 9.2h8.4" },
  roamers: { body: "M9 8h9.8l4 3.3v5.2l-3.1 2.6 3.8 5.4h-4.8L14.9 19h-2v5.5H9Zm3.9 3.7v3.8h4.5l1.5-1.1V13l-1.5-1.3Z", highlight: "M10.4 9.3h7.8" },
  hazards: { body: "M15.1 5.8a1.05 1.05 0 0 1 1.8 0l9.4 17.4a1 1 0 0 1-.9 1.5H6.6a1 1 0 0 1-.9-1.5Z", cuts: "M16 12v5.5m0 3.5v.1", highlight: "M7.8 22 15 8.7" },
  screenshot: { body: "M7 11h4l2-3h6l2 3h4v12H7Z", cuts: "M20.3 17a4.3 4.3 0 1 1-8.6 0 4.3 4.3 0 0 1 8.6 0ZM22 13.5h1", highlight: "M8.5 12.5H11l2.5-3" },
  lock: { body: "M10 14v-3.1a6 6 0 0 1 12 0V14h2v10.5H8V14Zm2.8 0h6.4v-3.1a3.2 3.2 0 1 0-6.4 0Z", cuts: "M16 18v3", highlight: "M9.7 15.7h12.6" },
  unlock: { body: "M11 14v-3.4a5.6 5.6 0 0 1 10.8-2.1l-2.5 1a2.9 2.9 0 0 0-5.6 1.1V14H24v10.5H8V14Z", cuts: "M16 18v3", highlight: "M9.7 15.7h12.6" },
  close: { body: "m9.8 7.3 6.2 6.2 6.2-6.2 2.5 2.5-6.2 6.2 6.2 6.2-2.5 2.5-6.2-6.2-6.2 6.2-2.5-2.5 6.2-6.2-6.2-6.2Z", highlight: "m10 9.5 5.5 5.6m3.1-.7 3.8-4" },
  add: { body: "M13.8 7h4.4v6.8H25v4.4h-6.8V25h-4.4v-6.8H7v-4.4h6.8Z", highlight: "M15.4 8.8v6.6H8.8" },
  sounds: { body: "M7 12h4l6-5v18l-6-5H7Z", cuts: "M10 14v4", highlight: "M20 12a5.2 5.2 0 0 1 0 8m2-11a8.8 8.8 0 0 1 0 14" },
  settings: { body: "m13.7 6-.6 2.4-2.8 1.5-2.3-.7-2 3.4 1.8 1.9v3l-1.8 1.9 2 3.4 2.3-.7 2.8 1.5.6 2.4h4.6l.6-2.4 2.8-1.5 2.3.7 2-3.4-1.8-1.9v-3l1.8-1.9-2-3.4-2.3.7-2.8-1.5-.6-2.4ZM16 12a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z", highlight: "M13 10.1a6.7 6.7 0 0 1 7.9 1.4" },
  events: { body: "M6 16h5l2.7-8.8 4 14.1 2.4-5.3H26v3H22l-5 8-3.5-12-1 4H6Z", highlight: "M7 12c3.5-4.7 10-6.2 16-3.4" },
  controls: { body: "M7 9h18v3H7Zm0 11h18v3H7Z", cuts: "M12 9v3m8 8v3", highlight: "M12 7v7m8 4v7" },
  trackers: { body: "M8 8h16v16H8Z", cuts: "M11 13h4m-4 4h6m-6 4h8", highlight: "m20 10 2 2-2 2" },
  presets: { body: "m16 7 9 5-9 5-9-5Zm-9 9 9 5 9-5v3l-9 5-9-5Z", cuts: "m16 10 3.6 2-3.6 2-3.6-2Z", highlight: "m8.7 12 7.3-4" },
} satisfies Record<string, {body: string; cuts?: string; highlight?: string}>;

export type VisionControlKind = "alpha" | keyof typeof emblems;

export const VisionControlIcon = memo(function VisionControlIcon({ kind, accent, glyphOnly=false }: { kind: VisionControlKind; accent: string; glyphOnly?:boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  if (kind === "alpha") return <span className="vision-control-icon" data-vision-icon="alpha" style={{ color: accent }} aria-hidden="true">
    <img className="vision-glyph-alpha-art" src={redAlphaArtwork} alt="" />
  </span>;
  const design: {body: string; cuts?: string; highlight?: string} = emblems[kind];

  return <span className="vision-control-icon" data-vision-icon={kind} style={{ color: accent }} aria-hidden="true">
    <svg viewBox={glyphOnly ? (kind==="hazards"?"4 4 24 24":"6 6 20 20") : "0 0 32 32"} fill="none" focusable="false">
        <defs>
          <radialGradient id={id + "-well"} cx=".52" cy=".26" r=".78">
            <stop stopColor="#26212c" />
            <stop offset="1" stopColor="#0b0d14" />
          </radialGradient>
          <linearGradient id={id + "-color"} x1="0" x2=".72" y1="0" y2="1">
            <stop stopColor="#fff" stopOpacity=".93" />
            <stop offset=".18" stopColor={accent} />
            <stop offset=".68" stopColor={accent} />
            <stop offset="1" stopColor={accent} stopOpacity=".67" />
          </linearGradient>
        </defs>
        {!glyphOnly && <><circle cx="16" cy="16" r="14.15" fill={"url(#" + id + "-well)"} stroke="currentColor" strokeWidth="1.15" />
        <circle cx="16" cy="16" r="11.9" stroke="currentColor" strokeWidth=".5" opacity=".4" />
        <path className="vision-medallion-light" d="M3.3 13a13.1 13.1 0 0 1 8.9-9.6m7.5 25.1a13.1 13.1 0 0 0 8.7-8.4"
          stroke="#fff" strokeWidth="1.1" strokeLinecap="round" /></>}
        <path d={design.body} fill={"url(#" + id + "-color)"} fillRule="evenodd" />
        {design.cuts && <path d={design.cuts} stroke="#11131d" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" />}
        {design.highlight && <path className="vision-medallion-detail" d={design.highlight} stroke={kind === "sounds" ? "currentColor" : "#fff"} strokeWidth=".85" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  </span>;
});
