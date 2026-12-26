import { useRef, useState } from "react";
import { tr } from "../../i18n/i18n";
import { formatDateTime, pluralN } from "../../lib/dates";
import { completeOnboarding } from "../../store/boot";
import { importBackupPhotos } from "../../store/photos";
import { hadStoredData } from "../../store/storage";
import { useData } from "../../store/store";
import { useUI } from "../../store/ui";
import { Button } from "../../ui/primitives";
import { inspectBackup, prepareRestore } from "../settings/restore";

/** First launch only. A preview or a cancelled picker must leave the app
 * uninitialised so refreshing still offers all three welcome actions. */
export function WelcomeRestore({onBack}: {onBack:()=>void}) {
  const file = useRef<HTMLInputElement>(null);
  const [backup,setBackup] = useState<Awaited<ReturnType<typeof inspectBackup>>>();
  const [filename,setFilename] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const read = async (value?:File) => {
    if (!value || busy) return;
    setBusy(true);
    setError("");
    setBackup(undefined);
    try {
      setBackup(await inspectBackup(value));
      setFilename(value.name);
    } catch {
      setError(tr("Резервная копия повреждена или имеет неподдерживаемый формат"));
    } finally {
      if (file.current) file.current.value = "";
      setBusy(false);
    }
  };
  const apply = async () => {
    if (!backup || busy || hadStoredData() || !useUI.getState().onboarding) return;
    setBusy(true);
    const before = useData.getState();
    try {
      const prepared = prepareRestore(backup.data,backup.archive,before.settings);
      await importBackupPhotos(prepared.photos);
      if (before !== useData.getState() || !useUI.getState().onboarding) {
        setError(tr("Данные изменились во время подготовки. Откройте копию ещё раз."));
        return;
      }
      completeOnboarding(prepared.data);
    } catch {
      setError(tr("Не удалось завершить работу с резервной копией"));
    } finally {
      setBusy(false);
    }
  };
  return <section className="aux-onboard-col scroll-y flex min-h-0 flex-1 flex-col gap-5 px-5 pt-4">
    <h1 className="text-title-1 font-semibold">{tr("Восстановление")}</h1>
    <p className="text-callout text-ink-2">{tr("Из резервной копии Ardessa или Капитала")}</p>
    <input ref={file} type="file" className="hidden" accept="application/json,.json" onChange={e=>void read(e.target.files?.[0])} />
    <Button block variant="secondary" disabled={busy} onClick={()=>file.current?.click()}>{tr("Импорт из файла")}</Button>
    {backup && <div className="rounded-[20px] border border-line p-4">
      <h2 className="text-headline font-semibold [overflow-wrap:anywhere]">{filename}</h2>
      <p className="mt-4 text-callout">{pluralN(backup.data.wallets.length,["кошелёк","кошелька","кошельков"])} · {pluralN(backup.data.transactions.length,["операция","операции","операций"])}</p>
      <p className="mt-2 text-subhead text-ink-2">{backup.archive ? tr("Дата копии: {0}. Фото в файле: {1}.",formatDateTime(backup.archive.exportedAt),backup.archive.photos.size) : tr("Текстовые копии и старые файлы содержат записи без вложений.")}</p>
      {!!backup.archive?.missingPhotos && <p className="mt-2 text-warning">{tr(" Фото, которых уже не было на устройстве: {0}.",backup.archive.missingPhotos)}</p>}
    </div>}
    {error && <p role="alert" className="text-warning">{error}</p>}
    <div className="mt-auto flex flex-col gap-2">
      {backup && <Button block disabled={busy} onClick={()=>void apply()}>{tr("Восстановить из копии")}</Button>}
      <Button block variant="ghost" disabled={busy} onClick={onBack}>{tr("Назад")}</Button>
    </div>
  </section>;
}
