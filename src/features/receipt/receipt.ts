import { dayOf, parseDay, toDayKey } from "../../lib/dates";
import { parseBalance, type Minor } from "../../lib/money";
import type { Category, Transaction } from "../../store/types";

export const TEXT_LIMIT = 12_000;
export interface Receipt {
  amount: Minor | null;
  day: string;
  merchant: string;
  currency: string;
  isReturn: boolean;
}

export function validReceiptDay(day: string) {
  return /^(19|20)\d{2}-\d{2}-\d{2}$/.test(day) && toDayKey(parseDay(day)) === day;
}

function readDay(text: string) {
  const days = new Set<string>();
  for (const match of text.matchAll(/\b(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2}))\b/g)) {
    const [, year, month, day, d, m, y] = match;
    const key = year ? [year, month, day] : [y.padStart(4, "20"), m.padStart(2, "0"), d.padStart(2, "0")];
    days.add(key.join("-"));
  }
  const [day] = days;
  return days.size === 1 && validReceiptDay(day) ? day : "";
}

const totalLabel = /^(?:(?:всего|итого?|сумма)\s+)?(?:к\s*оплате|итого?|всего|сумма(?:\s+чека)?|(?:grand\s+)?total(?:\s+due)?|amount\s+due)(?=$|[\s:₽=€$*.-])/i;
const units: Record<string, string> = {
  "₽":"RUB", "РУБ":"RUB", "Р":"RUB", RUB:"RUB", "€":"EUR", EUR:"EUR", "$":"USD", USD:"USD",
  GBP:"GBP", "£":"GBP", "₸":"KZT", KZT:"KZT", BYN:"BYN", CNY:"CNY", JPY:"JPY", "₺":"TRY", TRY:"TRY",
  AED:"AED", GEL:"GEL", "₾":"GEL", AMD:"AMD", "֏":"AMD", INR:"INR", "₹":"INR", BRL:"BRL", "R$":"BRL"
};

function totalValue(line: string) {
  const parts = line.match(/^(?:([^\d\s.,]+)\.?\s*)?(\d[\d\s.,]*)(?:\s*([^\d\s.,]+)\.?)?$/);
  if (!parts || (parts[1] && parts[3])) return;
  const unit = (parts[1] || parts[3] || "").toUpperCase();
  const currency = units[unit];
  if (unit && !currency) return;
  const amount = parseBalance(parts[2]);
  if (amount && amount > 0) return { amount, currency };
}

// Never substitute a subtotal, tax, line item or change for the actual total.
export function parseReceipt(raw: string): Receipt {
  const lines = raw.slice(0, TEXT_LIMIT).split(/[\r\n]+/).map(line => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  const text = lines.join("\n");
  const isReturn = /возврат\s*(?:прихода|товара|покупки|средств|$)|^\s*(?:refund|return)\b/im.test(text);
  const totals = new Set<Minor>();
  const currencies = new Set<string>();
  for (const [i, line] of lines.entries()) {
    if (!totalLabel.test(line)) continue;
    const value = line.replace(totalLabel, "").replace(/^[\s:=*]+/, "") || lines[i+1];
    const total = value && totalValue(value);
    if (!total) continue;
    totals.add(total.amount);
    if (total.currency) currencies.add(total.currency);
  }
  const merchant = lines.slice(0, 5).find(line =>
    /\p{L}{3}/u.test(line) && line.length <= 90 && !totalLabel.test(line)
    && !/(?:касс|фискал|чек|дата|смена|время|продажа|приход|возврат|ндс|инн|тел[.: ]|https?:|@|[0-9]{5}|[0-9][.,][0-9]{2}|receipt|subtotal|refund|tax\b)/i.test(line));
  return {
    amount: !isReturn && totals.size === 1 && currencies.size <= 1 ? [...totals][0] : null,
    currency: currencies.size === 1 ? [...currencies][0] : "",
    // Vision may read the first Cyrillic П as Л in this specific word.
    // Only fix an exact brand match in the editable draft, never the source.
    day: readDay(text), merchant: merchant?.replace(/^лят[её]рочка$/i, "Пятёрочка") || "", isReturn
  };
}

const guesses: [RegExp, string][] = [
  [/пят[её]рочка|магнит|перекр[её]сток|вкусвилл|супермаркет|продукты|ашан|лента|дикси|grocery/i, "c-groceries"],
  [/кафе|ресторан|кофе|пицц|coffee|cafe|pizza/i, "c-cafe"],
  [/аптек|pharmacy/i, "c-health"],
  [/азс|лукойл|газпромнефть/i, "c-car"],
  [/такси|taxi/i, "c-taxi"],
  [/ozon|wildberries|озон/i, "c-shopping"]
];
export function suggestReceiptCategory(merchant: string, categories: Category[], transactions: Transaction[]) {
  const name = merchant.trim().toLowerCase();
  if (!name) return "";
  const available = new Set(categories.filter(c => !c.archived && c.kind === "expense").map(c => c.id));
  let recent: Transaction | undefined;
  for (const tx of transactions) {
    if (tx.kind === "expense" && !tx.splitId && tx.categoryId && available.has(tx.categoryId)
      && tx.note?.trim().toLowerCase() === name && (!recent || tx.date > recent.date)) recent = tx;
  }
  return recent?.categoryId || guesses.find(([match, id]) => available.has(id) && match.test(name))?.[1] || "";
}

export function duplicateReceipt(transactions: Transaction[], wallet: string, day: string, amount: Minor | null) {
  if (!wallet || !amount || !day) return;
  const splits = new Map<string, { first: Transaction; sum: number }>();
  for (const tx of transactions) {
    if (tx.kind !== "expense" || tx.walletId !== wallet || dayOf(tx.date) !== day) continue;
    if (!tx.splitId) {
      if (tx.amount === amount) return tx;
      continue;
    }
    const group = splits.get(tx.splitId) || { first: tx, sum: 0 };
    group.sum += tx.amount;
    splits.set(tx.splitId, group);
  }
  for (const group of splits.values()) if (group.sum === amount) return group.first;
}
