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
 * A small script for <head> that applies the theme, font and wallpaper saved in
 * Settings before the page is drawn, so they don't flash in the defaults.
 */
export const appearanceScript = `try{var s=JSON.parse(localStorage.getItem("frydays:settings")||"{}"),r=document.documentElement,f=${JSON.stringify(
  Object.fromEntries(FONTS.filter((f) => f.value !== "system").map((f) => [f.value, f.css])),
)}[s.font];if(f)r.style.setProperty("--font",f);if(s.theme&&s.theme!=="auto")r.dataset.theme=s.theme;var w=s.wallpaper;if(w&&w!=="none"){r.dataset.wallpaper="";r.style.setProperty("--wallpaper-fade",(s.wallpaperFade==null?${DEFAULT_FADE}:s.wallpaperFade)/100);var g=${JSON.stringify(
  Object.fromEntries(WALLPAPERS.map((w) => [w.value, w.css])),
)}[w];if(g)r.style.setProperty("--wallpaper",g)}}catch(e){}`;
