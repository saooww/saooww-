import { createWorker, OEM, PSM, type Worker } from "tesseract.js";

// No file bytes in URLs, requests, caches or log messages. Only the language
// models and code are cached by the PWA. Terminate after every photo.
export async function readLocally(canvas: HTMLCanvasElement, current: () => boolean) {
  const base = location.origin + "/ocr/v7";
  let worker: Worker | undefined;
  let stop = false;
  let cancel: () => void;
  const cancelled = new Promise<never>((_, reject) => {
    cancel = () => { stop = true; reject(Error("OCR unavailable")); };
  });
  const check = window.setInterval(() => { if (!current()) cancel(); }, 180);
  const timeout = window.setTimeout(() => cancel(), 60000);
  const scan = async () => {
    worker = await createWorker(["rus", "eng"], OEM.LSTM_ONLY, {
      workerPath: base + "/worker.min.js", corePath: base + "/core.js", langPath: base,
      workerBlobURL: false, cacheMethod: "none", errorHandler: () => cancel()
    });
    if (stop || !current()) { await worker.terminate(); return ""; }
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    if (stop || !current()) return "";
    const { data } = await worker.recognize(canvas);
    return data.text;
  };
  try {
    return await Promise.race([scan(), cancelled]);
  } finally {
    clearTimeout(timeout);
    clearInterval(check);
    await worker?.terminate();
  }
}
