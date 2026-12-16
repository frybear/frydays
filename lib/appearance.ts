export const SYSTEM_FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

/** Font choices; `css` is what --font becomes (variables from lib/fonts.ts). */
export const FONTS = [
  { value: "system", title: "System", detail: "Clean and familiar", css: SYSTEM_FONT },
  { value: "nunito", title: "Nunito", detail: "Soft and rounded", css: `var(--font-nunito), ${SYSTEM_FONT}` },
  { value: "quicksand", title: "Quicksand", detail: "Light and airy", css: `var(--font-quicksand), ${SYSTEM_FONT}` },
  { value: "comfortaa", title: "Comfortaa", detail: "Round and dreamy", css: `var(--font-comfortaa), ${SYSTEM_FONT}` },
  { value: "fredoka", title: "Fredoka", detail: "Bubbly and playful", css: `var(--font-fredoka), ${SYSTEM_FONT}` },
  { value: "patrick-hand", title: "Patrick Hand", detail: "Handwritten, like a paper planner", css: `var(--font-patrick-hand), ${SYSTEM_FONT}` },
  { value: "lora", title: "Lora", detail: "A calm serif, like a book", css: `var(--font-lora), Georgia, serif` },
] as const;
export type FontName = (typeof FONTS)[number]["value"];

type ThemeVars = {
  bg: string;
  text: string;
  muted: string;
  line: string;
  accent: string;
  hover: string;
  dark: boolean;
};

/**
 * Color themes. "auto" follows the device's light/dark setting (the colors in
 * app/globals.css); the rest set the page colors themselves. `accent` marks
 * today. Light and dark repeat globals.css so they can be forced.
 */
export const THEMES = [
  { value: "auto", title: "Match device", vars: null },
  {
    value: "light",
    title: "Light",
    vars: { bg: "#ffffff", text: "#1f2328", muted: "#8a8f98", line: "#e7e8ec", accent: "#e5484d", hover: "#f4f5f7", dark: false },
  },
  {
    value: "dark",
    title: "Dark",
    vars: { bg: "#17181b", text: "#e8e9ec", muted: "#7d828c", line: "#2a2c31", accent: "#ff6369", hover: "#212327", dark: true },
  },
  {
    value: "lavender",
    title: "Lavender",
    vars: { bg: "#f8f5fe", text: "#2a2140", muted: "#8d84a3", line: "#e7dff6", accent: "#8b5cf6", hover: "#efe8fc", dark: false },
  },
  {
    value: "twilight",
    title: "Twilight",
    vars: { bg: "#1c1627", text: "#ece6f8", muted: "#8f85a8", line: "#30283f", accent: "#b794ff", hover: "#261f35", dark: true },
  },
  {
    value: "mint",
    title: "Mint",
    vars: { bg: "#f3faf6", text: "#1c2b24", muted: "#7d958a", line: "#d9eae1", accent: "#1f9a68", hover: "#e7f3ec", dark: false },
  },
  {
    value: "peach",
    title: "Peach",
    vars: { bg: "#fff7f1", text: "#352620", muted: "#a08b80", line: "#f2e1d5", accent: "#ec6f45", hover: "#fbece2", dark: false },
  },
  {
    value: "midnight",
    title: "Midnight",
    vars: { bg: "#111827", text: "#e3e9f3", muted: "#7c879b", line: "#232f44", accent: "#60a5fa", hover: "#1a2438", dark: true },
  },
  {
    value: "lilac",
    title: "Lilac",
    vars: { bg: "#efe6fb", text: "#2c1f45", muted: "#8a7aa6", line: "#dccdf3", accent: "#9b4dff", hover: "#e5d9f8", dark: false },
  },
  {
    value: "blossom",
    title: "Blossom",
    vars: { bg: "#fdf0f4", text: "#3a1f2a", muted: "#a5838f", line: "#f3dae3", accent: "#e0457b", hover: "#f9e3eb", dark: false },
  },
  {
    value: "sky",
    title: "Sky",
    vars: { bg: "#eef6fd", text: "#1a2a3a", muted: "#7f93a8", line: "#d6e6f5", accent: "#2f86de", hover: "#e1eefa", dark: false },
  },
  {
    value: "butter",
    title: "Butter",
    vars: { bg: "#fffaea", text: "#33301f", muted: "#a39c7c", line: "#f1e9c9", accent: "#d99a00", hover: "#fbf2d4", dark: false },
  },
  {
    value: "sage",
    title: "Sage",
    vars: { bg: "#eef2ea", text: "#252c22", muted: "#86917f", line: "#dbe2d4", accent: "#5e8a4f", hover: "#e3e9dd", dark: false },
  },
  {
    value: "latte",
    title: "Latte",
    vars: { bg: "#f6efe7", text: "#33271e", muted: "#9c8b7c", line: "#e8dccf", accent: "#b06a3b", hover: "#efe4d8", dark: false },
  },
  {
    value: "plum",
    title: "Plum",
    vars: { bg: "#2a1623", text: "#f5e6ef", muted: "#a68598", line: "#3f2535", accent: "#ff7ab6", hover: "#351d2d", dark: true },
  },
  {
    value: "forest",
    title: "Forest",
    vars: { bg: "#142019", text: "#e2efe6", muted: "#7d9585", line: "#223429", accent: "#5fd08f", hover: "#1b2a21", dark: true },
  },
  {
    value: "ocean",
    title: "Ocean",
    vars: { bg: "#0f2229", text: "#dff0f3", muted: "#76939b", line: "#1d3640", accent: "#3fd0d4", hover: "#152c35", dark: true },
  },
  {
    value: "mocha",
    title: "Mocha",
    vars: { bg: "#231b17", text: "#f0e6de", muted: "#9b8a7e", line: "#372b24", accent: "#f0a35e", hover: "#2c221d", dark: true },
  },
] as const satisfies readonly { value: string; title: string; vars: ThemeVars | null }[];
export type ThemeName = (typeof THEMES)[number]["value"];

