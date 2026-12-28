import { useRef, useState } from "react";
import { tr } from "../../i18n/i18n";
import { formatDateTime, pluralN } from "../../lib/dates";
import { completeOnboarding } from "../../store/boot";
import { importBackupPhotos } from "../../store/photos";
import { hadStoredData } from "../../store/storage";
import { useData } from "../../store/store";
import { useUI } from "../../store/ui";
import { Button } from "../../ui/primitives";
import { canProtect, ProtectedFile } from "../../lib/protectedBackup";
import { BackupPassword } from "../settings/BackupPassword";
import { inspectBackup, inspectProtectedBackup, prepareRestore } from "../settings/restore";

/** First launch only. A preview or a cancelled picker must leave the app
 * uninitialised so refreshing still offers all three welcome actions. */
export function WelcomeRestore({onBack}: {onBack:()=>void}) {
  const file = useRef<HTMLInputElement>(null);
  const initial = useRef(useData.getState());
  const pending = useRef(false);
  const [protectedFile,setProtectedFile] = useState<ProtectedFile>();
  const [backup,setBackup] = useState<Awaited<ReturnType<typeof inspectBackup>>>();
  const [filename,setFilename] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const eligible = () => file.current !== null && !hadStoredData() && useUI.getState().onboarding
    && !useUI.getState().locked && initial.current === useData.getState();
  const changed = () => {
    setBackup(undefined);
    setProtectedFile(undefined);
    setError(tr("Данные изменились во время подготовки. Откройте копию ещё раз."));
  };
  // Guard synchronously, including a second submit in the same render.
  const run = async (action:()=>Promise<void>) => {
    if (pending.current) return;
    if (!eligible()) return changed();
    pending.current = true;
    setBusy(true);
    setError("");
    try { await action(); }
    finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const read = (value?:File) => {
    if (!value) return;
    void run(async ()=>{
      setBackup(undefined);
      setProtectedFile(undefined);
      setFilename(value.name);
      try {
        const preview = await inspectBackup(value);
        if (!eligible()) return changed();
        setBackup(preview);
      } catch (reason) {
        if (!eligible()) return changed();
        if (reason instanceof ProtectedFile) {
          if (canProtect()) setProtectedFile(reason);
          else setError(tr("Шифрование недоступно в этом браузере"));
        } else setError(tr("Резервная копия повреждена или имеет неподдерживаемый формат"));
      } finally {
        if (file.current) file.current.value = "";
      }
    });
  };
  const unlock = (password:string) => {
    if (!protectedFile) return;
    void run(async ()=>{
      try {
        const archive = await inspectProtectedBackup(protectedFile,password);
        if (!eligible()) return changed();
        setProtectedFile(undefined);
        setBackup({data:archive.data,archive});
      } catch {
        setError(tr("Неверный пароль или файл повреждён"));
      }
    });
  };
  const apply = () => {
    if (!backup) return;
    void run(async ()=>{
      try {
        const prepared = prepareRestore(backup.data,backup.archive,initial.current.settings);
        await importBackupPhotos(prepared.photos);
        if (!eligible()) return changed();
        completeOnboarding(prepared.data);
      } catch {
        setError(tr("Не удалось завершить работу с резервной копией"));
      }
    });
  };
  return <section className="aux-onboard-col scroll-y flex min-h-0 flex-1 flex-col gap-5 px-5 pt-4">
    <h1 className="text-title-1 font-semibold">{tr("Восстановление")}</h1>
    <p className="text-callout text-ink-2">{tr("Из резервной копии Ardessa или Капитала")}</p>
    <input ref={file} type="file" className="hidden" accept="application/json,.json" onChange={e=>void read(e.target.files?.[0])} />
    {!protectedFile && <Button block variant="secondary" disabled={busy} onClick={()=>file.current?.click()}>{tr("Импорт из файла")}</Button>}
    {protectedFile && <div className="rounded-[20px] border border-line">
      <h2 className="px-4 pt-4 text-subhead font-semibold [overflow-wrap:anywhere]">{filename}</h2>
      <BackupPassword creating={false} busy={busy} submit={unlock} cancel={()=>{
        setProtectedFile(undefined);
        setError("");
      }}/>
    </div>}
    {backup && <div className="rounded-[20px] border border-line p-4">
      <h2 className="text-headline font-semibold [overflow-wrap:anywhere]">{filename}</h2>
      <p className="mt-4 text-callout">{pluralN(backup.data.wallets.length,["кошелёк","кошелька","кошельков"])} · {pluralN(backup.data.transactions.length,["операция","операции","операций"])}</p>
      <p className="mt-2 text-subhead text-ink-2">{backup.archive ? tr("Дата копии: {0}. Фото в файле: {1}.",formatDateTime(backup.archive.exportedAt),backup.archive.photos.size) : tr("Текстовые копии и старые файлы содержат записи без вложений.")}</p>
      {!!backup.archive?.missingPhotos && <p className="mt-2 text-warning">{tr(" Фото, которых уже не было на устройстве: {0}.",backup.archive.missingPhotos)}</p>}
    </div>}
    {error && <p role="alert" className="text-warning">{error}</p>}
    <div className="mt-auto flex flex-col gap-2">
      {backup && <Button block disabled={busy} onClick={apply}>{tr("Восстановить из копии")}</Button>}
      <Button block variant="ghost" disabled={busy} onClick={onBack}>{tr("Назад")}</Button>
    </div>
  </section>;
}
