import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Copy,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  SearchX,
  Trash2,
  X
} from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { dayOf, formatDate, formatDayHeading, pluralN, timeOf } from "../../lib/dates";
import { toBase } from "../../lib/finance";
import { useData } from "../../store/store";
import type { Transaction } from "../../store/types";
import { DEFAULT_FILTER, nav, useUI, type TxFilter } from "../../store/ui";
import { undoable } from "../../store/undo";
import { useToday } from "../../store/hooks";
import { NamedIcon } from "../../ui/icons";
import { Money } from "../../ui/Money";
import { Button, EmptyState } from "../../ui/primitives";
import { periodBounds } from "./TransactionsScreen";
import { tr } from "../../i18n/i18n";

const PAGE = 80;

const PERIOD_OPTIONS: Array<{ value: TxFilter["period"]; label: string }> = [
  { value: "all", label: tr("Всё время") },
  { value: "month", label: tr("Этот месяц") },
  { value: "prev", label: tr("Прошлый месяц") },
  { value: "30d", label: tr("30 дней") }
];

const KIND_OPTIONS: Array<{ value: TxFilter["kind"]; label: string }> = [
  { value: "all", label: tr("Все") },
  { value: "expense", label: tr("Расходы") },
  { value: "income", label: tr("Доходы") },
  { value: "transfer", label: tr("Переводы") }
];

const SORT_OPTIONS: Array<{ value: TxFilter["sort"]; label: string }> = [
  { value: "date-desc", label: tr("Сначала новые") },
  { value: "date-asc", label: tr("Сначала старые") },
  { value: "amount-desc", label: tr("Сначала крупные") },
  { value: "amount-asc", label: tr("Сначала мелкие") }
];

