import { TEXT_LIMIT } from "./receipt";

type ReceiptWindow = Window & {
  webkit?: { messageHandlers?: { ardessaReceipt?: {
    postMessage: (body: { op: "read"; base64: string }) => Promise<string>;
  } } };
  TextDetector?: new () => {
    detect: (image: HTMLCanvasElement) => Promise<{ rawValue: string }[]>;
  };
};

export function browserOCR() {
  return __WEB_OCR__ && /^https?:$/.test(location.protocol) && typeof Worker !== "undefined" &&
    typeof WebAssembly !== "undefined" && !(window as ReceiptWindow).webkit?.messageHandlers?.ardessaReceipt;
}

export function scanSupported() {
  const local = window as ReceiptWindow;
  return !!(local.webkit?.messageHandlers?.ardessaReceipt || local.TextDetector || browserOCR());
}

// Re-encode upright pixels. Neither EXIF nor the source file reaches the bridge.
export async function scanReceipt(file: File, current: () => boolean, preview: (jpeg: string) => void) {
  if (!/^image\/(?:jpeg|png|heic|heif|webp|avif)$/i.test(file.type) || file.size > 24 * 1024 * 1024) throw Error();
  const url = URL.createObjectURL(file);
  const canvas = document.createElement("canvas");
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!current()) return "";
    const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw Error();
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const jpeg = canvas.toDataURL("image/jpeg", .88);
    if (!jpeg.startsWith("data:image/jpeg;base64,") || jpeg.length > 5_592_431) throw Error();
    preview(jpeg);
    const local = window as ReceiptWindow;
    const native = local.webkit?.messageHandlers?.ardessaReceipt;
    if (native) {
      const result = await native.postMessage({ op: "read", base64: jpeg.slice(jpeg.indexOf(",") + 1) });
      return result.trim().slice(0, TEXT_LIMIT);
    }
    if (local.TextDetector) {
      try {
        const lines = await new local.TextDetector().detect(canvas);
        const text = lines.map(line => line.rawValue).join("\n").trim();
        if (text) return text.slice(0, TEXT_LIMIT);
      } catch { /* Continue with the local models where available. */ }
    }
    if (!__WEB_OCR__ || !browserOCR() || !current()) return "";
    const { readLocally } = await import("./browserScan");
    if (!current()) return "";
    return (await readLocally(canvas, current)).trim().slice(0, TEXT_LIMIT);
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}
