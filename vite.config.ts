import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { passwordGatePlugin } from "./src/auth/unlockPlugin.ts";
import { normalizeBase } from "./src/basePath";

const dark = "#14160f";
const base = normalizeBase(process.env.VITE_BASE_PATH);

export default defineConfig({
  base,
  plugins: [
    react(),
    passwordGatePlugin(),
    VitePWA({
      disable: process.env.VITEST === "true",
      registerType: "autoUpdate",
      injectRegister: false,
      filename: "sw.js",
      manifestFilename: "manifest.webmanifest",
      includeAssets: ["favicon.svg", "icons/*.png"],
      manifest: {
        name: "BASH Creator",
        short_name: "BASH Creator",
        description: "Offline character creator for BASH Ultimate Edition.",
        lang: "en",
        start_url: base,
        scope: base,
        display: "standalone",
        background_color: dark,
        theme_color: dark,
        icons: [
          { src: `${base}icons/icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
          { src: `${base}icons/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
          { src: `${base}icons/icon-512-maskable.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: `${base}icons/apple-touch-icon.png`, sizes: "180x180", type: "image/png", purpose: "any" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff,woff2,webmanifest}"],
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [/^\/api\//, new RegExp(`^${base}api/`)],
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        runtimeCaching: [],
      },
    }),
  ],
  server: { host: "0.0.0.0", port: 5173 },
  preview: { host: "0.0.0.0", port: 4173 },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
