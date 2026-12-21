import process from "node:process";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { visualizer } from "rollup-plugin-visualizer";

// Bundle analysis only when requested: `ANALYZE=1 vite build` writes stats.html.
const analyze = process.env.ANALYZE === "1";

export default defineConfig(({ command }) => ({
  // Production builds (`vite build`) intentionally ignore any local `.env` files
  // so deployments rely exclusively on environment variables injected by the
  // hosting provider or CI/CD pipeline. Local `vite` dev server still reads an
  // untracked `.env` file if you create one from `.env.example`.
  envDir: command === "build" ? false : process.cwd(),
  plugins: [
    react(),
    ...(analyze
      ? [
          visualizer({
            filename: "stats.html",
            gzipSize: true,
            brotliSize: true,
          }),
        ]
      : []),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          "vendor-redux": ["@reduxjs/toolkit", "react-redux", "redux-persist"],
        },
      },
    },
  },
  server: {
    allowedHosts: true,
    proxy: {
      "/api": {
        target: "https://fte002n1.salesmate.app",
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace(/^\/api(\/|$)/, "/"),
      },
    },
  },
}));
