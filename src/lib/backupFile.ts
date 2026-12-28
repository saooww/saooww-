import { saveNativeFile } from "./nativeExport";
import { nowISO } from "./dates";
import { pickData, useData } from "../store/store";
import { readBackupPhoto } from "../store/photos";
import { encodeBackup } from "./backupArchive";
import { protectBackup, withoutPhotos } from "./protectedBackup";
import { tr } from "../i18n/i18n";

/** Inside an embedding frame (e.g. a Claude artifact) file saving and sharing are blocked. */
export function isEmbedded(): boolean {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
}

export type SaveResult = "shared" | "downloaded" | "cancelled" | "failed";

/** Browser APIs confirm hand-off only. The destination can still cancel a save. */
export function exportNotice(result: "shared" | "downloaded"): string {
  return result === "shared"
    ? tr("Файл передан. Проверьте, где он сохранён.")
    : tr("Загрузка началась. Проверьте файл в загрузках.");
}

function backupFile(text: string, encrypted = false): File {
  return new File([text], `ardessa-${encrypted ? "protected-" : ""}${nowISO().slice(0, 10)}.json`, { type: "application/json" });
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Saves a copy of all data outside the app: on iPhone the share sheet offers
 * «Save to Files» (iCloud Drive), AirDrop, Mail; elsewhere the file downloads.
 * `raw` lets the crash screen save what is in storage without the store.
 */
export async function saveBackupFile(raw?: string, options: {
  includePhotos: boolean;
  protection?: { password: string };
} = {includePhotos:true}): Promise<SaveResult> {
  let file: File;
  try {
    if (raw !== undefined) {
      if (options.protection || !options.includePhotos) return "failed";
      file = backupFile(raw);
    } else {
      const current = pickData(useData.getState());
      const text = await encodeBackup(options.includePhotos ? current : withoutPhotos(current), nowISO(),
        options.includePhotos ? readBackupPhoto : async () => undefined);
      file = options.protection ? backupFile(await protectBackup(text, options.protection.password), true) : backupFile(text);
    }
  } catch {
    return "failed";
  }
  const native = saveNativeFile(file, "json");
  if (native) {
    const result = await native;
    if (result === "shared" && !raw) useData.getState().updateSettings({ lastExternalBackup:nowISO() });
    return result;
  }
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: tr("Ardessa — резервная копия") });
      if (!raw) useData.getState().updateSettings({ lastExternalBackup: nowISO() });
      return "shared";
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
    // Sharing refused (e.g. no user gesture) — fall back to a download.
  }
  try {
    download(file);
    if (!raw) useData.getState().updateSettings({ lastExternalBackup: nowISO() });
    return "downloaded";
  } catch {
    return "failed";
  }
}
