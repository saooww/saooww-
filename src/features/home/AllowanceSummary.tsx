import { tr } from "../../i18n/i18n";
import { formatDate } from "../../lib/dates";
import { formatPercent } from "../../lib/money";
import { toBase } from "../../lib/finance";
import { spendableBalance, spendingBalances, spendingWallets } from "../../lib/analytics";
import type { SafeToSpend } from "../../lib/safeToSpend";
import { Money } from "../../ui/Money";
import { ChevronDown, Clock, TriangleAlert, WalletCards } from "../../ui/glyphs";
import { useAppData, useBalances, useToday } from "../../store/hooks";
import "./allowance.css";

export function AllowanceSummary({ limit: s, conservative, accountsOpen, showAccounts, children }: { showAccounts:boolean; children:React.ReactNode; accountsOpen?:boolean; limit: SafeToSpend; conservative: SafeToSpend | null }) {
  const data = useAppData();
  const balances = spendingBalances(data, useBalances(), useToday());
  const { baseCurrency: base, hideAmounts: hidden } = data.settings;
  const over = s.today < 0;
  const ratio = s.allowance ? Math.max(0, s.today / s.allowance) : 0;
  const tone = hidden ? "var(--ink-2)" : over || s.shortfall ? "var(--negative)" : ratio <= .2 ? "var(--warning)" : "#9cf3f4";
  const accounts = spendingWallets(data);
  return (
    <>
      <div className="allowance-hero on-dark">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-subhead font-medium text-ink-2">{hidden ? tr("Можно потратить сегодня") : over ? tr("Сегодня сверх нормы") : s.today ? tr("Ещё можно потратить сегодня") : tr("На сегодня лимит исчерпан")}</p>
            <Money value={Math.abs(s.today)} currency={base} variant="hero" tone={over && !hidden ? "negative" : "default"} className="allowance-figure" />
          </div>
          {!hidden && s.allowance > 0 && (
            <div className="allowance-dial" style={{ color:tone }} aria-label={tr("Осталось {0} дневного лимита", formatPercent(ratio))} role="img">
              <svg aria-hidden="true" viewBox="0 0 80 80" fill="none" strokeWidth="6">
                <circle cx="40" cy="40" r="35" stroke="#ffffff33" />
                {ratio > 0 && <circle cx="40" cy="40" r="35" pathLength="100" stroke="currentColor" strokeDasharray={String(100 * ratio) + " 100"} strokeLinecap="round" transform="rotate(-90 40 40)" />}
              </svg>
              <span className="num font-semibold">{formatPercent(ratio)}</span>
            </div>
          )}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
          <div><p className="text-footnote text-ink-2">{tr("Обычные траты")}</p><Money value={s.spentToday} currency={base} className="text-body font-semibold" /></div>
          <div><p className="text-footnote text-ink-2">{tr("Лимит на день")}</p><Money value={s.allowance} currency={base} className="text-body font-semibold" /></div>
        </div>
        {!hidden && s.shortfall && <p className="mt-3 flex items-start gap-2 text-subhead text-warning">
          <TriangleAlert className="shrink-0" size={18} />
          <span>{tr("{0} на платежи не хватит", formatDate(s.shortfall.day))} <Money value={s.shortfall.amount} currency={base} />.</span>
        </p>}
      </div>
      {children}
      {hidden || !showAccounts ? null : (
        <>
          <details className="allowance-fold" open={accountsOpen}>
            <summary><WalletCards size={19} /><span>{tr("На расходных счетах")}</span><Money value={spendableBalance(data, balances).total} currency={base} /><ChevronDown size={16} /></summary>
            {accounts.map(w => {
              const amount = balances[w.id] ?? 0;
              const converted = toBase(amount, w.currency, data.settings);
              return <div key={w.id} className="flex min-h-12 items-center gap-2 py-1 text-subhead">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-ink-3" aria-hidden="true" />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{w.name}</span>
                <span className="max-w-[52%] text-right">
                  {converted !== null && <Money value={converted} currency={base} tone={converted < 0 ? "negative" : "default"} className="block font-medium" />}
                  {w.currency !== base && <Money value={amount} currency={w.currency} className="block text-caption text-ink-2" />}
                </span>
              </div>;
            })}
            <p className="mb-3 mt-2 text-footnote text-ink-2">{tr("Сбережения, инвестиции и счета вне общего баланса сюда не входят.")}</p>
          </details>
          {conservative && <details className="allowance-fold">
            <summary><Clock size={19} /><span>{tr("Если поступления задержатся")}</span><ChevronDown size={16} /></summary>
            <p className="text-footnote text-ink-2">{tr("Проверяем расходы и платежи до конца месяца без ожидаемых доходов и входящих переводов.")}</p>
            <div className="flow-pair"><span>{tr("Ожидается до конца месяца")}</span><Money value={s.expected} currency={base} /></div>
            <div className="flow-pair"><span>{tr("Остаток на сегодня")}</span><Money value={conservative.today} currency={base} tone={conservative.today < 0 ? "negative" : "default"} /></div>
            {conservative.shortfall && <p className="mb-3 text-footnote text-warning">{tr("{0} на платежи не хватит", formatDate(conservative.shortfall.day))} <Money value={conservative.shortfall.amount} currency={base} />.</p>}
          </details>}
          {!!s.overdueIncome && <p className="my-3 text-footnote text-warning">{tr("Просроченный доход исключён из лимита")} · <Money value={s.overdueIncome} currency={base} /></p>}
        </>
      )}
    </>
  );
}
