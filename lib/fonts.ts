import { Comfortaa, Fredoka, Lora, Nunito, Patrick_Hand, Quicksand } from "next/font/google";

/*
 * Optional fonts (picked in ⚙ Settings). next/font downloads them at build
 * time and serves them from this site; each is only fetched by the browser
 * once something on the page uses it. Each sets a CSS variable that
 * lib/settings.tsx points --font at. (Options must be written out literally.)
 */
const nunito = Nunito({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-nunito" });
const quicksand = Quicksand({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-quicksand" });
const comfortaa = Comfortaa({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-comfortaa" });
const fredoka = Fredoka({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-fredoka" });
const patrickHand = Patrick_Hand({ subsets: ["latin"], display: "swap", preload: false, weight: "400", variable: "--font-patrick-hand" });
const lora = Lora({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-lora" });

/** Class names that define all the font variables; put them on <html>. */
export const fontVariables = [nunito, quicksand, comfortaa, fredoka, patrickHand, lora]
  .map((f) => f.variable)
  .join(" ");
