const SHOWDOWN_BASE_URL = "https://play.pokemonshowdown.com/sprites";
const LOCAL_ASSET_BASE_URL = import.meta.env.BASE_URL || "/";
export type SpriteStyle = "gen5" | "ani";

export function withSpriteVariant(source:string, variant:"normal"|"shiny") {
  try {
    const url=new URL(source,"https://nynx.local"), parts=url.pathname.split("/");
    const sprites=parts.indexOf("sprites");
    if(sprites<0)return source;
    if(["2d","3d"].includes(parts[sprites+1])) {
      const current=parts[sprites+2];
      if(["normal","shiny","alpha","shalpha"].includes(current)) parts[sprites+2]=["alpha","shalpha"].includes(current) ? variant==="shiny"?"shalpha":"alpha" : variant;
    } else if(url.hostname==="play.pokemonshowdown.com") {
      const folder=parts[sprites+1].replace(/-shiny$/,"");
      if(["ani","gen5ani","gen5","dex"].includes(folder)) parts[sprites+1]=`${folder}${variant==="shiny"?"-shiny":""}`;
    } else return source;
    url.pathname=parts.join("/");
    return /^https?:/i.test(source)?url.href:`${url.pathname}${url.search}${url.hash}`;
  } catch {return source;}
}
type LocalSpriteVariant = "normal" | "shiny" | "alpha" | "shalpha";
export const SPRITE_STYLE_STORAGE_KEY = "pokemmo-dex-sprite-style-v1";

const FORM_WORDS_TO_DROP = new Set(["form", "forme", "mode"]);

const KNOWN_SHOWDOWN_NAMES: Record<string, string> = {
  "farfetch'd": "farfetchd",
  "mime jr": "mimejr",
  "mime jr.": "mimejr",
  "mr mime": "mrmime",
  "mr. mime": "mrmime",
  "nidoran f": "nidoranf",
  "nidoran m": "nidoranm",
  "porygon z": "porygonz",
  "porygon-z": "porygonz",
  "nidoran\u2640": "nidoranf",
  "nidoran\u2642": "nidoranm",
  "nidoran\u00e2\u2122\u20ac": "nidoranf",
  "nidoran\u00e2\u2122\u201a": "nidoranm",
  "type: null": "typenull",
  "flab\u00e9b\u00e9": "flabebe",
  "flab\u00c3\u00a9b\u00c3\u00a9": "flabebe",
  "sirfetch'd": "sirfetchd",
  "giratina (origin forme)": "giratina-origin",
  "giratina (origin)": "giratina-origin",
  "shaymin (sky forme)": "shaymin-sky",
  "shaymin (sky)": "shaymin-sky",
  "wormadam (sandy cloak)": "wormadam-sandy",
  "wormadam (sandy)": "wormadam-sandy",
  "wormadam (trash cloak)": "wormadam-trash",
  "wormadam (trash)": "wormadam-trash",
  "rotom (heat)": "rotom-heat",
  "rotom (wash)": "rotom-wash",
  "rotom (frost)": "rotom-frost",
  "rotom (fan)": "rotom-fan",
  "rotom (mow)": "rotom-mow",
  "castform (sunny)": "castform-sunny",
  "castform (rainy)": "castform-rainy",
  "castform (snowy)": "castform-snowy",
  "basculin (blue-striped)": "basculin-bluestriped",
  "basculin blue-striped": "basculin-bluestriped",
  "darmanitan (zen)": "darmanitan-zen",
  "meloetta (pirouette)": "meloetta-pirouette",
  "deoxys (speed)": "deoxys-speed",
  "ho-oh": "ho-oh",
};

const LOCAL_SPRITE_NAME_ALIASES: Record<string, string[]> = {
  mimejr: ["mime-jr", "mimejr"],
  "mime-jr": ["mime-jr", "mimejr"],
  mrmime: ["mr-mime", "mrmime"],
  "mr-mime": ["mr-mime", "mrmime"],
  nidoranf: ["nidoranf", "nidoran-f"],
  "nidoran-f": ["nidoranf", "nidoran-f"],
  nidoranm: ["nidoran-m", "nidoranm"],
  "nidoran-m": ["nidoran-m", "nidoranm"],
};

