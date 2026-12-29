import { useWidgetSync, setWidgetMode, manualWidgets, refreshWidgets } from "../../store/widgetSync";
import { useAppData, useToday } from "../../store/hooks";
import { formatDate } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import { useState, useMemo } from "react";
import { widgetSummary } from "../../lib/widgetSummary";
import { tr } from "../../i18n/i18n";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { Button, FormRow, Group, Toggle } from "../../ui/primitives";
import { exportNotice, isEmbedded } from "../../lib/backupFile";

function ShortcutsHelp() {
  return <details className="px-4 text-subhead">
    <summary className="min-h-11 cursor-pointer py-3 font-semibold">{tr("Быстрые команды и кнопка действия")}</summary>
    <p className="pb-2 text-footnote text-ink-2">{tr("В приложении «Команды» откройте ARDESSA и выберите расход, сканер чека или обзор недели. Для этого нужна сборка ARDESSA для iPhone.")}</p>
    <p className="pb-3 text-footnote text-ink-2">{tr("Чтобы запускать команду кнопкой, откройте «Настройки → Кнопка действия → Быстрые команды». Выберите команду ARDESSA. Расход сохраняется после подтверждения.")}</p>
  </details>;
}

function WidgetPreview({include}:{include:boolean}) {
  const data = useAppData(), today = useToday();
  const view = useMemo(()=>widgetSummary(data,include,today), [data,include,today]);
  const money = (v?:number)=>v===undefined ? "••••" : formatMoney(v,{currency:view.currency});
  const day = view.today;
  return <div className="grid gap-3 px-4 pb-4 pt-2 text-white">
    <div className="min-h-[138px] rounded-[22px] p-4" style={{background:"linear-gradient(98deg,#030b18f5,#06101cd1 48%,#11223822),var(--hz-sky) 65% 50% / cover"}}>
      <div className="text-subhead font-medium">{tr("Сегодня")}</div>
      <p className="num-display mt-3 max-w-[85%] text-title-1 [overflow-wrap:anywhere]">
        {day?.shortfall ? tr("На платежи не хватит") : money(day?.remaining)}
      </p>
      {day && !day.shortfall && day.allowance > 0 && <div className="mt-4 h-1.5 w-2/3 overflow-hidden rounded-full bg-white/25">
        <div className="h-full rounded-full bg-sky-300" style={{width:Math.min(100, Math.max(0, day.remaining / day.allowance * 100))+"%"}}/>
      </div>}
      {!day && <p className="mt-2 text-caption">{include ? tr("Нет расчёта") : tr("Суммы скрыты")}</p>}
    </div>
    <div className="grid grid-cols-2 gap-3 [overflow-wrap:anywhere]">
      <div className="min-h-[142px] rounded-[22px] p-3.5" style={{background:"linear-gradient(0deg,#060b15f5,#06101c55 90%),var(--scene-debt) 72% center/cover"}}>
        <p className="text-footnote text-[#ffcea8]">{tr("Платёж")}</p>
        <p className="mt-7 text-headline font-semibold">{view.payment ? formatDate(view.payment.day) : "—"}</p>
        {view.payment && <span className="num text-subhead">{money(view.payment.amount)}</span>}
      </div>
      <div className="min-h-[142px] rounded-[22px] p-3.5" style={{background:"linear-gradient(0deg,#071322fa,#07132266 90%),var(--scene-trip) 75% center/cover"}}>
        <p className="text-footnote text-[#a2eed4]">{tr("Английский")}</p>
        <p lang="en" className="mt-3 text-subhead font-semibold">{view.english?.phrase ?? "—"}</p>
        <span className="text-caption text-white/90">{view.english?.translation ?? tr("Нет фразы на сегодня")}</span>
      </div>
    </div>
  </div>;
}

