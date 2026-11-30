import { useMemo, useState } from "react";
import {
  Archive,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  LifeBuoy,
  Pencil,
  Plus,
  ReceiptText,
  WalletCards
} from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { addDays, formatDate } from "../../lib/dates";
import { capitalSeries, monthlyTotals } from "../../lib/analytics";
import { rateOf } from "../../lib/finance";
import { formatCompact, formatMoney } from "../../lib/money";
import { materialFor, walletKindInfo } from "../../store/catalog";
import { useAppData, useBalances, useLedger, useNetWorth, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { LineChart } from "../../charts/LineChart";
import { iconByName } from "../../ui/icons";
import { Money } from "../../ui/Money";
import { WalletCard } from "../../ui/WalletCard";
import { Button, EmptyState } from "../../ui/primitives";
import { TxRow, usePresentCtx } from "../transactions/TxRow";
import { tr } from "../../i18n/i18n";

export function DesktopWallets() {
  const data = useAppData();
  const balances = useBalances();
  const nw = useNetWorth();
  const { entries } = useLedger();
  const today = useToday();
  const base = data.settings.baseCurrency;
  const hidden = data.settings.hideAmounts;
  const ctx = usePresentCtx();

  const live = useMemo(() => data.wallets.filter((w) => !w.archived), [data.wallets]);
  const archived = useMemo(() => data.wallets.filter((w) => w.archived), [data.wallets]);

  const [selectedId, setSelectedId] = useState<string | null>(live[0]?.id ?? null);
  const [showArchive, setShowArchive] = useState(false);
  const [scrub, setScrub] = useState<number | null>(null);

  const selected = useMemo(
    () => live.find((w) => w.id === selectedId) ?? live[0] ?? null,
    [live, selectedId]
  );

  const series = useMemo(
    () => capitalSeries(data, balances, addDays(today, -89), today),
    [data, balances, today]
  );
  const startOfWindow = series[0]?.value ?? 0;
  const shown = scrub !== null ? series[scrub] : null;
  const delta = (shown?.value ?? nw.total) - startOfWindow;

  const cushion = useMemo(() => {
    const months = monthlyTotals(entries, today, 4)
      .slice(0, 3)
      .filter((m) => m.expense > 0);
    if (!months.length) return null;
    const avg = months.reduce((s, m) => s + m.expense, 0) / months.length;
    let reserve = 0;
    for (const w of data.wallets) {
      if (w.archived || !w.includeInTotal || w.kind !== "savings") continue;
      const r = rateOf(w.currency, data.settings);
      if (r !== null) reserve += (balances[w.id] ?? 0) * r;
    }
    return { avg, reserve, months: avg ? reserve / avg : 0 };
  }, [data, balances, entries, today]);

  const walletTxs = useMemo(() => {
    if (!selected) return [];
    return [...data.transactions]
      .filter((t) => t.walletId === selected.id || t.toWalletId === selected.id)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt.localeCompare(a.createdAt)))
      .slice(0, 7);
  }, [data.transactions, selected]);

  const walletMonthStats = useMemo(() => {
    if (!selected) return { inc: 0, exp: 0 };
    const mk = today.slice(0, 7);
    let inc = 0;
    let exp = 0;
    for (const t of data.transactions) {
      if (t.date.slice(0, 7) !== mk) continue;
      if (t.kind === "income" && t.walletId === selected.id) inc += t.amount;
      if (t.kind === "expense" && t.walletId === selected.id) exp += t.amount;
      if (t.kind === "transfer") {
        if (t.walletId === selected.id) exp += t.amount;
        if (t.toWalletId === selected.id) inc += t.toAmount ?? t.amount;
      }
    }
    return { inc, exp };
  }, [data.transactions, selected, today]);

  const cushionMonths = cushion ? Math.round(cushion.months * 10) / 10 : null;

  return (
    <div className="px-6 pb-10 pt-6">
      {/* Top Desktop Header */}
      <header className="mb-6 flex items-end justify-between gap-4">
        <div>
          <div className="text-[12px] font-medium text-ink-3">
            {tr("Финансы")} <span className="mx-1 opacity-50">/</span> {tr("Счета и кошельки")}
          </div>
          <h1 className="mt-1 font-display text-[28px] font-bold tracking-[-0.03em] text-ink leading-tight">
            {tr("Счета и кошельки")}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => nav.tab("transactions")}
            className="flex h-9 items-center gap-1.5 rounded-[10px] bg-surface-2 px-3.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-surface-press hover:text-ink"
          >
            <ReceiptText size={15} />
            <span>{tr("Операции")}</span>
          </button>
          <button
            type="button"
            onClick={() => nav.sheet("composer", { kind: "transfer", walletId: selected?.id })}
            className="flex h-9 items-center gap-1.5 rounded-[10px] bg-surface-2 px-3.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-surface-press hover:text-ink"
          >
            <ArrowLeftRight size={15} />
            <span>{tr("Перевод")}</span>
          </button>
          <button
            type="button"
            onClick={() => nav.sheet("wallet")}
            className="flex h-9 items-center gap-1.5 rounded-[10px] bg-[var(--ink)] px-3.5 text-[13px] font-semibold text-[var(--bg)] transition-opacity hover:opacity-90 active:scale-[0.98]"
          >
            <Plus size={15} strokeWidth={2.4} />
            <span>{tr("Новый кошелёк")}</span>
          </button>
        </div>
      </header>

      {/* Row 1: Compact Capital KPI Strip (12-col) */}
      <div className="mb-5 grid grid-cols-12 gap-4">
        {/* 6-col Net Worth + 90d Sparkline */}
        <section className="panel atmo-crimson col-span-6 flex items-center justify-between gap-4 rounded-[20px] px-5 py-4">
          <div className="min-w-0">
            <div className="text-[12px] font-medium text-ink-2">
              {shown ? formatDate(shown.day, { year: "auto" }) : tr("Чистый капитал")}
            </div>
            <div className="mt-1 text-[30px] font-bold leading-none tracking-[-0.03em] tnum">
              <Money value={shown ? shown.value : nw.total} currency={base} privacy />
            </div>
            <div className={cn("mt-1.5 text-[12px] font-medium tnum", delta >= 0 ? "text-positive" : "text-negative")}>
              {delta >= 0 ? "+" : "−"}
              {formatMoney(Math.abs(delta), { currency: base })}{" "}
              <span className="font-normal text-ink-3">{shown ? tr("с начала периода") : tr("за 90 дней")}</span>
            </div>
            {nw.missing.length > 0 && (
              <button
                type="button"
                onClick={() => nav.push("currencies")}
                className="mt-1 text-[11px] text-warning hover:underline"
              >
                {tr("Без учёта")} {nw.missing.join(", ")} →
              </button>
            )}
          </div>
          <div className="w-[46%] shrink-0">
            <LineChart
              points={series.map((p) => ({ value: p.value }))}
              height={68}
              onScrub={setScrub}
              formatValue={(v) => formatCompact(v)}
              ariaLabel={tr("Капитал за 90 дней")}
              padY={8}
            />
          </div>
        </section>

        {/* 2-col Goals */}
        <button
          type="button"
          onClick={() => nav.push("goals")}
          className="panel col-span-2 flex flex-col justify-between rounded-[20px] px-4 py-4 text-left transition-colors hover:bg-surface-press"
        >
          <div className="flex items-center justify-between text-[12px] font-medium text-ink-2">
            <span>{tr("В целях")}</span>
            <ChevronRight size={14} className="text-ink-3" />
          </div>
          <div className="mt-2">
            <div className="truncate text-[20px] font-bold tracking-[-0.02em] text-ink tnum">
              <Money value={nw.goals} currency={base} privacy />
            </div>
            <div className="mt-0.5 text-[11px] text-ink-3">
              {data.goals.filter((g) => !g.archived).length} {tr("целей")}
            </div>
          </div>
        </button>

        {/* 2-col Debts */}
        <button
          type="button"
          onClick={() => nav.push("debts")}
          className="panel col-span-2 flex flex-col justify-between rounded-[20px] px-4 py-4 text-left transition-colors hover:bg-surface-press"
        >
          <div className="flex items-center justify-between text-[12px] font-medium text-ink-2">
            <span>{tr("Долги")}</span>
            <ChevronRight size={14} className="text-ink-3" />
          </div>
          <div className="mt-2 space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-[12px]">
              <span className="text-ink-3">{tr("Вам")}</span>
              <Money value={nw.receivables} currency={base} privacy className="font-semibold text-positive tnum" />
            </div>
            <div className="flex items-baseline justify-between gap-2 text-[12px]">
              <span className="text-ink-3">{tr("Вы")}</span>
              <Money value={-nw.liabilities} currency={base} privacy className="font-semibold text-ink tnum" />
            </div>
          </div>
        </button>

        {/* 2-col Cushion */}
        <div className="panel col-span-2 flex flex-col justify-between rounded-[20px] px-4 py-4">
          <div className="flex items-center justify-between text-[12px] font-medium text-ink-2">
            <span>{tr("Подушка")}</span>
            <LifeBuoy size={14} className={cushionMonths && cushionMonths >= 3 ? "text-positive" : "text-warning"} />
          </div>
          <div className="mt-2">
            <div className="text-[20px] font-bold tracking-[-0.02em] text-ink tnum">
              {cushionMonths !== null ? `${String(cushionMonths).replace(".", ",")} ${tr("мес.")}` : "—"}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-ink-3 tnum">
              {cushion ? formatMoney(Math.round(cushion.reserve), { currency: base }) : tr("Нет данных")}
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: 3-Zone Master-Detail Workspace */}
      {live.length === 0 ? (
        <div className="panel rounded-[20px] py-12">
          <EmptyState
            icon={WalletCards}
            title={tr("Нет кошельков")}
            text={tr("Добавьте карту, наличные или накопительный счёт.")}
            action={
              <Button size="md" icon={Plus} onClick={() => nav.sheet("wallet")}>
                {tr("Добавить кошелёк")}
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-12 items-start gap-5">
          {/* Left 4 cols: Account List */}
          <section className="panel col-span-4 rounded-[20px] p-3">
            <div className="mb-2 flex items-center justify-between px-2 pt-1">
              <h2 className="text-[14px] font-semibold text-ink">{tr("Все счета")}</h2>
              <span className="text-[12px] text-ink-3 tnum">{live.length}</span>
            </div>

            <div className="space-y-1">
              {live.map((w) => {
                const isSel = selected?.id === w.id;
                const mat = materialFor(w);
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedId(w.id)}
                    onDoubleClick={() => nav.push("wallet", { id: w.id })}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-[13px] px-2.5 py-2.5 text-left transition-colors",
                      isSel
                        ? "bg-surface-press ring-1 ring-inset ring-[var(--line-strong)]"
                        : "hover:bg-surface-2/70"
                    )}
                  >
                    <span
                      className="h-[26px] w-[40px] shrink-0 rounded-[6px] shadow-[inset_0_0_0_0.5px_var(--line-strong)]"
                      style={{ background: mat.background }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-semibold text-ink">{w.name}</div>
                      <div className="truncate text-[11.5px] text-ink-3">
                        {walletKindInfo(w.kind).label}
                        {w.ident ? ` ·· ${w.ident}` : ""}
                      </div>
                    </div>
                    <div className="text-right">
                      <Money
                        value={balances[w.id] ?? 0}
                        currency={w.currency}
                        privacy
                        className="text-[13.5px] font-semibold text-ink tnum"
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {archived.length > 0 && (
              <div className="mt-3 border-t border-line pt-2">
                <button
                  type="button"
                  onClick={() => setShowArchive((v) => !v)}
                  className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-[12px] font-medium text-ink-3 hover:bg-surface-2 hover:text-ink-2"
                >
                  <Archive size={14} />
                  <span>
                    {tr("Архив ·")} {archived.length}
                  </span>
                  <ChevronDown size={14} className={cn("ml-auto transition-transform", showArchive && "rotate-180")} />
                </button>
                {showArchive && (
                  <div className="mt-1 space-y-1">
                    {archived.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => nav.push("wallet", { id: w.id })}
                        className="flex w-full items-center justify-between rounded-[10px] px-2.5 py-2 text-left text-[12.5px] text-ink-3 hover:bg-surface-2 hover:text-ink"
                      >
                        <span className="truncate">{w.name}</span>
                        <span className="text-[11px]">{tr("В архиве")}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Center 4 cols: Selected Card + Actions + Month Summary */}
          {selected && (
            <section className="col-span-4 space-y-4">
              <div
                role="button"
                tabIndex={0}
                aria-label={selected.name}
                onClick={() => nav.push("wallet", { id: selected.id })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    nav.push("wallet", { id: selected.id });
                  }
                }}
                className="block w-full cursor-pointer text-left transition-transform hover:scale-[1.01] active:scale-[0.99]"
              >
                <WalletCard
                  title={selected.name}
                  subtitle={walletKindInfo(selected.kind).label}
                  icon={iconByName(walletKindInfo(selected.kind).icon)}
                  ident={selected.ident}
                  amount={balances[selected.id] ?? 0}
                  currency={selected.currency}
                  material={materialFor(selected)}
                  hidden={hidden}
                  onToggleHidden={() => useData.getState().updateSettings({ hideAmounts: !hidden })}
                  badge={selected.currency !== base ? selected.currency : undefined}
                  showChip={selected.kind !== "cash"}
                />
              </div>

              {/* Quick Actions */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => nav.sheet("composer", { kind: "income", walletId: selected.id })}
                  className="panel flex items-center justify-center gap-1.5 rounded-[13px] py-2.5 text-[12.5px] font-semibold text-ink transition-colors hover:bg-surface-press"
                >
                  <ArrowDownLeft size={15} className="text-positive" />
                  <span>{tr("Пополнить")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => nav.sheet("composer", { kind: "expense", walletId: selected.id })}
                  className="panel flex items-center justify-center gap-1.5 rounded-[13px] py-2.5 text-[12.5px] font-semibold text-ink transition-colors hover:bg-surface-press"
                >
                  <ArrowUpRight size={15} className="text-negative" />
                  <span>{tr("Расход")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => nav.sheet("wallet", { id: selected.id })}
                  className="panel flex items-center justify-center gap-1.5 rounded-[13px] py-2.5 text-[12.5px] font-semibold text-ink-2 transition-colors hover:bg-surface-press hover:text-ink"
                >
                  <Pencil size={14} />
                  <span>{tr("Изменить")}</span>
                </button>
              </div>

              {/* Monthly stats for selected wallet */}
              <div className="panel rounded-[18px] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-ink">{tr("За этот месяц")}</span>
                  <span className="text-[11px] text-ink-3">
                    {selected.includeInTotal ? tr("В общем балансе") : tr("Не в общем балансе")}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-[12px] bg-surface-2/80 px-3 py-2.5">
                    <div className="text-[11px] text-ink-3">{tr("Поступления")}</div>
                    <div className="mt-0.5 text-[15px] font-semibold text-positive tnum">
                      +<Money value={walletMonthStats.inc} currency={selected.currency} privacy />
                    </div>
                  </div>
                  <div className="rounded-[12px] bg-surface-2/80 px-3 py-2.5">
                    <div className="text-[11px] text-ink-3">{tr("Списания")}</div>
                    <div className="mt-0.5 text-[15px] font-semibold text-ink tnum">
                      −<Money value={walletMonthStats.exp} currency={selected.currency} privacy />
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Right 4 cols: Selected Wallet Recent Transactions */}
          {selected && (
            <section className="panel col-span-4 rounded-[20px] p-3">
              <div className="mb-2 flex items-center justify-between px-2 pt-1">
                <h2 className="truncate text-[14px] font-semibold text-ink">
                  {tr("Операции")} · {selected.name}
                </h2>
                <button
                  type="button"
                  onClick={() => nav.push("wallet", { id: selected.id })}
                  className="shrink-0 text-[12px] font-medium text-ink-2 hover:text-ink"
                >
                  {tr("Все")} →
                </button>
              </div>

              {walletTxs.length > 0 ? (
                <div className="divide-y divide-line">
                  {walletTxs.map((tx) => (
                    <TxRow key={tx.id} tx={tx} ctx={ctx} onOpen={(t) => nav.sheet("tx", { id: t.id })} />
                  ))}
                </div>
              ) : (
                <div className="px-4 py-10 text-center">
                  <div className="text-[13px] text-ink-3">{tr("По этому счёту пока нет операций.")}</div>
                  <button
                    type="button"
                    onClick={() => nav.sheet("composer", { kind: "expense", walletId: selected.id })}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-[10px] bg-surface-2 px-3 py-1.5 text-[12.5px] font-medium text-ink hover:bg-surface-press"
                  >
                    <Plus size={14} />
                    <span>{tr("Записать операцию")}</span>
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
