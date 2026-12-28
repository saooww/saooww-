import { useMemo, useState } from "react";
import { tr } from "../../i18n/i18n";
import { formatDate, monthTitle, WEEKDAYS_SHORT, weekdayIndex } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import type { SafeToSpend } from "../../lib/safeToSpend";
import { useAppData, useLedger, useToday } from "../../store/hooks";
import { Money } from "../../ui/Money";
import { TxRow, usePresentCtx } from "../transactions/TxRow";
import { allowanceDays } from "./allowanceDays";

export function AllowanceCalendar({ limit, open }: { limit: SafeToSpend; open: (id:string) => void }) {
  const today = useToday();
  const data = useAppData();
  const currency = data.settings.baseCurrency;
  const { entries } = useLedger();
  const ctx = usePresentCtx();
  const [picked, setPicked] = useState(today);
  const { days, everyday, missing } = useMemo(() => allowanceDays(data, entries, today, limit), [data, entries, today, limit]);
  const selected = days.find(d => d.day === picked) ?? days.find(d => d.day === today)!;
  const past = selected.day <= today;
  const transactions = everyday.filter(e => e.day === selected.day);
  return (
    <div className="allowance-calendar">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-headline font-semibold">{monthTitle(today)}</h2>
        <button type="button" className="min-h-11 text-subhead font-medium text-accent-ink" onClick={()=>setPicked(today)}>{tr("Сегодня")}</button>
      </div>
      <div className="allowance-grid">
        {WEEKDAYS_SHORT.map((name,i)=><span key={i} aria-hidden>{name}</span>)}
        {days.map((d,i)=>{
          const description = d.day <= today ? formatMoney(d.spent,{currency}) : "";
          return <button key={d.day} type="button" aria-pressed={selected.day===d.day}
            aria-label={[formatDate(d.day,{long:true}), description, d.scheduled.length ? tr("По плану") : ""].filter(Boolean).join(" · ")}
            aria-current={d.day===today ? "date" : undefined} onClick={()=>setPicked(d.day)}
            style={i===0 ? {gridColumn:weekdayIndex(d.day)+1} : undefined}
            data-day={d.mark} data-planned={!!d.scheduled.length}>
            {Number(d.day.slice(-2))}
          </button>;
        })}
      </div>
      <div className="allowance-key">
        <span data-day="free">{tr("без трат")}</span>
        {limit.allowance > 0 && <span data-day="over">{tr("сверх нормы")}</span>}
        <span data-planned="true">{tr("По плану")}</span>
      </div>
      <div className="allowance-focus" aria-live="polite">
        <h3 className="font-semibold">{formatDate(selected.day,{long:true})}</h3>
        {past && <div className="flow-pair">
          <span>{tr("Обычные траты")}</span>
          <Money value={selected.spent} currency={currency} />
        </div>}
        {past && limit.allowance > 0 && <div className="mb-1.5 h-1.5 overflow-hidden rounded-full bg-line-strong">
          <div className="h-full rounded-full" style={{width:Math.min(100, 100*selected.spent/limit.allowance)+"%",background:selected.spent > limit.allowance ? "var(--negative)" : "var(--flow-blue,#8cbbff)"}}/>
        </div>}
        {transactions.map(e => <TxRow key={e.tx.id} ctx={ctx} tx={e.tx} onOpen={tx=>open(tx.id)}/>)}
        {!!selected.scheduled.length && <h4 className="mt-3 text-footnote text-ink-2">{tr("По плану")}</h4>}
        {selected.scheduled.map((row,i)=><div className="flow-pair" key={i}>
          <span>{row.title}</span><Money value={row.value} currency={currency} sign="always" tone="auto"/>
        </div>)}
        {!past && !selected.scheduled.length && !missing.length && <p className="mt-2 text-subhead text-ink-2">{tr("Нет платежей и поступлений")}</p>}
        {selected.day >= today && !!missing.length && <p className="mt-2 text-footnote text-warning">{tr("Без {0} · уточните курс", missing.join(", "))}</p>}
      </div>
      <p className="mt-3 text-footnote text-ink-2">{limit.allowance > 0 && tr("Сравниваем обычные траты с сегодняшней нормой. Платежи по плану считаем отдельно.")} {tr("План на будущие даты учитывает только расходные счета.")}</p>
    </div>
  );
}
