import { showcase } from "../store/showcase";

type ExportChannel = {postMessage(body:object): Promise<string>};
type Host = Window & { webkit?: {messageHandlers?: {ardessaExport?: ExportChannel}} };

export function saveNativeFile(file: File, format: "json" | "ics" | "pdf" | "xlsx") {
  const host = !showcase && typeof window !== "undefined" && window.top === window.self
    ? (window as Host).webkit?.messageHandlers?.ardessaExport : undefined;
  if (!host) return undefined;
  const source = format === "pdf" || format === "xlsx" ? file.arrayBuffer().then(buffer=>{
    const bytes = new Uint8Array(buffer);
    let raw = "";
    for(let i=0;i<bytes.length;i+=16384) raw += String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(raw);
  }) : file.text();
  return source.then(text => host.postMessage({ op:"save", format, text, name:file.name }))
    .then(reply => reply === "saved" ? "shared" as const : reply === "cancelled" ? "cancelled" as const : "failed" as const)
    .catch(() => "failed" as const);
}
