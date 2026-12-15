import type { NextConfig } from "next";

// GitHub Pages serves project sites from /<repo-name>. The deploy workflow
// sets PAGES_BASE_PATH (e.g. "/frydays"); locally it is empty so the app
// runs at the root of http://localhost:3000.
const basePath = process.env.PAGES_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export", // static HTML export into ./out for GitHub Pages
  basePath,
  images: { unoptimized: true },
  trailingSlash: true,
};

export default nextConfig;