/** CSS for every theme, as html[data-theme="..."] rules (put in <head>). */
export const themeCss = THEMES.map(({ value, vars }) =>
  vars
    ? `:root[data-theme="${value}"]{--bg:${vars.bg};--text:${vars.text};--muted:${vars.muted};--line:${vars.line};` +
      `--accent:${vars.accent};--hover:${vars.hover};--tint-boost:${vars.dark ? 1.3 : 1};color-scheme:${vars.dark ? "dark" : "light"}}`
    : "",
).join("");

/** How much of the theme's background covers a wallpaper, in percent. */
export const DEFAULT_FADE = 55;

/** Built-in wallpapers: soft gradients ("custom" is the user's own picture). */
export const WALLPAPERS = [
  { value: "cotton-candy", title: "Cotton candy", css: "linear-gradient(160deg, #fbc2eb 0%, #a6c1ee 100%)" },
  { value: "lilac-sky", title: "Lilac sky", css: "linear-gradient(160deg, #e0c3fc 0%, #8ec5fc 100%)" },
  { value: "apricot", title: "Apricot", css: "linear-gradient(160deg, #ffecd2 0%, #fcb69f 100%)" },
  { value: "meadow", title: "Meadow", css: "linear-gradient(160deg, #e2f7b5 0%, #96e6a1 100%)" },
  { value: "dusk", title: "Dusk", css: "linear-gradient(160deg, #2b1055 0%, #7597de 100%)" },
  { value: "aurora", title: "Aurora", css: "linear-gradient(160deg, #1a1a40 0%, #4a2c6d 50%, #1f6f78 100%)" },
  { value: "deep-sea", title: "Deep sea", css: "linear-gradient(160deg, #0f2027 0%, #203a43 50%, #2c5364 100%)" },
] as const;
export type WallpaperName = "none" | "custom" | (typeof WALLPAPERS)[number]["value"];

/**
 * A small script for <head> that applies the theme, font, wallpaper and cursor saved in
 * Settings before the page is drawn, so they don't flash in the defaults.
 */
export const appearanceScript = `try{var s=JSON.parse(localStorage.getItem("frydays:settings")||"{}"),r=document.documentElement,f=${JSON.stringify(
  Object.fromEntries(FONTS.filter((f) => f.value !== "system").map((f) => [f.value, f.css])),
)}[s.font];if(f)r.style.setProperty("--font",f);if(s.theme&&s.theme!=="auto")r.dataset.theme=s.theme;var w=s.wallpaper;if(w&&w!=="none"){r.dataset.wallpaper="";r.style.setProperty("--wallpaper-fade",(s.wallpaperFade==null?${DEFAULT_FADE}:s.wallpaperFade)/100);var g=${JSON.stringify(
  Object.fromEntries(WALLPAPERS.map((w) => [w.value, w.css])),
)}[w];if(g)r.style.setProperty("--wallpaper",g)}if((s.cursor||"paw")!=="normal")r.dataset.cursor=s.cursor||"paw";r.dataset.paw=s.pawCoat||"gray";r.dataset.doneStyle=s.doneStyle||"check"}catch(e){}`;

