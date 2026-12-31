import { useRef, useState } from "react";
import { tr } from "../../i18n/i18n";
import { dayOf, monthTitle, nowISO, todayKey } from "../../lib/dates";
import { haptic } from "../../lib/haptics";
import { isIncomeDate, receiptAmounts } from "../../lib/incomeDraft";
import { amountToInput, currencySymbol, formatNumber, getMoneyFormat } from "../../lib/money";
import { useData } from "../../store/store";
import type { ID } from "../../store/types";
import { nav } from "../../store/ui";
import { undoable } from "../../store/undo";
import { DateField } from "../../ui/DateField";
import { CardThumb } from "../../ui/cardFace";
import { Check, Pencil } from "../../ui/glyphs";
import { usePrivateText } from "../../ui/privateText";
import { Sheet, SheetAction, useSheet } from "../../ui/Sheet";

/** Edit a single posting in place, including a leg of a split receipt.
 * "Add" is a separate, explicit action available even after settlement. */
export function ReceiptEditor({ planId, editReceiptId, extra }: { planId: ID; editReceiptId?: ID; extra?: boolean }) {
  const { close } = useSheet();
  const display = usePrivateText();
  const { hideAmounts, baseCurrency } = useData(s => s.settings);
  const transactions = useData(s => s.transactions);
  const wallets = useData(s => s.wallets);
  const plan = useData(s => s.plans.find(p => p.id === planId));
  const linked = transactions.filter(t => t.planId === planId && t.kind === "income");
  const tx = linked.find(t => t.id === editReceiptId);
  const account = tx?.walletId ?? plan?.walletId ?? linked[0]?.walletId;
  const currency = wallets.find(w => w.id === account)?.currency ?? baseCurrency;
  const live = wallets.filter(w => w.currency === currency && !w.archived);
  const [walletId, setWallet] = useState(account ?? live[0]?.id ?? "");
  const [buf, setBuf] = useState(() => {
    const raw = tx ? amountToInput(tx.amount) : "";
    return getMoneyFormat().numberFormat === "en" ? raw.replace(",", ".") : raw;
  });
  const [day, setDay] = useState(tx ? dayOf(tx.date) : todayKey());
  const [note, setNote] = useState(tx?.note ?? "");
  const [revealed, reveal] = useState(false);
  const original = useRef({plan, transactions, wallets});
  const busy = useRef(false);
  const title = extra ? tr("Добавить зачисление") : tr("Править зачисление");
  const cancel = <SheetAction onClick={close}>{tr("Отмена")}</SheetAction>;
  const existingAmount = linked.reduce((sum,t) => t === tx ? sum : sum + t.amount, 0);
  const amount = receiptAmounts([{walletId,buf}],live,currency,existingAmount);
  const validDay = isIncomeDate(day) && day <= todayKey();
  const changed = !tx || amount !== tx.amount || day !== dayOf(tx.date) || walletId !== tx.walletId || note !== (tx.note ?? "");
  const available = plan?.kind === "income" && plan.status !== "skipped" &&
    (extra ? !editReceiptId && plan.status === "done" : !!tx);
  const valid = available && validDay && amount !== null && changed;
  const save = () => {
    if (!plan || !valid || amount === null || busy.current) return;
    const fresh = useData.getState();
    if (original.current.plan !== fresh.plans.find(p => p.id === planId) ||
      original.current.transactions !== fresh.transactions || original.current.wallets !== fresh.wallets) {
      nav.toast(tr("План изменился. Откройте его заново."));
      return;
    }
    busy.current = true;
    const date = tx ? day + tx.date.slice(10) : day === todayKey() ? nowISO() : day + "T12:00";
    const values = { amount, date, walletId, note: note || undefined };
    undoable(tx ? tr("Изменения сохранены") : tr("Доход добавлен"), () => {
      if (tx) {
        // Preserve ID, plan/part, category, attachments and existing allocation.
        fresh.updateTransaction(tx.id, values);
      } else if (extra) {
        fresh.addTransaction({ ...values, kind:"income", categoryId:plan.categoryId, planId });
        fresh.syncPlan(planId);
      }
      // A voluntary write-off must not be reversed by a note or date edit.
      if (plan.status === "done" && existingAmount + (tx?.amount ?? 0) < plan.amount &&
          existingAmount + amount < plan.amount) {
        fresh.updatePlan(planId,{status:"done"});
      }
    });
    haptic("success");
    close();
  };
  if (!available || !plan) return <Sheet title={title} left={cancel}><p className="px-5">{tr("План недоступен")}</p></Sheet>;
  if (hideAmounts && !revealed && tx) return <Sheet title={title} left={cancel}>
    <div className="mx-4 income-surface">
      <p className="mb-3 text-subhead">{tr("Сумма скрыта")}</p>
      <button type="button" className="income-primary w-full" onClick={() => reveal(true)}>{tr("Показать для редактирования")}</button>
    </div>
  </Sheet>;
  // Keep the editable value ungrouped. Never feed display separators into the
  // parser or interrupt typing when someone enters a decimal separator.
  const preview = amount === null ? buf || "0" : formatNumber(amount, { kopecks:"auto" });
  return <Sheet tone="mint" className="income-receipt receipt37" title={title} ariaLabel={title} left={cancel}
    right={<SheetAction strong disabled={!valid} onClick={save}>{tr("Готово")}</SheetAction>}>
    <div className="income-editor mx-4">
      <label className="income-surface cash36-hero block">
        <span className="receipt-head text-subhead font-medium">
          <span>{display(plan.title)}</span>
          {validDay && <span className="text-footnote text-ink-2">{monthTitle(day,"always")}</span>}
        </span>
        <span className="income-editor-sum" data-long={preview.length > 10 ? "long" : preview.length > 7 ? "medium" : undefined}>
          <span className="receipt-value">
            <input aria-label={tr("Сумма")} inputMode="decimal" autoComplete="off" placeholder="0" value={buf} onChange={e => setBuf(e.target.value)}/>
            <span className="receipt-preview" aria-hidden="true">{preview}</span>
          </span>
          <span className="receipt-unit">{currencySymbol(currency)}</span>
          <span className="receipt-pencil" aria-hidden="true"><Pencil size={17}/></span>
        </span>
      </label>
      <div className="income-editor-date">
        <span>{tr("Дата прихода")}</span>
        <DateField label={tr("Дата прихода")} value={day} max={todayKey()} onChange={setDay}/>
      </div>
      {!validDay && <p role="status" className="text-footnote text-warning">{tr("Укажите дату не позднее сегодняшней.")}</p>}
      <div className="text-subhead text-ink-2">{tr("Куда пришли деньги")}</div>
      <div className="income-accounts" role="group" aria-label={tr("Куда пришли деньги")}>
        {live.map(w => <button key={w.id} type="button" aria-pressed={walletId === w.id} onClick={() => setWallet(w.id)}>
          <CardThumb look={w}/><span>{display(w.name)}</span>
          {walletId === w.id && <Check size={15} aria-hidden="true"/>}
        </button>)}
      </div>
      <label className="receipt-note text-subhead text-ink-2">{tr("Комментарий")}
        <input value={note} onChange={e => setNote(e.target.value)} className="income-editor-note" />
        <Pencil size={15} aria-hidden="true" />
      </label>
      {tx?.allocation36 && <p className="text-footnote text-ink-2">{tr("Ранее созданные переводы останутся без изменений.")}</p>}
      {(!live.length || !live.some(w => w.id === walletId) || (!!buf && amount === null)) &&
        <p role="status" className="text-footnote text-warning">
          {!live.length ? tr("Нет доступного счёта в {0}",currency) : tr("Поступление не записано. Проверьте сумму и счёт.")}
        </p>}
    </div>
  </Sheet>;
}
