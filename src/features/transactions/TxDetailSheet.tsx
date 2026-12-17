import "../../styles/optics-finance.css";
import { useMemo } from "react";
import { Copy, Pencil, Star, Trash2 } from "../../ui/glyphs";
import { formatDayHeading, dayOf, nowISO, pluralN, timeOf } from "../../lib/dates";
import { haptic } from "../../lib/haptics";
import { KIND_LABEL, presentTx } from "../../lib/present";
import { freqLabel } from "../../lib/recurrence";
import { useData } from "../../store/store";
import type { ID } from "../../store/types";
import { nav } from "../../store/ui";
import { confirmDelete, undoable } from "../../store/undo";
import { Money } from "../../ui/Money";
import { Group, IconChip, Row } from "../../ui/primitives";
import { Sheet, useSheet } from "../../ui/Sheet";
import { usePresentCtx } from "./TxRow";
import { PhotoStrip } from "./Photos";
import { tr } from "../../i18n/i18n";

export function TxDetailSheet({ id }: { id: ID }) {
  const { close } = useSheet();
  const tx = useData((s) => s.transactions.find((t) => t.id === id));
  const ctx = usePresentCtx();
  const recurring = useData((s) => (tx?.recurringId ? s.recurring.find((r) => r.id === tx.recurringId) : undefined));
  const plan = useData((s) => (tx?.planId ? s.plans.find((p) => p.id === tx.planId) : undefined));
  const favorites = useData((s) => s.favorites);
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
  const cat = tx.categoryId ? ctx.categories.get(tx.categoryId) : undefined;
  const isFlow = tx.kind === "income" || tx.kind === "expense";
  const alreadyFav = isFlow && favorites.some((f) => f.kind === tx.kind && f.categoryId === tx.categoryId && f.amount === tx.amount && (f.note ?? "") === (tx.note ?? ""));

  const edit = () => {
    close();
    nav.sheet("composer", { editId: tx.id });
  };

  const repeatNow = () => {
    haptic("success");
    undoable(tr("Операция повторена"), () =>
      useData.getState().addTransaction({ kind: tx.kind, amount: tx.amount, walletId: tx.walletId, toWalletId: tx.toWalletId, toAmount: tx.toAmount, categoryId: tx.categoryId, note: tx.note, tags: tx.tags, date: nowISO() })
    );
    close();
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
      <div data-fin-kind={tx.kind} className="fin-detail fin-kind fin-rim mx-4 mb-4 flex flex-col items-center px-5 pb-5 pt-4 text-center">
        <IconChip name={v.icon} color={v.color} size={60} />
        <div className="mt-3 text-callout text-ink-2">{KIND_LABEL[tx.kind]}</div>
        <div className="mt-1 max-w-full truncate text-headline font-semibold">{v.title}</div>
        <Money
          value={v.amount}
          currency={v.currency}
          sign={v.sign}
          variant="hero"
          tone={v.tone === "positive" ? "positive" : "default"}
          className="fin-money-display mt-2 text-[clamp(28px,9vw,38px)] font-semibold tracking-[-0.035em]"
        />
      </div>

      <div className="flex flex-col gap-4">
        <Group>
          {isFlow && <Row title={tr("Категория")} value={cat?.name ?? tr("Без категории")} />}
          {tx.kind === "transfer" ? (
            <>
              <Row title={tr("Откуда")} value={w?.name ?? "—"} />
              <Row title={tr("Куда")} value={to?.name ?? "—"} />
              {tx.toAmount !== undefined && to && <Row title={tr("Зачислено")} value={<Money value={tx.toAmount} currency={to.currency} />} />}
            </>
          ) : (
            <Row title={tr("Кошелёк")} value={w?.name ?? tr("Без движения по счёту")} />
          )}
          <Row title={tr("Дата")} value={`${formatDayHeading(dayOf(tx.date))}${timeOf(tx.date) ? `, ${timeOf(tx.date)}` : ""}`} />
          {tx.tags.length > 0 && <Row title={tr("Теги")} value={tx.tags.map((t) => `#${t}`).join(" ")} />}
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
          {plan && <Row title={tr("По плану")} value={plan.title} />}
        </Group>

        {tx.photos && tx.photos.length > 0 && (
          <Group header={tr("Фото чека")}>
            <PhotoStrip ids={tx.photos} />
          </Group>
        )}

        {parts.length > 1 && (
          <Group header={tr("Весь чек")} footer={tr("Чек разделён на {0} — каждая учитывается в своей категории и бюджете.", pluralN(parts.length, ["часть", "части", "частей"]))}>
            {parts.map((p) => {
              const c = p.categoryId ? ctx.categories.get(p.categoryId) : undefined;
              return (
                <Row
                  key={p.id}
                  leading={<IconChip name={c?.icon ?? "CircleDashed"} color={c?.color} size={32} />}
                  title={c?.name ?? tr("Без категории")}
                  value={<Money value={p.amount} currency={w?.currency} className={p.id === tx.id ? "font-semibold text-ink" : undefined} />}
                  onClick={p.id === tx.id ? undefined : () => nav.sheet("tx", { id: p.id })}
                />
              );
            })}
            <Row title={tr("Итого")} value={<Money value={parts.reduce((s, p) => s + p.amount, 0)} currency={w?.currency} className="font-semibold text-ink" />} />
          </Group>
        )}

        <Group>
          {(isFlow || tx.kind === "transfer" || tx.kind === "adjustment") && <Row icon={Pencil} title={tr("Изменить")} onClick={edit} />}
          {(isFlow || tx.kind === "transfer") && <Row icon={Copy} title={tr("Повторить сегодня")} onClick={repeatNow} />}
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
          <Row icon={Trash2} iconTone="negative" title={parts.length > 1 ? tr("Удалить эту часть") : tr("Удалить")} destructive onClick={remove} />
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