/** Cursors to choose from in Settings ("normal" is the browser's own). */
export const CURSORS = [
  {
    value: "paw",
    title: "Cat paw",
    detail: "A cat's leg reaching in. Its toes spread over things you can click, and it clenches while you drag.",
  },
  { value: "normal", title: "Normal", detail: "Your computer's usual pointer." },
] as const;
export type CursorName = (typeof CURSORS)[number]["value"];
export const DEFAULT_CURSOR: CursorName = "paw";

type Toe = [x: number, y: number, r: number];
/** The paw's shape: [x, y, rx, ry] of its back, then its toes. */
const PAWS: Record<"rest" | "spread" | "fist", { paw: [number, number, number, number]; toes: Toe[]; fist?: boolean }> = {
  rest: { paw: [16, 10.5, 6.6, 6.4], toes: [[10.9, 6.6, 2.5], [14.4, 4.6, 2.6], [17.9, 4.6, 2.6], [21.2, 6.6, 2.5]] },
  spread: { paw: [16, 10.5, 7, 6.6], toes: [[9.6, 5.6, 2.5], [13.8, 3.3, 2.6], [18.4, 3.3, 2.6], [22.4, 5.6, 2.5]] },
  fist: { paw: [16, 12, 6.9, 6.2], toes: [[11.4, 8.4, 2.1], [14.6, 7, 2.2], [17.8, 7, 2.2], [20.8, 8.4, 2.1]], fist: true },
};

/** Cat coats for the paw cursor. */
type Coat = {
  /** The leg's fur, and the paw's if `paw` isn't given (a "sock"). */
  fur: string;
  paw?: string;
  /** Outline, and the lines between the toes. */
  line: string;
  gap?: string;
  /** Tabby stripes, or calico patches (in order: the light one, the dark one). */
  stripes?: string;
  patches?: [string, string];
};
export const COATS = [
  { value: "gray", title: "Gray tabby", coat: { fur: "#b4b8bf", stripes: "#7f848e", line: "#383b42" } },
  { value: "orange", title: "Orange tabby", coat: { fur: "#f6b26b", stripes: "#dd8237", line: "#5a3a22" } },
  { value: "brown", title: "Brown tabby", coat: { fur: "#c29467", stripes: "#80593a", line: "#3e2a1a" } },
  { value: "black", title: "Black", coat: { fur: "#3d3a3a", line: "#151313", gap: "#8a8282" } },
  { value: "white", title: "White", coat: { fur: "#fdfbf7", line: "#6d6460", gap: "#b5aba5" } },
  { value: "tuxedo", title: "Tuxedo", coat: { fur: "#3d3a3a", paw: "#fdfbf7", line: "#151313", gap: "#a59c97" } },
  { value: "siamese", title: "Siamese", coat: { fur: "#f1e6d3", paw: "#6e4c3b", line: "#3e2a20", gap: "#c9a891" } },
  {
    value: "calico",
    title: "Calico",
    coat: { fur: "#fdfbf7", line: "#5a4a40", gap: "#b5aba5", patches: ["#f0a35e", "#3d3a3a"] },
  },
] as const satisfies readonly { value: string; title: string; coat: Coat }[];
export type CoatName = (typeof COATS)[number]["value"];
/** Also written into appearanceScript above. */
export const DEFAULT_COAT: CoatName = "gray";

/**
 * The back of a cat's front leg, reaching in from the bottom right with its
 * toes up and to the left, for a 32px cursor. It's drawn pointing straight up
 * and then tilted: a light rim, a dark outline, the fur on top, then markings
 * (kept inside the fur) and the lines between the toes.
 */
