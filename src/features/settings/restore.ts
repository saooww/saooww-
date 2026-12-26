import { decodeBackup, remapBackupPhotos, type BackupArchive } from "../../lib/backupArchive";
import { parseImport } from "../../store/store";
import type { AppData, Settings } from "../../store/types";

/** Parsing never writes to the device. Both entry points show a preview
 * and require a separate confirmation before staging the import. */
export async function inspectBackup(file: File) {
  const text = await file.text();
  const archive = decodeBackup(JSON.parse(text));
  return { data: archive?.data ?? parseImport(text), archive: archive ?? undefined };
}

export function prepareRestore(data: AppData, archive: BackupArchive | undefined, local: Settings) {
  const staged = archive ? remapBackupPhotos(archive) : {data, photos: new Map<string, Blob>()};
  const settings = {
    ...staged.data.settings,
    lockEnabled: local.lockEnabled,
    lockPinHash: local.lockPinHash,
    lockSalt: local.lockSalt,
    lockCredentialId: local.lockCredentialId,
    lockAfter: local.lockAfter
  };
  return {data:{...staged.data, settings}, photos: staged.photos};
}
