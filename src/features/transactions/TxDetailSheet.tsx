import "../../styles/optics-finance.css";
import "./journal.css";
import { personKey } from "../../lib/debts";
import { useEnvelopes } from "../../store/hooks";
import { neededGoalDeposit, toBase } from "../../lib/finance";
import { useMemo } from "react";
import { motion } from "framer-motion";
import { dur, ease } from "../../ui/motion";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { Facet, DateMark } from "../../ui/Facet";
import { ChevronRight, Copy, Pencil, Star, Trash2 } from "../../ui/glyphs";
import { formatDayHeading, dayOf, pluralN, timeOf } from "../../lib/dates";
import { haptic } from "../../lib/haptics";
import { KIND_LABEL, presentTx } from "../../lib/present";
import { freqLabel } from "../../lib/recurrence";
import { useData } from "../../store/store";
import type { ID } from "../../store/types";
import { nav, useUI } from "../../store/ui";
import { confirmDelete, undoable } from "../../store/undo";
import { Money } from "../../ui/Money";
import { usePrivateText } from "../../ui/privateText";
import { Group, IconChip, Row } from "../../ui/primitives";
import { Sheet, useSheet } from "../../ui/Sheet";
import { usePresentCtx } from "./TxRow";
import { PhotoStrip } from "./Photos";
import { tr } from "../../i18n/i18n";