export function legSvg(kind: keyof typeof PAWS, coat: Coat) {
  const { paw: [px, py, rx, ry], toes, fist } = PAWS[kind];
  const leg = `<rect x='11' y='12' width='10' height='40' rx='4'/>`;
  const paw =
    `<ellipse cx='${px}' cy='${py}' rx='${rx}' ry='${ry}'/>` +
    toes.map(([x, y, r]) => `<circle cx='${x}' cy='${y}' r='${r}'/>`).join("");
  const shape = leg + paw;
  const gaps = toes
    .slice(1)
    .map(([x, y], i) => {
      const gx = (x + toes[i][0]) / 2;
      const gy = (y + toes[i][1]) / 2 + 0.6;
      return `<path d='M${gx} ${gy}l${((gx - 16) * 0.1).toFixed(2)} ${fist ? 1.6 : 2.8}'/>`;
    })
    .join("");
  const knuckles = fist ? `<path d='M10.9 11.2q5.1 -2.2 10.2 0'/>` : "";
  let marks = "";
  if (coat.stripes) {
    const bands = [20, 25.5, 31].map((y) => `<path d='M10 ${y + 1.2}q6 -3 12 0'/>`).join("");
    marks = `<g fill='none' stroke='${coat.stripes}' stroke-width='2.2'>${bands}</g>`;
  } else if (coat.patches) {
    const [light, dark] = coat.patches;
    marks =
      `<ellipse cx='12' cy='22' rx='5' ry='5.5' fill='${light}'/>` +
      `<ellipse cx='21.5' cy='30' rx='5.5' ry='5' fill='${dark}'/>` +
      `<ellipse cx='${px + 3.5}' cy='${py - 1.5}' rx='4' ry='3.6' fill='${light}'/>`;
  }
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'>` +
    `<defs><clipPath id='f'>${shape}</clipPath></defs>` +
    `<g transform='translate(-0.5 0.5) rotate(-40 16 16)' stroke-linejoin='round' stroke-linecap='round'>` +
    `<g fill='#fff' stroke='#fff' stroke-opacity='.85' stroke-width='4.6'>${shape}</g>` +
    `<g fill='${coat.line}' stroke='${coat.line}' stroke-width='2.6'>${shape}</g>` +
    `<g fill='${coat.fur}'>${leg}</g><g fill='${coat.paw ?? coat.fur}'>${paw}</g>` +
    `<g clip-path='url(#f)'>${marks}</g>` +
    `<g fill='none' stroke='${coat.gap ?? coat.line}' stroke-width='1.1'>${gaps}${knuckles}</g>` +
    `</g></svg>`
  );
}

/** Points with the tip of its toes, wherever the paw is. */
const legCursor = (kind: keyof typeof PAWS, coat: Coat, fallback: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(legSvg(kind, coat))}") 7 4, ${fallback}`;

const CLICKABLE =
  'a[href],button:not(:disabled),[role="button"],[role="tab"],[role="radio"],label,summary,select,' +
  'input[type="checkbox"],input[type="radio"],input[type="range"],input[type="color"],input[type="file"]';
const TYPING =
  'input:not([type="checkbox"],[type="radio"],[type="range"],[type="color"],[type="file"]),textarea,[contenteditable="true"]';

/**
 * CSS for the paw cursor (put in <head>): the paw everywhere except where you
 * type, toes spread over anything clickable, and a fist while dragging
 * (html[data-clench], set by lib/settings while the mouse is held and moved).
 * Each coat (html[data-paw]) sets the three pictures as variables.
 */
export const cursorCss =
  COATS.map(
    ({ value, coat }) =>
      `:root[data-paw="${value}"]{--paw-rest:${legCursor("rest", coat, "auto")};` +
      `--paw-spread:${legCursor("spread", coat, "pointer")};--paw-fist:${legCursor("fist", coat, "grabbing")}}`,
  ).join("") +
  `:root[data-cursor="paw"],:root[data-cursor="paw"] *{cursor:var(--paw-rest)!important}` +
  `:root[data-cursor="paw"] :is(${CLICKABLE}),:root[data-cursor="paw"] :is(${CLICKABLE}) *{cursor:var(--paw-spread)!important}` +
  `:root[data-cursor="paw"] :is(${TYPING}){cursor:text!important}` +
  `:root[data-cursor="paw"][data-clench][data-clench],:root[data-cursor="paw"][data-clench][data-clench] *{cursor:var(--paw-fist)!important}`;
