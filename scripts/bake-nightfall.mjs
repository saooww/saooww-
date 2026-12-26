// From the repo root, after npm ci and npx playwright install chromium:
//   node scripts/bake-nightfall.mjs --out src/assets/nightfall
//   node scripts/bake-nightfall.mjs --out /tmp/looks --angles 0,.35,.7,1.05
// PW_CHROMIUM may point to a local Chromium executable. Add --gpu to use
// hardware acceleration for quick previews instead of fixed SwiftShader.
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: {
  out: { type: "string" },
  angles: { type: "string" },
  size: { type: "string", default: "1100" },
  quality: { type: "string", default: "0.86" },
  gpu: { type: "boolean" },
} });
if (!values.out) throw Error("Specify --out <directory> for the poster and frames or PNG views.");
const angles = values.angles?.split(",").map(x => x.trim() ? Number(x) : NaN);
const size = Number(values.size), quality = Number(values.quality);
if (angles?.some(x => !Number.isFinite(x))) throw Error("Invalid --angles list");
if (!Number.isInteger(size) || size < 1 || size > 4096) throw Error("Invalid --size");
if (!(quality > 0 && quality <= 1)) throw Error("Expected --quality in (0,1]");

// Chromium may append a redundant sRGB profile and wrap an opaque canvas
// in VP8X. Keep the original VP8 stream without recompression so the cached
// sheet headers match the app's dimension checks in nightfall.test.mjs.
function opaqueWebP(data, width, height) {
  for (let offset = 12; offset + 8 <= data.length;) {
    const length = data.readUInt32LE(offset + 4);
    const end = offset + 8 + length + (length & 1);
    if (end > data.length) break;
    if (data.toString("ascii", offset, offset + 4) === "VP8 ") {
      const output = Buffer.concat([data.subarray(0, 12), data.subarray(offset, end)]);
      output.writeUInt32LE(output.length - 8, 4);
      if ((output.readUInt16LE(26) & 16383) !== width ||
          (output.readUInt16LE(28) & 16383) !== height) throw Error("WebP size mismatch");
      return output;
    }
    offset = end;
  }
  throw Error("Expected an opaque VP8 WebP image");
}

// Bundle the same GL setup, shaders, pose, and inline texture bytes used by
// the app. No app boot, local server, network, or existing baked sheets needed.
const bundle = await build({
  absWorkingDir: fileURLToPath(new URL("../", import.meta.url)),
  entryPoints: ["src/features/home/nightfall/render.ts"],
  bundle: true, write: false, format: "iife", globalName: "renderer",
  loader: { ".webp": "dataurl" },
  define: { "import.meta.glob": "noCachedSheets" },
  banner: { js: "const noCachedSheets = () => ({});" },
});
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM,
  args: values.gpu
    ? process.platform === "darwin" ? ["--enable-gpu", "--use-angle=metal"] : ["--enable-gpu"]
    : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.evaluate(async () => {
    // Software WebGL2 is intentional here. Never let a cached fallback frame
    // become the source for the next bake.
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, opts) {
      return get.call(this, type, type === "webgl2" ? { ...opts, failIfMajorPerformanceCaveat: false } : opts);
    };
    const host = document.createElement("div");
    document.body.appendChild(host);
    const draw = await new Promise((ok, fail) => {
      renderer.mountRenderer(host, true, (fn, live) => {
        if (live) ok(fn);
        else fail(Error("WebGL2 initialization failed. Check shaders and textures."));
      }, () => {});
    });
    const scene = host.querySelector("canvas");
    const gl = scene.getContext("webgl2");
    window.render = ({ views, px, columns, format, quality }) => {
      if (scene.width !== px) scene.width = scene.height = px;
      const sheet = document.createElement("canvas");
      sheet.width = px * columns;
      sheet.height = px * Math.ceil(views.length / columns);
      const ctx = sheet.getContext("2d", { alpha: false, colorSpace: "srgb" });
      for (const [i, angle] of views.entries()) {
        // Fixed time keeps the beacon, rain and camera sway continuous when
        // crossing the loop seam or dragging the accounts in reverse.
        draw(angle, 0, 0);
        if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error("GL error at " + angle);
        ctx.drawImage(scene, (i % columns) * px, Math.floor(i / columns) * px);
      }
      const url = sheet.toDataURL("image/" + format, quality);
      if (!url.startsWith("data:image/" + format + ";base64,")) throw Error("Unsupported encoding: " + format);
      return url.split(",")[1];
    };
  });
  await mkdir(resolve(values.out, angles ? "." : "frames"), { recursive: true });
  let total = 0;
  async function save(name, views, px, columns, quality) {
    const format = name.endsWith(".png") ? "png" : "webp";
    const encoded = await page.evaluate(args => window.render(args), { views, px, columns, format, quality });
    const bytes = Buffer.from(encoded, "base64");
    const data = format === "png" ? bytes : opaqueWebP(bytes, px * columns, px * Math.ceil(views.length / columns));
    const file = resolve(values.out, name);
    await writeFile(file, data);
    total += data.length;
    console.log(file, Math.round(data.length / 1024), "KiB");
  }
  if (angles) {
    for (const angle of angles) await save(`view-${angle}.png`, [angle], size, 1);
  } else {
    await save("poster.webp", [0], 1080, 1, .94);
    // render.ts samples four rail units at 48 views per unit, row-major.
    for (let k = 0; k < 16; k++) {
      const views = Array.from({ length: 12 }, (_, i) => (12 * k + i) / 48);
      await save(`frames/${k}.webp`, views, 512, 4, quality);
    }
  }
  console.log("Total", (total / 1048576).toFixed(2), "MiB");
} finally {
  await browser.close();
}
