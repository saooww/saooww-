import { tr } from "../i18n/i18n";
import { uid } from "./id";
import { DATA_KEYS, type AppData, type Settings } from "../store/types";
import { photoIdsOf } from "./richText";

interface EncodedPhoto {
  id: string;
  type: string;
  base64: string;
}

export interface BackupArchive {
  data: AppData;
  exportedAt: string;
  photos: Map<string, Blob>;
  missingPhotos: number;
}

export function backupPhotoIds(data: AppData): Set<string> {
  return new Set([
    ...data.wallets.flatMap(w => w.design?.photo ? [w.design.photo] : []),
    ...data.transactions.flatMap((tx) => tx.photos ?? []),
    ...data.tasks.flatMap((task) => task.photos ?? []),
    ...data.notes.flatMap((note) => photoIdsOf(note.html))
  ]);
}

/** Device credentials must never leave the device, including in emergency exports. */
export function portableSettings(source: Settings): Settings {
  const settings = { ...source, lockEnabled: false };
  delete settings.lockPinHash;
  delete settings.lockSalt;
  delete settings.lockCredentialId;
  return settings;
}

export async function encodeBackup(data: AppData, exportedAt: string, readPhoto: (id: string) => Promise<Blob | undefined>): Promise<string> {
  const photos: EncodedPhoto[] = [];
  const missing: string[] = [];
  for (const id of backupPhotoIds(data)) {
    const blob = await readPhoto(id);
    if (!blob) {
      missing.push(id);
      continue;
    }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 8192) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
    }
    photos.push({ id, type: blob.type, base64: btoa(binary) });
  }
  const settings = portableSettings(data.settings);
  return JSON.stringify({ app: "kapital", version: 3, exportedAt, data: { ...data, settings }, photos, missing });
}

type RecordValue = Record<string, unknown>;
const isObject = (value: unknown): value is RecordValue => !!value && typeof value === "object" && !Array.isArray(value);
const isId = (value: unknown): value is string => typeof value === "string" && !!value.trim();
const isPhotoId = (value: unknown): value is string => typeof value === "string" && /^p-[\w-]+$/.test(value);
const isDate = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value) && Number.isFinite(Date.parse(value)) &&
  new Date(value.slice(0, 10)).toISOString().slice(0, 10) === value.slice(0, 10);
const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");
const isPositive = (value: unknown): boolean => typeof value === "number" && Number.isSafeInteger(value) && value > 0;

function invalid(): never {
  throw new Error(tr("Резервная копия повреждена или имеет неподдерживаемый формат"));
}

/** v1 stored roubles, not minor units. Validate before the historical migrator
 * can silently skip a row or substitute zero for a missing balance. */
export function validateV1(value: RecordValue): void {
  const rows = (items: unknown): RecordValue[] => {
    if (items === undefined) return [];
    if (!Array.isArray(items) || !items.every(isObject)) invalid();
    return items;
  };
  const amount = (v: unknown) => typeof v === "number" && Number.isSafeInteger(Math.round(v * 100)) &&
    Math.abs(v * 100 - Math.round(v * 100)) < 0.000001;
  const positive = (v: unknown) => typeof v === "number" && v > 0 && amount(v);
  const optional = (v: unknown) => v === undefined || v === 0 || positive(v);
  const wallets = rows(value.wallets);
  if (!wallets.length) invalid();
  const ids = new Set<string>();
  for (const wallet of wallets) {
    if ((!isId(wallet.id) && !Number.isSafeInteger(wallet.id)) || !isId(wallet.name) ||
        !amount(wallet.balance) || "opening" in wallet || "openingBalance" in wallet ||
        (wallet.currency !== undefined && wallet.currency !== "RUB")) invalid();
    ids.add(String(wallet.id));
  }
  for (const tx of rows(value.transactions)) {
    if ((tx.type !== "income" && tx.type !== "expense") || !positive(tx.amount) || !ids.has(String(tx.walletId)) || !isDate(tx.date)) invalid();
  }
  for (const debt of rows(value.debts)) {
    if ((debt.direction !== "i_owe" && debt.direction !== "owed_to_me") || !positive(debt.amount) || !optional(debt.paidAmount)) invalid();
    for (const payment of rows(debt.history)) if (!positive(payment.amount) || !isDate(payment.date)) invalid();
  }
  for (const goal of rows(value.goals)) if (!positive(goal.targetAmount) || !optional(goal.savedAmount)) invalid();
}

