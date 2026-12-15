import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Frydays",
  description: "A minimal weekly planner",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
