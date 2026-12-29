import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { receiptAssets } from "./scripts/receipt-assets";
import pkg from "./package.json";

// KAPITAL_TARGET=artifact builds one self-contained bundle (no service worker,
// relative paths) that can be inlined into a single HTML page.
const artifact = process.env.KAPITAL_TARGET === "artifact";

export default defineConfig({
  // one version number for the app, taken from package.json
  define: { __WEB_OCR__: !artifact, __APP_VERSION__: JSON.stringify(pkg.version) },
  base: artifact ? "./" : "/",
  plugins: [
    react(),
    !artifact && receiptAssets(),
    VitePWA({
      disable: artifact,
      registerType: "autoUpdate",
      includeAssets: ["icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "icons/mark.svg"],
      manifest: {
        name: "Ardessa — деньги и дела",
        short_name: "Ardessa",
        description: "Деньги и дела в одном приложении: кошельки, аналитика, цели, задачи, заметки",
        lang: "ru",
        theme_color: "#070708",
        background_color: "#070708",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        scope: "/",
        shortcuts: [
          { name: "Расход", url: "/?add=expense" },
          { name: "Доход", url: "/?add=income" },
          { name: "Перевод", url: "/?add=transfer" },
          { name: "Дело", url: "/?add=task" }
        ],
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ]
      },
      workbox: {
        globIgnores: ["**/ocr/**"],
        runtimeCaching: [{
          urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/ocr/v7/"),
          handler: "CacheFirst",
          options: { cacheName: "ardessa-ocr-v7", cacheableResponse: { statuses: [200] } }
        }],
        globPatterns: ["**/*.{js,css,html,png,webp,svg,ico,webmanifest,woff2}"]
      }
    })
  ],
  build: {
    target: "es2021",
    chunkSizeWarningLimit: 700,
    outDir: artifact ? "dist-artifact" : "dist",
    // The single-file page can't load anything beside it — inline the fonts too.
    assetsInlineLimit: artifact ? 1_000_000 : 4096,
    rollupOptions: {
      output: artifact
        ? { inlineDynamicImports: true }
        : {
            // Libraries change rarely — keep them in their own long-cached chunks.
            // Icons go in one chunk too, instead of dozens of tiny files.
            manualChunks(id) {
              // icon path data changes rarely too
              if (id.includes("/src/ui/glyphData")) return "icons";
              if (!id.includes("node_modules")) return;
              if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react";
              if (id.includes("node_modules/framer-motion") || id.includes("node_modules/motion-")) return "motion";
              if (id.includes("node_modules/zustand")) return "state";
              if (id.includes("node_modules/@phosphor-icons")) return "icons";
            }
          }
    }
  },
  server: { host: true, port: 5173 }
});