export function TxDetailSheet({ id }: { id: ID }) {
  const { close } = useSheet();
  const display = usePrivateText();
  const animated = useOpticalMotion();
  const tx = useData((s) => s.transactions.find((t) => t.id === id));
  const ctx = usePresentCtx();
  const recurring = useData((s) => (tx?.recurringId ? s.recurring.find((r) => r.id === tx.recurringId) : undefined));
  const plan = useData((s) => (tx?.planId ? s.plans.find((p) => p.id === tx.planId) : undefined));
  const settings = useData(s=>s.settings);
  const favorites = useData((s) => s.favorites);
  const envelopes = useEnvelopes();
  const allTx = useData((s) => s.transactions);
  const parts = useMemo(() => (tx?.splitId ? allTx.filter((t) => t.splitId === tx.splitId) : []), [allTx, tx?.splitId]);

  if (!tx) {
    return (
      <Sheet ariaLabel={tr("Операция")}>
        <div className="px-6 py-10 text-center text-callout text-ink-2">{tr("Операция удалена")}</div>
      </Sheet>
    );
  }

  const v = presentTx(tx, ctx, { time: false });
  const w = tx.walletId ? ctx.wallets.get(tx.walletId) : undefined;
  const to = tx.toWalletId ? ctx.wallets.get(tx.toWalletId) : undefined;
  const receiptCurrency = (id?:string) => ctx.wallets.get(id ?? "")?.currency ?? ctx.baseCurrency;
  const singleCurrency = parts.every(p => receiptCurrency(p.walletId)===receiptCurrency(tx.walletId));
  const receiptTotal = singleCurrency && parts.length > 1 ? parts.reduce((s, p) => s + p.amount, 0) : 0;
  const cat = tx.categoryId ? ctx.categories.get(tx.categoryId) : undefined;
  const debt = ctx.debts?.get(tx.debtId ?? "");
  const goal = ctx.goals?.get(tx.goalId ?? "");
  const currency = w?.currency ?? debt?.currency ?? goal?.currency ?? v.currency;
  const equivalent = currency === settings.baseCurrency ? null : toBase(v.amount,currency,settings);
  const isFlow = tx.kind === "income" || tx.kind === "expense";
  const canRepeat = (isFlow || (tx.kind === "transfer" && to && !to.archived)) && !!w && !w.archived && !cat?.archived;
  const showRelated = (params: {categoryId?: string; walletId?: string; query?: string}) => {
    close();
    const ui = useUI.getState();
    ui.setTxFilter(params,true);
    ui.popToRoot("transactions");
    nav.tab("transactions");
  };
  const alreadyFav = isFlow && favorites.some((f) => f.kind === tx.kind && f.categoryId === tx.categoryId && f.amount === tx.amount && (f.note ?? "") === (tx.note ?? ""));

  const edit = () => {
    close();
    nav.sheet("composer", { editId: tx.id });
  };

  const repeatNow = () => {
    if (!canRepeat) return;
    haptic();
    close();
    nav.sheet("composer", {kind:tx.kind, amount:tx.amount, walletId:tx.walletId,
      toWalletId:tx.toWalletId, categoryId:tx.categoryId, note:tx.note});
  };

  const remove = () =>
    confirmDelete({
      title: tr("Удалить операцию?"),
      message: tx.recurringId ? tr("Регулярный платёж продолжит работать — удалится только эта запись.") : tr("Балансы и аналитика пересчитаются автоматически."),
      onConfirm: () => {
        undoable(tr("Операция удалена"), () => useData.getState().deleteTransaction(tx.id));
        close();
      }
    });

  return (
    <Sheet ariaLabel={tr("Операция")}>
      <div data-fin-kind={tx.kind} className="journal-ticket on-dark mx-4 mb-4">
        <div className="journal-identity">
          <IconChip name={v.icon} color={v.color} size={46} />
          <div className="min-w-0">
            <div className="text-footnote text-ink-2">{KIND_LABEL[tx.kind]}</div>
            <div className="text-headline font-semibold">{display(v.title)}</div>
          </div>
        </div>
        <motion.div initial={animated ? { opacity: .8, y: 5 } : false} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: animated ? dur.base : 0, ease: ease.out }}>
          <Money value={v.amount} currency={currency} sign={v.sign} variant="hero"
            tone={v.tone === "positive" ? "positive" : "default"} className="journal-amount"/>
          {equivalent !== null && !settings.hideAmounts && <div className="mt-1 text-footnote text-ink-2">
            {tr("По текущему курсу")} ≈ <Money value={equivalent} currency={settings.baseCurrency} sign={v.sign}/>
          </div>}
        </motion.div>
        {tx.kind === "income" && !settings.hideAmounts && dayOf(tx.date) <= useUI.getState().today &&
          <button type="button" className="journal-allocation" onClick={() => nav.allocation(tx.id)}>
            <Facet name="wallet" tone="mint" size={25}/>
            {tx.allocation36 ? tr("Как распределён доход") : tr("Распределить доход")}
            <ChevronRight size={17} aria-hidden />
          </button>}
      </div>

      <div className="journal-info flex flex-col gap-4">
        <Group>
          {isFlow && <Row title={tr("Категория")} value={display(cat?.name ?? tr("Без категории"))} chevron onClick={()=>showRelated({categoryId:cat?.id ?? "none"})} />}
          {tx.kind === "transfer" ? (
            <>
              <Row title={tr("Откуда")} value={display(w?.name ?? "—")} />
              <Row title={tr("Куда")} value={display(to?.name ?? "—")} />
              {tx.toAmount !== undefined && to && <Row title={tr("Зачислено")} value={<Money value={tx.toAmount} currency={to.currency} />} />}
            </>
          ) : (
            <Row title={tr("Кошелёк")} value={display(w?.name ?? tr("Без движения по счёту"))} chevron={!!w} onClick={w ? ()=>showRelated({walletId:w.id}) : undefined} />
          )}
          <Row leading={<DateMark date={dayOf(tx.date)} size={36}/>} title={tr("Дата")} value={`${formatDayHeading(dayOf(tx.date))}${timeOf(tx.date) ? `, ${timeOf(tx.date)}` : ""}`} />
          {goal && <Row title={tr("Цель")} value={display(goal.name)} chevron onClick={()=>{close();nav.push("goal",{id:goal.id});}}/>}
          {debt && <Row title={tr("Долг")} value={display(debt.counterparty)} chevron onClick={()=>{close();nav.push("debt",{id:debt.id});}}/>}
          {tx.tags.length>0 && <div className="flex flex-wrap gap-2 px-4 py-2">{tx.tags.map((tag,i)=>
            <button type="button" className="min-h-11 rounded-xl bg-surface-press px-3 text-subhead [overflow-wrap:anywhere]" key={i} disabled={settings.hideAmounts} onClick={()=>showRelated({query:"#"+tag})}>#{display(tag)}</button>)}</div>}
          {recurring && (
            <Row
              title={tr("Повтор")}
              value={freqLabel(recurring.freq, recurring.interval)}
              chevron
              onClick={() => {
                close();
                nav.push("subscriptions");
              }}
            />
          )}
          {plan && <Row title={tr("По плану")} value={display(plan.title)} />}
        </Group>

        {tx.photos && tx.photos.length > 0 && (
          <Group header={tr("Фото чека")}>
            {settings.hideAmounts ? <div className="p-4 text-subhead text-ink-2">{tr("Фото скрыто вместе с суммами")}</div> : <PhotoStrip ids={tx.photos} />}
          </Group>
        )}

        {parts.length > 1 && (
          <Group header={tr("Весь чек")} footer={tr("Чек разделён на {0} — каждая учитывается в своей категории и бюджете.", pluralN(parts.length, ["часть", "части", "частей"]))}>
            {!settings.hideAmounts && receiptTotal > 0 && <motion.div aria-hidden="true" className="journal-receipt"
              initial={animated ? { scaleX: 0 } : false} animate={{ scaleX: 1 }}
              transition={{ duration: animated ? dur.slow : 0, ease: ease.out }}>
              {parts.map(p => <i key={p.id} style={{ flexGrow: p.amount, background: ctx.categories.get(p.categoryId ?? "")?.color ?? "var(--ink-2)" }} />)}
            </motion.div>}
            {parts.map((p) => {
              const c = p.categoryId ? ctx.categories.get(p.categoryId) : undefined;
              return (
                <Row
                  key={p.id}
                  leading={<IconChip name={c?.icon ?? "CircleDashed"} color={c?.color} size={32} />}
                  title={display(c?.name ?? tr("Без категории"))}
                  value={<Money value={p.amount} currency={receiptCurrency(p.walletId)} className={p.id === tx.id ? "font-semibold text-ink" : undefined} />}
                  onClick={p.id === tx.id ? undefined : () => nav.sheet("tx", { id: p.id })}
                />
              );
            })}
            {singleCurrency && <Row title={tr("Итого")} value={<Money value={receiptTotal} currency={currency} className="font-semibold text-ink" />} />}
          </Group>
        )}

        <Group>
          {(isFlow || tx.kind === "transfer" || tx.kind === "adjustment") && <Row icon={Pencil} title={tr("Изменить")} onClick={edit} />}
          {debt && <Row icon={Pencil} title={tr("Изменить")} onClick={()=>{
            close();
            if(tx.debtRole==="payment") nav.sheet("debtPay",{personKey:personKey(debt.counterparty,debt.currency), direction:debt.direction,loanId:debt.id,txId:tx.id});
            else nav.sheet("debt",{editId:debt.id});
          }}/>}
          {canRepeat && <Row icon={Copy} title={tr("Повторить сегодня")} subtitle={tr("Сначала проверить данные")} onClick={repeatNow} />}
          {isFlow && !alreadyFav && (
            <Row
              icon={Star}
              title={tr("В избранное")}
              onClick={() => {
                useData.getState().addFavorite({ kind: tx.kind as "income" | "expense", title: tx.note || cat?.name || tr("Избранное"), amount: tx.amount, walletId: tx.walletId, categoryId: tx.categoryId, note: tx.note });
                haptic("success");
                nav.toast(tr("Добавлено в избранное"), { tone: "positive" });
              }}
            />
          )}
          {neededGoalDeposit(tx, envelopes) ?
            <p className="px-4 py-3 text-footnote text-ink-2">{tr("Часть взноса уже снята. Чтобы удалить пополнение, сначала отмените снятие или пополните цель.")}</p> :
            !debt && <Row icon={Trash2} iconTone="negative" title={parts.length > 1 ? tr("Удалить эту часть") : tr("Удалить")} destructive onClick={remove} />}
          {parts.length > 1 && (
            <Row
              icon={Trash2}
              iconTone="negative"
              title={tr("Удалить весь чек")}
              destructive
              onClick={() =>
                confirmDelete({
                  title: tr("Удалить весь чек?"),
                  message: tr("Удалятся все {0} части. Балансы и аналитика пересчитаются.", parts.length),
                  onConfirm: () => {
                    undoable(tr("Чек удалён"), () => parts.forEach((p) => useData.getState().deleteTransaction(p.id)));
                    close();
                  }
                })
              }
            />
          )}
        </Group>
      </div>
    </Sheet>
  );
}