/** Shared by file, text and local restore after any legacy defaults are filled. */
export function validateBackupData(value: unknown): AppData {
  if (!isObject(value) || !isObject(value.settings) || !isObject(value.meta)) invalid();
  for (const key of DATA_KEYS) {
    if (key === "settings" || key === "meta") continue;
    const rows = value[key];
    if (!Array.isArray(rows)) invalid();
    const ids = new Set<string>();
    for (const row of rows) {
      if (!isObject(row) || !isId(row.id) || ids.has(row.id)) invalid();
      ids.add(row.id);
    }
  }
  const data = value as unknown as AppData;
  if (!isId(data.settings.baseCurrency) || typeof data.settings.name !== "string" || !isObject(data.settings.rates) ||
      Object.values(data.settings.rates).some((rate) => !Number.isFinite(rate) || rate <= 0) ||
      (data.settings.homeHidden !== undefined && !isStrings(data.settings.homeHidden)) ||
      (data.settings.dismissedHints !== undefined && !isStrings(data.settings.dismissedHints))) invalid();
  const walletIds = new Map(data.wallets.map((wallet) => [wallet.id, wallet.currency]));
  const goalIds = new Set(data.goals.map((goal) => goal.id));
  const debtIds = new Set(data.debts.map((debt) => debt.id));
  for (const wallet of data.wallets) {
    if (wallet.design !== undefined && (!isObject(wallet.design) || (wallet.design.photo !== undefined && !isPhotoId(wallet.design.photo)))) invalid();
    if ("opening" in wallet || typeof wallet.name !== "string" || !isId(wallet.currency) || !Number.isSafeInteger(wallet.openingBalance) || !isDate(wallet.createdAt)) invalid();
  }
  for (const tx of data.transactions) {
    if (!["income", "expense", "transfer", "adjustment", "debt", "goal"].includes(tx.kind) ||
        !isPositive(tx.amount) || !isDate(tx.date) || !isDate(tx.createdAt) || !isStrings(tx.tags) ||
        (!tx.walletId && tx.kind !== "goal" && tx.kind !== "debt") ||
        (tx.walletId !== undefined && !walletIds.has(tx.walletId)) ||
        (tx.toWalletId !== undefined && !walletIds.has(tx.toWalletId)) ||
        (tx.toAmount !== undefined && !isPositive(tx.toAmount)) ||
        (tx.kind === "transfer" && (!tx.walletId || !tx.toWalletId || tx.walletId === tx.toWalletId ||
          (walletIds.get(tx.walletId) !== walletIds.get(tx.toWalletId) && tx.toAmount === undefined))) ||
        (["adjustment", "debt", "goal"].includes(tx.kind) && tx.flow !== "in" && tx.flow !== "out") ||
        (tx.kind === "goal" && (!tx.goalId || !goalIds.has(tx.goalId))) ||
        (tx.kind === "debt" && (!tx.debtId || !debtIds.has(tx.debtId) || !["open", "payment"].includes(tx.debtRole ?? "")))) invalid();
  }
  for (const budget of data.budgets) if (!isPositive(budget.limit)) invalid();
  for (const goal of data.goals) {
    if ((goal.cover !== undefined && !["trip", "goal", "home", "car", "none"].includes(goal.cover)) ||
        !isPositive(goal.target) || !isId(goal.currency) || typeof goal.name !== "string" ||
        (goal.walletId !== undefined && !walletIds.has(goal.walletId))) invalid();
  }
  for (const debt of data.debts) {
    if ((debt.loanType !== undefined && !["personal", "credit", "installments", "other"].includes(debt.loanType)) ||
        !isPositive(debt.amount) || !isId(debt.currency) || !isDate(debt.date) || !["i_owe", "owed_to_me"].includes(debt.direction)) invalid();
  }
  for (const r of data.recurring) {
    if (!isPositive(r.amount) || !isPositive(r.interval) || !isDate(r.nextDate) || !walletIds.has(r.walletId) ||
        !["income", "expense", "transfer"].includes(r.kind) || !["day", "week", "month", "year"].includes(r.freq) ||
        (r.kind === "transfer" && (!r.toWalletId || !walletIds.has(r.toWalletId) || r.walletId === r.toWalletId))) invalid();
  }
  for (const plan of data.plans) {
    if (!isPositive(plan.amount) || !isDate(plan.date) || !["income", "expense"].includes(plan.kind) ||
        (plan.walletId !== undefined && !walletIds.has(plan.walletId))) invalid();
    if (plan.parts !== undefined) {
      if (!Array.isArray(plan.parts) || plan.parts.some((part) => !part || !isId(part.id) || !isDate(part.date) || !isPositive(part.amount)) ||
          new Set(plan.parts.map((part) => part.id)).size !== plan.parts.length ||
          (plan.parts.length && plan.parts.reduce((sum, part) => sum + part.amount, 0) !== plan.amount)) invalid();
    }
  }
  for (const favorite of data.favorites) {
    if (favorite.amount !== undefined && !isPositive(favorite.amount)) invalid();
  }
  for (const task of data.tasks) {
    if (typeof task.title !== "string" || (task.subtasks !== undefined && !Array.isArray(task.subtasks))) invalid();
  }
  for (const row of [...data.transactions, ...data.tasks]) {
    if (row.photos !== undefined && (!Array.isArray(row.photos) || !row.photos.every(isPhotoId))) invalid();
  }
  for (const note of data.notes) {
    if (typeof note.title !== "string" || typeof note.body !== "string" || !isStrings(note.tags) ||
        !Array.isArray(note.links) || (note.html !== undefined && typeof note.html !== "string")) invalid();
  }
  return data;
}

