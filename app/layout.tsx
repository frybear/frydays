import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Frydays",
  description: "A minimal weekly planner",
  appleWebApp: { capable: true, title: "Frydays", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Relative links, so they work under the GitHub Pages /frydays/ path. */}
        <link rel="manifest" href="manifest.webmanifest" />
        <link rel="apple-touch-icon" href="apple-touch-icon.png" />
        <link rel="icon" href="favicon.png" type="image/png" />
      </head>
      <body>{children}</body>
    </html>
  );
}