export function DesktopTransactions() {
  const filter = useUI((s) => s.txFilter);
  const setFilter = useUI((s) => s.setTxFilter);
  const transactions = useData((s) => s.transactions);
  const wallets = useData((s) => s.wallets);
  const categories = useData((s) => s.categories);
  const settings = useData((s) => s.settings);
  const today = useToday();
  const base = settings.baseCurrency;

  const [limit, setLimit] = useState(PAGE);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);

  const filtered = useMemo(() => {
    const q = filter.query.trim().toLowerCase();
    const { from, to } = periodBounds(filter, today);
    const digits = q.replace(/[^\d]/g, "");
    const list = transactions.filter((t) => {
      const day = dayOf(t.date);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (filter.kind !== "all" && t.kind !== filter.kind) return false;
      if (filter.walletId && t.walletId !== filter.walletId && t.toWalletId !== filter.walletId) return false;
      if (filter.categoryId && t.categoryId !== filter.categoryId) return false;
      if (q) {
        const hay = [
          t.note ?? "",
          t.categoryId ? catMap.get(t.categoryId)?.name ?? "" : "",
          t.walletId ? walletMap.get(t.walletId)?.name ?? "" : "",
          t.toWalletId ? walletMap.get(t.toWalletId)?.name ?? "" : "",
          t.tags.map((x) => `#${x}`).join(" ")
        ]
          .join(" ")
          .toLowerCase();
        const amountHit = digits.length >= 2 && String(Math.round(t.amount / 100)).includes(digits);
        if (!hay.includes(q) && !amountHit) return false;
      }
      return true;
    });
    const sorters: Record<TxFilter["sort"], (a: Transaction, b: Transaction) => number> = {
      "date-desc": (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0),
      "date-asc": (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0),
      "amount-desc": (a, b) => b.amount - a.amount,
      "amount-asc": (a, b) => a.amount - b.amount
    };
    return list.sort(sorters[filter.sort]);
  }, [transactions, filter, catMap, walletMap, today]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of filtered) {
      if (t.kind !== "income" && t.kind !== "expense") continue;
      const cur = (t.walletId && walletMap.get(t.walletId)?.currency) || base;
      const v = toBase(t.amount, cur, settings);
      if (v === null) continue;
      if (t.kind === "income") income += v;
      else expense += v;
    }
    return { income, expense, net: income - expense };
  }, [filtered, walletMap, settings, base]);

  const byDate = filter.sort.startsWith("date");
  const visible = filtered.slice(0, limit);

  const groups = useMemo(() => {
    if (!byDate) return [{ day: "", items: visible }];
    const out: Array<{ day: string; items: Transaction[] }> = [];
    for (const t of visible) {
      const d = dayOf(t.date);
      const last = out[out.length - 1];
      if (last && last.day === d) last.items.push(t);
      else out.push({ day: d, items: [t] });
    }
    return out;
  }, [visible, byDate]);

  const selected = useMemo(
    () => filtered.find((t) => t.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId]
  );

  const hasFilters =
    filter.period !== "all" ||
    filter.kind !== "all" ||
    !!filter.walletId ||
    !!filter.categoryId ||
    !!filter.query ||
    filter.sort !== "date-desc";

  const dayNet = (items: Transaction[]) =>
    items.reduce((s, t) => {
      if (t.kind !== "income" && t.kind !== "expense") return s;
      const cur = (t.walletId && walletMap.get(t.walletId)?.currency) || base;
      const v = toBase(t.amount, cur, settings) ?? 0;
      return s + (t.kind === "income" ? v : -v);
    }, 0);

  const remove = (t: Transaction) => {
    undoable(tr("Операция удалена"), () => useData.getState().deleteTransaction(t.id));
  };

  const titleOf = (t: Transaction) => {
    if (t.note) return t.note;
    if (t.kind === "transfer") {
      const f = t.walletId ? walletMap.get(t.walletId)?.name : "";
      const to = t.toWalletId ? walletMap.get(t.toWalletId)?.name : "";
      return f && to ? `${f} → ${to}` : tr("Перевод");
    }
    if (t.categoryId) return catMap.get(t.categoryId)?.name ?? tr("Операция");
    if (t.kind === "goal") return tr("Перевод в цель");
    if (t.kind === "debt") return tr("Долг");
    if (t.kind === "adjustment") return tr("Корректировка");
    return tr("Операция");
  };

  const isInflow = (t: Transaction) =>
    t.kind === "income" || ((t.kind === "debt" || t.kind === "goal" || t.kind === "adjustment") && t.flow === "in");

  return (
    <div className="px-6 pb-10 pt-6">
      {/* Header */}
      <header className="mb-5 flex items-end justify-between gap-4">
        <div>
          <div className="text-[12px] font-medium text-ink-3">
            {tr("Финансы")} <span className="mx-1 opacity-50">/</span> {tr("Операции")}
          </div>
          <h1 className="mt-1 font-display text-[28px] font-bold leading-tight tracking-[-0.03em] text-ink">
            {tr("Операции")}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => nav.sheet("composer", { kind: "transfer" })}
            className="flex h-9 items-center gap-1.5 rounded-[10px] bg-surface-2 px-3.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-surface-press hover:text-ink"
          >
            <ArrowLeftRight size={15} />
            <span>{tr("Перевод")}</span>
          </button>
          <button
            type="button"
            onClick={() => nav.sheet("composer", { kind: "income" })}
            className="flex h-9 items-center gap-1.5 rounded-[10px] bg-surface-2 px-3.5 text-[13px] font-medium text-positive transition-colors hover:bg-surface-press"
          >
            <ArrowDownLeft size={15} />
            <span>{tr("Доход")}</span>
          </button>
          <button
            type="button"
            onClick={() => nav.sheet("composer", { kind: "expense" })}
            className="flex h-9 items-center gap-1.5 rounded-[10px] bg-[var(--ink)] px-3.5 text-[13px] font-semibold text-[var(--bg)] transition-opacity hover:opacity-90 active:scale-[0.98]"
          >
            <Plus size={15} strokeWidth={2.4} />
            <span>{tr("Новая операция")}</span>
          </button>
        </div>
      </header>

      {/* Filter Toolbar + Inline KPI Totals */}
      <section className="panel mb-5 rounded-[18px] p-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <label className="tile flex h-9 min-w-[220px] flex-1 items-center gap-2 rounded-[10px] px-3">
            <Search size={15} className="shrink-0 text-ink-3" />
            <input
              value={filter.query}
              onChange={(e) => setFilter({ query: e.target.value })}
              placeholder={tr("Поиск по названию, сумме, тегу")}
              className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-3"
            />
            {filter.query && (
              <button
                type="button"
                aria-label={tr("Очистить")}
                onClick={() => setFilter({ query: "" })}
                className="text-ink-3 hover:text-ink"
              >
                <X size={14} />
              </button>
            )}
          </label>

          {/* Kind pills */}
          <div className="tile flex h-9 items-center rounded-[10px] p-0.5">
            {KIND_OPTIONS.map((k) => (
              <button
                key={k.value}
                type="button"
                onClick={() => setFilter({ kind: k.value })}
                className={cn(
                  "h-8 rounded-[8px] px-2.5 text-[12.5px] font-medium transition-colors",
                  filter.kind === k.value ? "bg-surface-press text-ink shadow-sm" : "text-ink-3 hover:text-ink"
                )}
              >
                {k.label}
              </button>
            ))}
          </div>

          {/* Period select */}
          <select
            aria-label={tr("Период")}
            value={filter.period === "custom" ? "all" : filter.period}
            onChange={(e) => setFilter({ period: e.target.value as TxFilter["period"] })}
            className="tile h-9 rounded-[10px] px-2.5 text-[12.5px] font-medium text-ink outline-none"
          >
            {PERIOD_OPTIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>

          {/* Wallet select */}
          <select
            aria-label={tr("Кошелёк")}
            value={filter.walletId ?? ""}
            onChange={(e) => setFilter({ walletId: e.target.value || undefined })}
            className="tile h-9 max-w-[160px] rounded-[10px] px-2.5 text-[12.5px] font-medium text-ink outline-none"
          >
            <option value="">{tr("Все кошельки")}</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>

          {/* Category select */}
          <select
            aria-label={tr("Категория")}
            value={filter.categoryId ?? ""}
            onChange={(e) => setFilter({ categoryId: e.target.value || undefined })}
            className="tile h-9 max-w-[160px] rounded-[10px] px-2.5 text-[12.5px] font-medium text-ink outline-none"
          >
            <option value="">{tr("Все категории")}</option>
            {categories
              .filter((c) => !c.archived || c.id === filter.categoryId)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>

          {/* Sort select */}
          <select
            aria-label={tr("Сортировка")}
            value={filter.sort}
            onChange={(e) => setFilter({ sort: e.target.value as TxFilter["sort"] })}
            className="tile h-9 rounded-[10px] px-2.5 text-[12.5px] font-medium text-ink outline-none"
          >
            {SORT_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={() => setFilter(DEFAULT_FILTER, true)}
              className="h-9 rounded-[10px] px-2.5 text-[12.5px] font-medium text-accent-ink hover:bg-surface-2"
            >
              {tr("Сбросить")}
            </button>
          )}
        </div>

        {/* Compact Summary Strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-2.5 text-[12.5px]">
          <span className="text-ink-3 tnum">
            {pluralN(filtered.length, ["операция", "операции", "операций"])}
          </span>
          <div className="flex items-center gap-5 tnum">
            <div className="flex items-center gap-1.5">
              <span className="text-ink-3">{tr("Доходы")}:</span>
              <Money value={totals.income} currency={base} privacy className="font-semibold text-positive" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-ink-3">{tr("Расходы")}:</span>
              <Money value={totals.expense} currency={base} privacy className="font-semibold text-ink" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-ink-3">{tr("Итог")}:</span>
              <Money
                value={totals.net}
                currency={base}
                sign="always"
                privacy
                className={cn("font-semibold", totals.net >= 0 ? "text-positive" : "text-negative")}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Main Split Workspace: Left 8-col Ledger + Right 4-col Inspector */}
      {filtered.length === 0 ? (
        <div className="panel rounded-[20px] py-12">
          {transactions.length === 0 ? (
            <EmptyState
              icon={ReceiptText}
              title={tr("Пока нет операций")}
              text={tr("Запишите первый расход или доход — история появится здесь.")}
              action={
                <Button size="md" icon={Plus} onClick={() => nav.sheet("composer", { kind: "expense" })}>
                  {tr("Добавить операцию")}
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={SearchX}
              title={tr("Ничего не нашлось")}
              text={tr("Попробуйте смягчить фильтры или очистить поиск.")}
              action={
                <Button variant="secondary" size="md" onClick={() => setFilter(DEFAULT_FILTER, true)}>
                  {tr("Сбросить фильтры")}
                </Button>
              }
            />
          )}
        </div>
      ) : (
        <div className="grid grid-cols-12 items-start gap-5">
          {/* Left 8 cols: Transaction Table / Grouped Ledger */}
          <div className="col-span-8 space-y-4">
            {groups.map((g) => {
              const net = g.day ? dayNet(g.items) : 0;
              return (
                <section key={g.day || "all"} className="panel overflow-hidden rounded-[18px]">
                  {g.day && (
                    <div className="flex items-center justify-between border-b border-line bg-surface-2/40 px-4 py-2 text-[12px]">
                      <span className="font-semibold text-ink-2">{formatDayHeading(g.day)}</span>
                      {net !== 0 && (
                        <Money
                          value={net}
                          currency={base}
                          sign="always"
                          privacy
                          className={cn("font-medium tnum", net > 0 ? "text-positive" : "text-ink-3")}
                        />
                      )}
                    </div>
                  )}
                  <div className="divide-y divide-line">
                    {g.items.map((t) => {
                      const cat = t.categoryId ? catMap.get(t.categoryId) : undefined;
                      const w = t.walletId ? walletMap.get(t.walletId) : undefined;
                      const toW = t.toWalletId ? walletMap.get(t.toWalletId) : undefined;
                      const isSel = selected?.id === t.id;
                      const inflow = isInflow(t);
                      const cur = w?.currency ?? base;

                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedId(t.id)}
                          onDoubleClick={() => nav.sheet("composer", { editId: t.id })}
                          className={cn(
                            "grid w-full grid-cols-12 items-center gap-3 px-4 py-2.5 text-left transition-colors",
                            isSel ? "bg-surface-press" : "hover:bg-surface-2/60"
                          )}
                        >
                          {/* Icon + Title (5 cols) */}
                          <div className="col-span-5 flex min-w-0 items-center gap-3">
                            <span
                              className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px]"
                              style={{
                                background: cat?.color
                                  ? `color-mix(in srgb, ${cat.color} 16%, transparent)`
                                  : "var(--surface-2)",
                                color: cat?.color ?? "var(--ink-2)"
                              }}
                            >
                              {t.kind === "transfer" ? (
                                <ArrowLeftRight size={15} />
                              ) : cat ? (
                                <NamedIcon name={cat.icon} size={15} />
                              ) : inflow ? (
                                <ArrowDownLeft size={15} />
                              ) : (
                                <ArrowUpRight size={15} />
                              )}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-[13.5px] font-medium text-ink">{titleOf(t)}</div>
                              {t.note && cat && (
                                <div className="truncate text-[11.5px] text-ink-3">{cat.name}</div>
                              )}
                            </div>
                          </div>

                          {/* Wallet / Route (3 cols) */}
                          <div className="col-span-3 truncate text-[12.5px] text-ink-2">
                            {t.kind === "transfer" && w && toW
                              ? `${w.name} → ${toW.name}`
                              : w?.name ?? "—"}
                          </div>

                          {/* Time / Date (2 cols) */}
                          <div className="col-span-2 text-right text-[12px] text-ink-3 tnum">
                            {byDate ? timeOf(t.date) || "—" : formatDate(dayOf(t.date), { year: "auto" })}
                          </div>

                          {/* Amount (2 cols) */}
                          <div className="col-span-2 text-right">
                            <Money
                              value={t.kind === "transfer" ? t.amount : inflow ? t.amount : -t.amount}
                              currency={cur}
                              sign={t.kind !== "transfer" ? "always" : "auto"}
                              privacy
                              className={cn(
                                "text-[13.5px] font-semibold tnum",
                                t.kind === "transfer"
                                  ? "text-ink-2"
                                  : inflow
                                    ? "text-positive"
                                    : "text-ink"
                              )}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}

            {filtered.length > limit && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => setLimit((l) => l + PAGE)}
                  className="panel rounded-[12px] px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface-press hover:text-ink"
                >
                  {tr("Показать ещё")} ({filtered.length - limit})
                </button>
              </div>
            )}
          </div>

          {/* Right 4 cols: Sticky Transaction Inspector */}
          {selected && (
            <aside className="panel sticky top-6 col-span-4 rounded-[20px] p-5">
              {(() => {
                const cat = selected.categoryId ? catMap.get(selected.categoryId) : undefined;
                const w = selected.walletId ? walletMap.get(selected.walletId) : undefined;
                const toW = selected.toWalletId ? walletMap.get(selected.toWalletId) : undefined;
                const inflow = isInflow(selected);
                const cur = w?.currency ?? base;

                return (
                  <>
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold",
                          selected.kind === "transfer"
                            ? "bg-surface-2 text-ink-2"
                            : inflow
                              ? "bg-[var(--positive-soft)] text-positive"
                              : "bg-[var(--accent-soft)] text-accent-ink"
                        )}
                      >
                        {selected.kind === "transfer"
                          ? tr("Перевод")
                          : inflow
                            ? tr("Доход")
                            : tr("Расход")}
                      </span>
                      <span className="text-[12px] text-ink-3 tnum">
                        {formatDate(dayOf(selected.date), { year: "auto" })}
                        {timeOf(selected.date) ? ` · ${timeOf(selected.date)}` : ""}
                      </span>
                    </div>

                    <div className="mt-4">
                      <div className="text-[30px] font-bold leading-none tracking-[-0.03em] tnum">
                        <Money
                          value={selected.kind === "transfer" ? selected.amount : inflow ? selected.amount : -selected.amount}
                          currency={cur}
                          sign={selected.kind !== "transfer" ? "always" : "auto"}
                          privacy
                          className={inflow && selected.kind !== "transfer" ? "text-positive" : "text-ink"}
                        />
                      </div>
                      <div className="mt-2 text-[15px] font-semibold text-ink">{titleOf(selected)}</div>
                    </div>

                    {/* Metadata rows */}
                    <div className="mt-5 space-y-2.5 border-t border-line pt-4 text-[13px]">
                      {cat && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-ink-3">{tr("Категория")}</span>
                          <span className="flex items-center gap-1.5 font-medium text-ink">
                            <span className="h-2 w-2 rounded-full" style={{ background: cat.color }} />
                            {cat.name}
                          </span>
                        </div>
                      )}
                      {w && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-ink-3">
                            {selected.kind === "transfer" ? tr("Откуда") : tr("Кошелёк")}
                          </span>
                          <span className="font-medium text-ink">{w.name}</span>
                        </div>
                      )}
                      {toW && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-ink-3">{tr("Куда")}</span>
                          <span className="font-medium text-ink">{toW.name}</span>
                        </div>
                      )}
                      {selected.tags.length > 0 && (
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-ink-3">{tr("Теги")}</span>
                          <div className="flex flex-wrap justify-end gap-1">
                            {selected.tags.map((tag) => (
                              <span key={tag} className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[11.5px] text-ink-2">
                                #{tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="mt-6 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => nav.sheet("composer", { editId: selected.id })}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-[var(--ink)] text-[12.5px] font-semibold text-[var(--bg)] transition-opacity hover:opacity-90"
                      >
                        <Pencil size={14} />
                        <span>{tr("Изменить")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          nav.sheet("composer", {
                            kind:
                              selected.kind === "income" || selected.kind === "transfer"
                                ? selected.kind
                                : "expense",
                            amount: selected.amount,
                            walletId: selected.walletId,
                            toWalletId: selected.toWalletId,
                            categoryId: selected.categoryId,
                            note: selected.note
                          })
                        }
                        className="flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-surface-2 text-[12.5px] font-medium text-ink transition-colors hover:bg-surface-press"
                      >
                        <Copy size={14} />
                        <span>{tr("Повторить")}</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(selected)}
                      className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-[10px] text-[12.5px] font-medium text-negative transition-colors hover:bg-[var(--accent-soft)]"
                    >
                      <Trash2 size={14} />
                      <span>{tr("Удалить операцию")}</span>
                    </button>
                  </>
                );
              })()}
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