/** Read version 3. Older files continue through the existing JSON importer. */
export function decodeBackup(value: unknown): BackupArchive | null {
  if (!isObject(value) || value.app !== "kapital" || value.version === undefined || value.version === 1 || value.version === 2) return null;
  if (value.version !== 3 || !isDate(value.exportedAt) || !Array.isArray(value.photos) || !Array.isArray(value.missing)) invalid();
  const data = validateBackupData(value.data);
  const references = backupPhotoIds(data);
  const photos = new Map<string, Blob>();
  for (const photo of value.photos) {
    if (!isObject(photo) || !isPhotoId(photo.id) || !references.delete(photo.id) ||
        typeof photo.type !== "string" || (photo.type !== "" && !/^image\/[\w.+-]+$/i.test(photo.type)) ||
        typeof photo.base64 !== "string" || !photo.base64 || photo.base64.length % 4) invalid();
    try {
      const bytes = Uint8Array.from(atob(photo.base64), (char) => char.charCodeAt(0));
      photos.set(photo.id, new Blob([bytes], { type: photo.type }));
    } catch {
      invalid();
    }
  }
  for (const id of value.missing) if (!isPhotoId(id) || !references.delete(id)) invalid();
  if (references.size) invalid();
  return { data, exportedAt: value.exportedAt, photos, missingPhotos: value.missing.length };
}

/** Isolate imported photos from those in the current data and local backups. */
export function remapBackupPhotos(archive: BackupArchive): { data: AppData; photos: Map<string, Blob> } {
  const ids = new Map([...backupPhotoIds(archive.data)].map((id) => [id, uid("p-")]));
  const photos = new Map([...archive.photos].map(([id, blob]) => [ids.get(id)!, blob]));
  const remap = (list?: string[]) => list?.map((id) => ids.get(id) ?? id);
  const data = {
    ...archive.data,
    wallets: archive.data.wallets.map(w => w.design?.photo ? { ...w, design: { ...w.design, photo:ids.get(w.design.photo) } } : w),
    transactions: archive.data.transactions.map((tx) => ({ ...tx, photos: remap(tx.photos) })),
    tasks: archive.data.tasks.map((task) => ({ ...task, photos: remap(task.photos) })),
    notes: archive.data.notes.map((note) => ({
      ...note,
      html: note.html?.replace(/data-photo="(p-[\w-]+)"/g, (match, id: string) => ids.has(id) ? `data-photo="${ids.get(id)}"` : match)
    }))
  };
  return { data, photos };
}
