import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

// Ship the compact integer models on our own origin, outside the app precache.
// Version this directory when updating the worker, core or language data.
const base = "ocr/v7/";
const files = new Map([
  ["worker.min.js", "tesseract.js/dist/worker.min.js"],
  ["core.js", "tesseract.js-core/tesseract-core-lstm.wasm.js"],
  ...["rus", "eng"].map(lang => [lang + ".traineddata.gz",
    `@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`] as const)
]);

export function receiptAssets(): Plugin {
  return {
    name: "local-receipt-assets",
    configureServer(server) {
      server.middlewares.use("/" + base, (req, res, next) => {
        const path = files.get((req.url || "").slice(1));
        if (!path) return next();
        res.setHeader("Content-Type", path.endsWith(".js") ? "application/javascript" : "application/gzip");
        res.end(readFileSync("node_modules/" + path));
      });
    },
    generateBundle() {
      for (const [file, path] of files) {
        this.emitFile({ type: "asset", fileName: base + file, source: readFileSync("node_modules/" + path) });
      }
    }
  };
}
