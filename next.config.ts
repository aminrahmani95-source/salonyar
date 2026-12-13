import type { NextConfig } from "next";
import pkg from "./package.json";

/**
 * Static site for GitHub Pages (no Node server): `next build` writes plain
 * files to ./out, and DEPLOY.bat publishes them to the gh-pages branch.
 *
 * The site lives at https://<github-user>.github.io/salonyar/ — so in a
 * production build every link starts with /salonyar. `npm run dev` and
 * LOCAL_BUILD=1 builds run at the site root instead.
 */
const REPO_NAME = "salonyar";
const isPagesBuild = process.env.NODE_ENV === "production" && !process.env.LOCAL_BUILD;
const basePath = isPagesBuild ? `/${REPO_NAME}` : "";
const buildStamp = new Date().toISOString().slice(0, 16).replace("T", " ");

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_APP_VERSION: `${pkg.version} (${buildStamp})`,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
