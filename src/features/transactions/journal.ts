import type { Settings, Transaction, Wallet } from "../../store/types";
import { toBase } from "../../lib/finance";
import { CURRENCIES } from "../../lib/money";
import { amountQuery } from "../search/amount";

export type Source = "photo" | "split" | "recurring" | "planned" | "debt" | "goal" | "adjustment";

export function matchesSource(t: Transaction, source?: Source) {
  switch(source) {
    case "photo": return !!t.photos?.length;
    case "split": return !!t.splitId;
    case "recurring": return !!t.recurringId;
    case "planned": return !!t.planId;
    case "goal": return !!t.goalId;
    case "debt": return !!t.debtId;
    case "adjustment": return t.kind === "adjustment";
    default: return true;
  }
}

const normalize = (s: string) => s.toLowerCase().replace(/ё/g,"е").trim().replace(/\s+/g," ");

/** Compare integer amounts in the displayed account's own currency. Without
 * an account both sides of an FX transfer can be found. */
export function journalQuery(query: string, hidden: boolean) {
  const clean = normalize(query);
  const sign = clean.match(/^(>=|<=|>|<|=)/)?.[0];
  const rest = clean.slice(sign?.length ?? 0).trim();
  const amount = amountQuery(rest);
  const unit = rest.match(/[^\s\d.,]+$/u)?.[0].toUpperCase();
  const currencies = unit && CURRENCIES.filter(c => c.code === unit || c.symbol.toUpperCase() === unit ||
    (c.code === "RUB" && /^РУБ\.?$/.test(unit))).map(c=>c.code);
  function matches(value: number, currency: string) {
    if (amount === undefined || hidden || (currencies && !currencies.includes(currency))) return false;
    switch (sign) {
      case ">": return value > amount;
      case "<": return value < amount;
      case ">=": return value >= amount;
      case "<=": return value <= amount;
      default: return value === amount;
    }
  }
  const words = clean.split(" ");
  return {
    money: amount !== undefined && !hidden,
    matches,
    text: (parts: (string | undefined)[]) => {
      const field = normalize(parts.join(" "));
      return words.every(w => field.includes(w));
    }
  };
}

/** Sort the amount the user sees, converted into a single unit. Keep missing
 * conversions last in both directions instead of treating them as zero. */
export function sortByAmount(rows: Transaction[], wallets: Wallet[], settings: Settings, direction: 1 | -1, walletId?: string, detached?: (t:Transaction)=>string) {
  const currencies = new Map(wallets.map(w => [w.id, w.currency]));
  const amounts = new Map(rows.map(t => {
    const incoming = !!walletId && t.kind === "transfer" && t.toWalletId === walletId;
    const currency = currencies.get((incoming ? t.toWalletId : t.walletId) ?? "") ?? detached?.(t) ?? settings.baseCurrency;
    return [t.id, toBase(incoming ? t.toAmount ?? t.amount : t.amount, currency, settings)];
  }));
  return [...rows].sort((a,b) => {
    const x = amounts.get(a.id), y = amounts.get(b.id);
    return x == null ? y == null ? 0 : 1 : y == null ? -1 : direction * (x-y);
  });
}