const removeDiacritics = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const cleanSpecialSymbols = (value: string) =>
  value
    .replace(/\u2640/g, "f")
    .replace(/\u2642/g, "m")
    .replace(/\u00e2\u2122\u20ac/g, "f")
    .replace(/\u00e2\u2122\u201a/g, "m");

const toPokemonId = (value: string) =>
  cleanSpecialSymbols(removeDiacritics(value).toLowerCase())
    .replace(/['\u00e2\u20ac\u2122.:]/g, "")
    .replace(/[^a-z0-9]/g, "");

const toFormId = (value: string) =>
  cleanSpecialSymbols(removeDiacritics(value).toLowerCase())
    .replace(/['\u00e2\u20ac\u2122.:]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((part) => part && !FORM_WORDS_TO_DROP.has(part))
    .join("-");

export const normalizeSpriteName = (name: string, override?: string) => {
  if (override) {
    return override;
  }

  const cleaned = name.trim().toLowerCase();
  const known = KNOWN_SHOWDOWN_NAMES[cleaned];

  if (known) {
    return known;
  }

  const parenthetical = name.match(/^(.+?)\s*\((.+?)\)$/);

  if (parenthetical) {
    const [, base, form] = parenthetical;
    const baseId = toPokemonId(base);
    const formId = toFormId(form);
    return formId ? `${baseId}-${formId}` : baseId;
  }

  return toPokemonId(name);
};

export const loadSpriteStylePreference = (): SpriteStyle => {
  if (typeof window === "undefined") {
    return "gen5";
  }

  return window.localStorage.getItem(SPRITE_STYLE_STORAGE_KEY) === "ani" ? "ani" : "gen5";
};

export const saveSpriteStylePreference = (style: SpriteStyle) => {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(SPRITE_STYLE_STORAGE_KEY, style);
};

export const is3dSpriteModeAvailable = async () => {
  if (typeof window === "undefined") return false;
  const statusLoader = window.pokemmoDesktop?.get3dSpritePackStatus;
  if (!statusLoader) return true;
  try {
    return (await statusLoader()).enabled;
  } catch {
    return false;
  }
};

export const requestSpriteStyleSelection = async (style: SpriteStyle) => {
  if (style === "gen5" || typeof window === "undefined") return true;
  const requester = window.pokemmoDesktop?.request3dSpriteMode;
  if (!requester) {
    return window.confirm(
      "3D sprites use the online Pokemon Showdown sprite library in this preview. Continue?",
    );
  }
  try {
    return (await requester()).enabled;
  } catch {
    return false;
  }
};

export const getShowdownSpriteUrl = (
  name: string,
  variant: "normal" | "shiny",
  override?: string,
) => {
  const folder = variant === "shiny" ? "ani-shiny" : "ani";
  return `${SHOWDOWN_BASE_URL}/${folder}/${normalizeSpriteName(name, override)}.gif`;
};

const getRemoteShowdownSpriteSources = (
  name: string,
  variant: "normal" | "shiny",
  override?: string,
  style: SpriteStyle = "gen5",
) => {
  const spriteName = normalizeSpriteName(name, override);
  const gen5Folders =
    variant === "shiny"
      ? [
          ["gen5ani-shiny", "gif"],
          ["ani-shiny", "gif"],
          ["gen5-shiny", "png"],
          ["dex-shiny", "png"],
        ]
      : [
          ["gen5ani", "gif"],
          ["ani", "gif"],
          ["gen5", "png"],
          ["dex", "png"],
        ];
  const aniFolders =
    variant === "shiny"
      ? [
          ["ani-shiny", "gif"],
          ["gen5ani-shiny", "gif"],
          ["dex-shiny", "png"],
        ]
      : [
          ["ani", "gif"],
          ["gen5ani", "gif"],
          ["dex", "png"],
        ];
  const folders = style === "ani" ? aniFolders : gen5Folders;

  return folders.map(
    ([folder, extension]) => `${SHOWDOWN_BASE_URL}/${folder}/${spriteName}.${extension}`,
  );
};

export const getShowdownSpriteSources = (
  name: string,
  variant: "normal" | "shiny",
  override?: string,
  style: SpriteStyle = "gen5",
) => {
  const spriteName = normalizeSpriteName(name, override);
  const localFolder = style === "ani" ? "3d" : "2d";
  const localNames = LOCAL_SPRITE_NAME_ALIASES[spriteName] ?? [spriteName];
  const localSources = localNames.map(
    (localName) => `${LOCAL_ASSET_BASE_URL}sprites/${localFolder}/${variant}/${localName}.gif`,
  );
  const portableFallbackSources = style === "ani"
    ? localNames.map(
        (localName) => `${LOCAL_ASSET_BASE_URL}sprites/2d/${variant}/${localName}.gif`,
      )
    : [];

  return [...new Set([
    ...localSources,
    ...getRemoteShowdownSpriteSources(name, variant, override, style),
    ...portableFallbackSources,
  ])];
};

export const getLocalSpriteUrl = (
  name: string,
  variant: LocalSpriteVariant,
  override?: string,
  style: SpriteStyle = "gen5",
) => {
  const spriteName = normalizeSpriteName(name, override);
  const localFolder = style === "ani" ? "3d" : "2d";
  const [localName] = LOCAL_SPRITE_NAME_ALIASES[spriteName] ?? [spriteName];
  return `${LOCAL_ASSET_BASE_URL}sprites/${localFolder}/${variant}/${localName}.gif`;
};

const getLocalSpriteSources = (
  name: string,
  variant: LocalSpriteVariant,
  override?: string,
  style: SpriteStyle = "gen5",
) => {
  const spriteName = normalizeSpriteName(name, override);
  const localFolder = style === "ani" ? "3d" : "2d";
  const localNames = LOCAL_SPRITE_NAME_ALIASES[spriteName] ?? [spriteName];
  return [...new Set(localNames.map(
    (localName) => `${LOCAL_ASSET_BASE_URL}sprites/${localFolder}/${variant}/${localName}.gif`,
  ))];
};

const getPortableFallbackSources = (
  name: string,
  variant: LocalSpriteVariant,
  override?: string,
  style: SpriteStyle = "gen5",
) => style === "ani" ? getLocalSpriteSources(name, variant, override, "gen5") : [];

export const getPokemonSpriteSources = (
  name: string,
  variant: LocalSpriteVariant,
  override?: string,
  style: SpriteStyle = "gen5",
) => {
  const localSources = getLocalSpriteSources(name, variant, override, style);
  const portableFallbackSources = getPortableFallbackSources(name, variant, override, style);

  if (variant === "alpha") {
    // Use the current base animation and live aura before legacy baked effects.
    const generatedAuraSources = getLocalSpriteSources(name, "normal", override, style);
    const portableGeneratedAuraSources = getPortableFallbackSources(name, "normal", override, style);
    return [...new Set([
      ...generatedAuraSources,
      ...getRemoteShowdownSpriteSources(name, "normal", override, style),
      ...portableGeneratedAuraSources,
      ...localSources,
      ...portableFallbackSources,
    ])];
  }

  if (variant === "shalpha") {
    const generatedAuraSources = getLocalSpriteSources(name, "shiny", override, style);
    const portableGeneratedAuraSources = getPortableFallbackSources(name, "shiny", override, style);
    return [...new Set([
      ...generatedAuraSources,
      ...getRemoteShowdownSpriteSources(name, "shiny", override, style),
      ...portableGeneratedAuraSources,
      ...localSources,
      ...portableFallbackSources,
    ])];
  }

  return [...new Set([
    ...getShowdownSpriteSources(name, variant, override, style),
    ...portableFallbackSources,
  ])];
};