function NativeControls({hidden}:{hidden:boolean}) {
  const {mode, saved, error, pending} = useWidgetSync();
  const enabled = mode !== "off", amounts = mode === "amounts" && !hidden;
  return <Group header={tr("Виджеты iPhone")} footer={tr("Дата платежа и урок на неделю. Суммы действуют до полуночи. iOS может показать изменения с задержкой.")}>
    <ShortcutsHelp />
    <FormRow label={tr("Обновлять автоматически")}>
      <Toggle label={tr("Обновлять автоматически")} checked={enabled} onChange={v => void setWidgetMode(v ? "dates" : "off")}/>
    </FormRow>
    {enabled && !hidden && <FormRow label={tr("Суммы на домашнем экране")}>
      <Toggle label={tr("Суммы на домашнем экране")} checked={amounts} onChange={v => void setWidgetMode(v ? "amounts" : "dates")}/>
    </FormRow>}
    <div role="status" className={"px-4 py-3 text-footnote " + (error ? "text-warning" : "text-ink-2")}>
      {error ? tr("Не удалось обновить виджеты. Проверьте доступ к группе приложений.") :
        pending ? tr("Обновление…") : enabled && saved ? tr("Сводка сохранена в {0}", new Date(saved).toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" })) :
        enabled ? tr("Изменения попадут в виджеты автоматически.") : tr("Включите обновление из этого приложения или выберите файл из браузера.")}
    </div>
    {enabled && <WidgetPreview include={amounts} />}
    <div className="p-3">
      <Button block variant="secondary" onClick={()=>enabled ? void refreshWidgets() : manualWidgets()}>
        {enabled ? tr("Обновить сейчас") : tr("Сводка из файла")}
      </Button>
      {!enabled && error && <Button block variant="ghost" onClick={()=>void setWidgetMode("off")}>{tr("Повторить удаление")}</Button>}
    </div>
  </Group>;
}
export function WidgetExport() {
  const [include, setInclude] = useState(false);
  const hidden = useData(s => s.settings.hideAmounts);
  const native = useWidgetSync(s => s.native);
  if (isEmbedded()) return null;
  if (native) return <NativeControls hidden={hidden} />;

  async function save() {
    try {
      const summary = widgetSummary(useData.getState(),include);
      setInclude(false);
      const file = new File([JSON.stringify(summary)], "ardessa-widgets-" + summary.day + ".json", { type:"application/json" });
      if (navigator.canShare?.({ files:[file] })) {
        await navigator.share({ files:[file], title:tr("Виджеты iPhone") });
        nav.toast(exportNotice("shared"));
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        nav.toast(exportNotice("downloaded"));
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) nav.toast(tr("Не удалось сохранить данные"), { tone:"warning" });
    }
  }

  return <Group header={tr("Виджеты iPhone")} footer={tr("Автообновление доступно в приложении ARDESSA для iPhone. Из браузера можно передать сводку вручную. Файл без шифрования действует до двух часов.")}>
    <ShortcutsHelp />
    <details className="px-4 text-subhead">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between font-semibold">{tr("Как включить автообновление")}<span aria-hidden>＋</span></summary>
      <p className="pb-3 text-footnote text-ink-2">{tr("Нужна сборка для iOS из Xcode. Перенесите данные один раз через резервную копию. В настройках этой сборки включите «Обновлять автоматически» и добавьте виджет на экран iPhone. Дальше ведите операции в приложении.")}</p>
    </details>
    {!hidden && <FormRow label={tr("Добавить суммы в этот файл")}>
      <Toggle checked={include} onChange={setInclude} label={tr("Добавить суммы в этот файл")} />
    </FormRow>}
    <details className="widget-preview">
      <summary className="min-h-11 cursor-pointer px-4 py-3 text-subhead font-medium">{tr("Что попадёт в виджеты")}</summary>
      <WidgetPreview include={include && !hidden} />
    </details>
    <div className="p-3"><Button block variant="secondary" onClick={() => void save()}>{tr("Сохранить сводку")}</Button></div>
  </Group>;
}
