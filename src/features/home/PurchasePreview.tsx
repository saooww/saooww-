import { useMemo, useState } from "react";
import { tr } from "../../i18n/i18n";
import { formatDate, monthTitle } from "../../lib/dates";
import { activeWallets, rateOf } from "../../lib/finance";
import { amountToInput, parseBalance } from "../../lib/money";
import { previewPurchase } from "../../lib/purchase";
import { useAppData, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav, useUI } from "../../store/ui";
import { Money } from "../../ui/Money";
import { ChevronDown, ShoppingBag } from "../../ui/glyphs";
import { purchaseSteps } from "./allowanceDays";
import { Button, inputCls } from "../../ui/primitives";

export function PurchasePreview({remaining}:{remaining:number}) {
  const [open, setOpen] = useState(false);
  const hidden = useData(s => s.settings.hideAmounts);
  if (hidden) return null;
  return (
    <section className="try-purchase my-4 px-4" aria-label={tr("Если купить сейчас")}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)}
        className="flex min-h-[52px] w-full items-center gap-3 text-left text-body font-semibold">
        <ShoppingBag size={20} className="flow-blue shrink-0" />
        <span className="flex-1">{tr("Если купить сейчас")}</span>
        <ChevronDown size={17} className={open ? "rotate-180" : ""} />
      </button>
      {open && <PreviewForm remaining={remaining}/>}
    </section>
  );
}

function PreviewForm({remaining}:{remaining:number}) {
  const data = useAppData();
  const today = useToday();
  const index = useUI(s => s.homeCardIndex);
  const wallets = activeWallets(data.wallets);
  const current = wallets[index - (wallets.length > 1 ? 1 : 0)];
  const [walletId, setWallet] = useState(current?.id ?? data.settings.defaultWalletId);
  const [input, setInput] = useState("");
  const wallet = wallets.find(w => w.id === walletId) ?? wallets[0];
  const base = data.settings.baseCurrency;
  const amount = parseBalance(input);
  const result = useMemo(() => wallet && amount && amount > 0
    ? previewPurchase(data, today, wallet.id, amount) : null, [data, today, wallet, amount]);
  if (!wallet) return null;
  const preset = purchaseSteps(remaining, wallet.currency, data.settings);
  const { before, after, goal } = result ?? {};
  const invalid = !!input.trim() && !result;
  return (
    <div className="pb-4">
      <p className="mb-3 text-footnote text-ink-2">{tr("Пробный расчёт. Покупка не сохранится.")}</p>
      <label className="flex min-h-11 items-center gap-3 text-subhead">{tr("Счёт")}
        <select className={inputCls + " flex-1 truncate text-right"} aria-label={tr("Счёт")} value={wallet.id}
          onChange={e => {
            if (wallets.find(w => w.id === e.target.value)?.currency !== wallet.currency) setInput("");
            setWallet(e.target.value);
          }}>
          {wallets.map(w => <option value={w.id} key={w.id}>{w.name} · {w.currency}</option>)}
        </select>
      </label>
      <label className="flex min-h-11 items-center gap-2 text-subhead">{tr("Сумма")}
        <input aria-label={tr("Сумма")} value={input} inputMode="decimal" placeholder="0" autoComplete="off"
          className={inputCls + " num flex-1 text-right"} aria-invalid={invalid} onChange={e => setInput(e.target.value)} />
        <span className="text-ink-2">{wallet.currency}</span>
      </label>
      {preset.length > 0 && <div className="allowance-preset">
        {preset.map(value=><button type="button" key={value} aria-pressed={value===amount} onClick={()=>setInput(amountToInput(value))}>
          <Money value={value} currency={wallet.currency}/>
        </button>)}
      </div>}
      {rateOf(wallet.currency, data.settings) === null
        ? <p role="alert" className="text-footnote text-warning">{tr("Без {0} · уточните курс", wallet.currency)}</p>
        : invalid && <p role="alert" className="text-footnote text-negative">{tr("Введите сумму")}</p>}
      <div aria-live="polite">
        {result && before && after && <>
          {wallet.currency !== base && <div className="flow-pair"><span>{tr("В пересчёте на {0}", base)}</span><Money value={result.cost} currency={base} /></div>}
          {after.balances[wallet.id] < 0 && <p className="my-2 text-subhead font-medium text-negative">{tr("На выбранном счёте не хватит")} <Money value={-after.balances[wallet.id]} currency={wallet.currency} />.</p>}
          {after.available !== undefined && before.available !== after.available && <div className="allowance-outcome">
            <span>{after.available < 0 ? tr("Сегодня сверх нормы") : tr("Останется на сегодня")}</span>
            <Money value={Math.abs(after.available)} currency={base} tone={after.available < 0 ? "negative" : "default"}/>
          </div>}
          <table className="mt-2 w-full table-fixed text-right text-footnote [overflow-wrap:anywhere]">
            <thead className="text-caption text-ink-2"><tr>
              <th className="w-[36%]" /><th scope="col">{tr("До")}</th><th scope="col">{tr("После покупки")}</th>
            </tr></thead>
            <tbody>
              <Comparison label={tr("Счёт")} currency={wallet.currency} from={before.balances[wallet.id]} to={after.balances[wallet.id]} />
              {before.available !== undefined && after.available !== undefined &&
                <Comparison label={tr("Остаток на сегодня")} currency={base} from={before.available} to={after.available} />}
              <Comparison label={after.income ? tr("Минимум до поступления {0}", formatDate(after.income)) : tr("Минимум")}
                currency={base} from={before.minimum.value} to={after.minimum.value} />
              <Comparison label={tr("К {0}", formatDate(after.until, { long:true }))} currency={base} from={before.end} to={after.end} />
            </tbody>
          </table>
          {after.gap && <p className="mt-1 text-footnote text-warning">{tr("денег не хватит {0}", formatDate(after.gap.day))} · <Money value={-after.gap.value} currency={base} /></p>}
          {goal && <p className="mt-2 text-footnote">{goal.name} · {tr("при текущем темпе")}<br/>{monthTitle(goal.from,"always")} → {monthTitle(goal.to,"always")}</p>}
          {after.rate !== before.rate && <p className="mt-2 text-caption text-ink-2">{tr("Прогноз учитывает новый темп трат.")}</p>}
          {!!after.missing.length && <p className="mt-1 text-caption text-warning">{tr("Без {0} · уточните курс", after.missing.join(", "))}</p>}
        </>}
      </div>
      {result && !!amount && <Button className="mt-4" block variant="secondary"
        onClick={()=>{
          setInput("");
          nav.sheet("composer",{kind:"expense",amount,walletId:wallet.id});
        }}>{tr("Открыть форму расхода")}</Button>}
    </div>
  );
}

function Comparison({ label, currency, from, to }: { label: string; currency: string; from: number; to: number }) {
  return (
    <tr className="border-t border-[var(--line)]">
      <th scope="row" className="py-2 pr-1 text-left font-normal text-ink-2">{label}</th>
      <td className="px-1 text-ink-2"><Money value={from} currency={currency} className="!whitespace-normal" /></td>
      <td className="pl-1 font-semibold"><Money value={to} currency={currency} tone={to < 0 ? "negative" : "default"} className="!whitespace-normal" /></td>
    </tr>
  );
}
