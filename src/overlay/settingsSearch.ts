export const VISION_SETTINGS_INDEX = [
  {panel:'appearance',section:'layout',label:'Button size',keywords:'hud button buttons scale scaling controls'},
  {panel:'appearance',section:'layout',label:'Button colors',keywords:'hex copy reset palette'},
  {panel:'appearance',section:'layout',label:'Panel order',keywords:'layout position hud panels'},
  {panel:'appearance',section:'overlay',label:'Opacity',keywords:'transparency scale layout'},
  {panel:'appearance',section:'styles',label:'Match Main App automatically',keywords:'sync inherit global defaults'},
  {panel:'appearance',section:'wallpaper',label:'Transparent background',keywords:'clear transparent transparency invisible iris'},
  {panel:'appearance',section:'wallpaper',label:'Eye movement',keywords:'blink animation gaze motion'},
  {panel:'appearance',section:'styles',label:'Style preset',keywords:'theme import export palette colors'},
  {panel:'appearance',section:'effects',label:'Interactive effects',keywords:'cursor ripple tilt performance quality reduced motion density'},
  {panel:'appearance',section:'wallpaper',label:'Wallpaper',keywords:'image background photo animated gif webp jpg png fit dim brightness'},
  {panel:'appearance',section:'overlay',label:'Panel blur',keywords:'background brightness frame colors'},
  {panel:'appearance',section:'overlay',label:'Panel opacity',keywords:'transparent clear background zero frost'},
  {panel:'appearance',section:'text',label:'Text colors',keywords:'font size headings values names location route region countdown timer labels'},
  {panel:'appearance',section:'tiers',label:'Tier glow',keywords:'tier box glow colors'},
  {panel:'appearance',section:'particles',label:'Pokémon particles',keywords:'tier type fantasy premium particle effect speed animation'},
  {panel:'appearance',section:'pokemon',label:'Pokemon style overrides',keywords:'species sprites individual'},
  {panel:'appearance',section:'settings',label:'Settings colors',keywords:'manager accent panel'},
  {panel:'audio',label:'Sounds and volume',keywords:'audio tone chime mute alpha swarm cave roamer individual alert sliders'},
  {panel:'clock',label:'Clock and timers',keywords:'reminder reminders calendar countdown daily real life'},
  {panel:'hotkeys',label:'Keyboard and gamepad controls',keywords:'hotkey hotkeys shortcut shortcuts controller'},
  {panel:'trackers',label:'Item trackers',keywords:'items supply counter supplies add item'},
  {panel:'events',label:'Visible swarm tiers',keywords:'hide tier filter swarms shiny visibility'},
  {panel:'events',label:'On-screen popups',keywords:'popup popups notifications alpha swarm arrival animation disable'},
  {panel:'events',label:'Live event alerts and sprites',keywords:'notifications alpha swarm cave roamer shiny ntfy feed'},
  {panel:'presets',label:'Tracker presets',keywords:'presets saved items'},
] as const;
export function findVisionSettings(query:string, standalone = false) {
  const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return words.length ? VISION_SETTINGS_INDEX.filter(entry=>
    (!standalone || !["Match Main App automatically","Button size","Panel order","Tracker presets"].includes(entry.label)) &&
    words.every(word=>`${entry.label} ${entry.keywords}`.toLowerCase().includes(word))) : [];
}
