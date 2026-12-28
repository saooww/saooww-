import { decodeBackup, remapBackupPhotos, validateBackupData, type BackupArchive } from "../../lib/backupArchive";
import { detectProtected, type ProtectedFile } from "../../lib/protectedBackup";
import { setWidgetMode, useWidgetSync } from "../../store/widgetSync";
import { tr } from "../../i18n/i18n";
import { importBackupPhotos } from "../../store/photos";
import { flushPersist, kvGet, storageHealthy } from "../../store/storage";
import { autoBackup, parseImport, pickData, STORAGE_KEY, useData } from "../../store/store";
import type { AppData, Settings } from "../../store/types";

/** Parsing never writes to the device. Both entry points show a preview
 * and require a separate confirmation before staging the import. */
export async function inspectBackup(file: File) {
  const text = await file.text();
  const parsed = JSON.parse(text);
  detectProtected(parsed);
  const archive = decodeBackup(parsed);
  return { data: archive?.data ?? parseImport(text), archive: archive ?? undefined };
}

export async function inspectProtectedBackup(file: ProtectedFile, password: string): Promise<BackupArchive> {
  const archive = decodeBackup(await file.open(password));
  if (!archive) throw new Error("Invalid backup");
  return archive;
}

export function prepareRestore(data: AppData, archive: BackupArchive | undefined, local: Settings) {
  const staged = archive ? remapBackupPhotos(archive) : {data, photos: new Map<string, Blob>()};
  const settings = {
    ...staged.data.settings,
    lockEnabled: local.lockEnabled,
    lockPinHash: local.lockPinHash,
    lockSalt: local.lockSalt,
    lockCredentialId: local.lockCredentialId,
    lockAfter: local.lockAfter,
    lastExternalBackup: local.lastExternalBackup,
    backupSnoozeUntil: local.backupSnoozeUntil
  };
  return {data:{...staged.data, settings}, photos: staged.photos};
}

export class BackupActionError extends Error {}

export async function saveLocalCopy() {
  try {
    await autoBackup(true, true);
  } catch {
    throw new BackupActionError(tr("Не удалось сохранить и проверить локальную копию. Данные не изменены."));
  }
}

/** A storage write can fall back to localStorage while the next launch still
 * reads an older IndexedDB value. Verify via the normal read path as well. */
export async function verifyPersisted(data: AppData) {
  await flushPersist();
  const raw = await kvGet(STORAGE_KEY);
  if (!storageHealthy() || !raw || JSON.stringify(JSON.parse(raw).state) !== JSON.stringify(pickData(data))) {
    throw new Error("Persisted state did not match");
  }
}

/** One guarded path for import, local restore, demo and reset. */
export async function replaceWithBackup(data: AppData, archive?: BackupArchive) {
  const before = useData.getState();
  const staged = prepareRestore(data, archive, before.settings);
  validateBackupData(staged.data);
  await saveLocalCopy();
  await importBackupPhotos(staged.photos);
  // A new ledger needs its own opt-in. Do not send staged data or failed restores.
  const widgets = useWidgetSync.getState();
  if (widgets.native) {
    await setWidgetMode("off");
    if (useWidgetSync.getState().error && widgets.mode !== "off")
      throw new BackupActionError(tr("Не удалось обновить виджеты. Проверьте доступ к группе приложений."));
  }
  if (useData.getState() !== before) {
    throw new BackupActionError(tr("Данные изменились во время подготовки. Откройте копию ещё раз."));
  }
  before.replaceAll(staged.data);
  const applied = useData.getState();
  try {
    await verifyPersisted(staged.data);
  } catch {
    if (useData.getState() === applied) {
      before.replaceAll(pickData(before));
      await flushPersist();
    }
    throw new BackupActionError(tr("Не удалось подтвердить запись данных. Предыдущее состояние есть в локальных копиях."));
  }
  return { previous: pickData(before), applied };
}
