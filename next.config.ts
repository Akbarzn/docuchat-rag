import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
    // pdfjs-dist references the `canvas` package only in its Node-only
    // factory; stub it out so the browser bundle builds.
    resolveAlias: {
      canvas: "./lib/canvas-stub.ts",
    },
  },
};

export default nextConfig;
