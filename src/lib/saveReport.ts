import type { SaveResult } from "./backupFile";
import { saveNativeFile } from "./nativeExport";
import { useData } from "../store/store";
import { useUI } from "../store/ui";

export async function saveReport(blob:Blob, name:string):Promise<SaveResult> {
  if (!blob.size || useUI.getState().locked || useData.getState().settings.hideAmounts) return "failed";
  const file = new File([blob], name, {type:blob.type});
  const native = saveNativeFile(file, name.endsWith(".xlsx") ? "xlsx" : "pdf");
  if(native) return native;
  if (navigator.canShare?.({files:[file]})) {
    try {
      await navigator.share({files:[file]});
      return "shared";
    } catch (error) {
      if ((error as Error).name === "AbortError") return "cancelled";
    }
  }
  if(useUI.getState().locked || useData.getState().settings.hideAmounts) return "failed";
  const a=document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.appendChild(a);
  try { a.click(); return "downloaded"; }
  finally { a.remove(); window.setTimeout(()=>URL.revokeObjectURL(a.href),30000); }
}
