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

/**
 * A small script for <head> that applies the font saved in Settings before
 * the page is drawn, so it doesn't flash in the default font first.
 */
export const fontScript = `try{var f=${JSON.stringify(
  Object.fromEntries(FONTS.filter((f) => f.value !== "system").map((f) => [f.value, f.css])),
)}[JSON.parse(localStorage.getItem("frydays:settings")||"{}").font];if(f)document.documentElement.style.setProperty("--font",f)}catch(e){}`;
