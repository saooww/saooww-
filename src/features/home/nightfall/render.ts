import { fragment, geometry, pose, vertex } from "./scene.mjs";
import storm from "../../../assets/nightfall/storm.webp";
import insignia from "../../../assets/nightfall/insignia.webp";
import atrium from "../../../assets/nightfall/atrium.webp";
import offices from "../../../assets/nightfall/offices.webp";

const strips = import.meta.glob<string>("../../../assets/nightfall/frames/*.webp", {
  eager: true, query: "?url", import: "default"
});

export type Draw = (angle: number, time: number, speed: number) => void;

function world(gl: WebGL2RenderingContext, images: HTMLImageElement[], palette?: string): Draw {
  const program = gl.createProgram();
  if (!program) throw Error("program");
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw Error("shader");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) || "link");
  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program, "lighting"), palette === "aurora" ? 1 : palette === "eclipse" ? 2 : palette === "pearl" ? 3 : 0);
  const mesh = geometry();
  const total = mesh.length / 8;
  let solid = total;
  while (solid && mesh[(solid - 1) * 8 + 5] === 6) solid--;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
  [0, 12, 20].forEach((offset, j) => {
    gl.enableVertexAttribArray(j);
    gl.vertexAttribPointer(j, j === 1 ? 2 : 3, gl.FLOAT, false, 32, offset);
  });
  images.forEach((img, j) => {
    gl.activeTexture(gl.TEXTURE0 + j);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.uniform1i(gl.getUniformLocation(program, ["sky", "front", "side", "office"][j]), j);
  });
  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.ONE, gl.ONE);
  const uniform = gl.getUniformLocation(program, "u[0]");
  if (gl.getError() !== gl.NO_ERROR) throw Error("textures");
  return (angle, clock) => {
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform4fv(uniform, pose(angle, clock));
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, solid);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, solid, total - solid);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  };
}

// A software-only browser can follow the same path in either direction.
// Keep a small window of decoded sheets. Never clear a good frame while waiting.
function cached(canvas: HTMLCanvasElement, repaint: () => void): Draw {
  const ctx = canvas.getContext("2d");
  const tiles = new Map<number, HTMLImageElement>();
  let requested = -1, adjacent = -1;
  canvas.width = canvas.height = 1;
  function strip(index: number) {
    const k = (index + 16) % 16;
    const known = tiles.get(k);
    if (known) return known;
    const img = new Image();
    tiles.set(k, img);
    img.onload = () => { if (requested === k || adjacent === k) repaint(); };
    img.onerror = () => tiles.delete(k);
    img.src = strips[`../../../assets/nightfall/frames/${k}.webp`];
    return img;
  }
  return (angle, _, speed) => {
    const pos = ((angle * 48 % 192) + 192) % 192;
    const i = speed ? Math.floor(pos) : Math.round(pos) % 192;
    const j = (i + 1) % 192;
    const weight = pos - i;
    adjacent = weight > .001 ? Math.floor(j / 12) : -1;
    const k = Math.floor(i / 12);
    requested = k;
    const img = strip(k);
    for (const j of tiles.keys()) {
      if (Math.min(Math.abs(j - k), 16 - Math.abs(j - k)) > 1) tiles.delete(j);
    }
    if (speed) strip(k + Math.sign(speed));
    if (!ctx || !img.complete || !img.naturalWidth) return;
    const show = (frame: HTMLImageElement, index: number) => {
      const size = frame.naturalWidth / 4;
      if (canvas.width !== size) canvas.width = canvas.height = size;
      ctx.drawImage(frame, (index % 4) * size, Math.floor((index % 12) / 4) * size, size, size, 0, 0, size, size);
    };
    show(img, i);
    // Blend adjacent frames only while the camera is moving. No ghosted
    // lettering at rest, and no discontinuity between sheets 15 and 0.
    if (speed && adjacent !== -1) {
      const next = strip(adjacent);
      if (next.complete && next.naturalWidth) {
        ctx.globalAlpha = weight;
        show(next, j);
        ctx.globalAlpha = 1;
      }
    }
    canvas.style.opacity = "1";
  };
}

// Some browsers offer a CPU rasterizer even when failIfMajorPerformanceCaveat
// is set. Use the same camera and baked views there, before compiling shaders.
function softwareOnly(gl: WebGL2RenderingContext) {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  return /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render driver/i
    .test(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
}

export function mountRenderer(host: HTMLElement, motion: boolean, start: (draw: Draw, live: boolean) => void,
  repaint: () => void, { bake = false, palette }: { bake?: boolean; palette?: string } = {}) {
  const canvas = document.createElement("canvas");
  let disposed = false;
  let alternate = false;
  const gl = motion ? canvas.getContext("webgl2", { alpha: false, antialias: true, failIfMajorPerformanceCaveat: !bake, powerPreference: "low-power" }) : null;
  function fallback() {
    if (disposed || alternate) return;
    alternate = true;
    const flat = document.createElement("canvas");
    flat.style.opacity = "0";
    host.replaceChildren(flat);
    host.dataset.mode = "frames";
    start(cached(flat, repaint), false);
  }
  if (gl && (bake || !softwareOnly(gl))) {
    canvas.addEventListener("webglcontextlost", fallback);
    Promise.all([storm, insignia, atrium, offices].map(async (url) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    })).then((images) => {
      if (disposed || alternate || gl.isContextLost()) return;
      // The film expands beyond the card in the fullscreen shot. Keep enough
      // detail for the wider projection without resizing the GL buffer mid-take.
      canvas.width = canvas.height = Math.min(1080, Math.max(720, Math.round(host.clientWidth * devicePixelRatio)));
      const draw = world(gl, images, palette);
      host.replaceChildren(canvas);
      host.dataset.mode = "webgl";
      start(draw, true);
    }).catch(fallback);
  } else {
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    fallback();
  }
  return () => {
    disposed = true;
    canvas.removeEventListener("webglcontextlost", fallback);
    if (gl && !gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
    host.replaceChildren();
  };
}
