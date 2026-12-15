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
] as const satisfies readonly { value: string; title: string; vars: ThemeVars | null }[];
export type ThemeName = (typeof THEMES)[number]["value"];

/** CSS for every theme, as html[data-theme="..."] rules (put in <head>). */
export const themeCss = THEMES.map(({ value, vars }) =>
  vars
    ? `:root[data-theme="${value}"]{--bg:${vars.bg};--text:${vars.text};--muted:${vars.muted};--line:${vars.line};` +
      `--accent:${vars.accent};--hover:${vars.hover};--tint-boost:${vars.dark ? 1.3 : 1};color-scheme:${vars.dark ? "dark" : "light"}}`
    : "",
).join("");

/**
 * A small script for <head> that applies the theme and font saved in
 * Settings before the page is drawn, so they don't flash in the defaults.
 */
export const appearanceScript = `try{var s=JSON.parse(localStorage.getItem("frydays:settings")||"{}"),r=document.documentElement,f=${JSON.stringify(
  Object.fromEntries(FONTS.filter((f) => f.value !== "system").map((f) => [f.value, f.css])),
)}[s.font];if(f)r.style.setProperty("--font",f);if(s.theme&&s.theme!=="auto")r.dataset.theme=s.theme}catch(e){}`;
