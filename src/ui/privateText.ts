import { CURRENCIES } from "../lib/money";
import { useData } from "../store/store";

// A task title, an old debt reminder or a note can contain an amount as
// plain text. Mask only numbers with a currency, preserving dates and times.
const currencies = [...new Set(CURRENCIES.flatMap(({ symbol, code }) => [symbol, code]))]
  .map((s) => s.replace(/\$/g, "\\$"))
  .join("|");
const number = String.raw`(?:\d{1,3}(?:[ \u00a0\u202f,.]\d{3}){1,6}|\d{1,20})(?:[,.]\d{1,2})?`;
const unit = String.raw`(?:${currencies}|руб(?:\.|лей|ля|ль)?)`;
const amount = new RegExp(String.raw`[+−-]?(?:${number}[ \u00a0\u202f]*${unit}(?!\p{L})|${unit}[ \u00a0\u202f]*${number})`, "giu");

export const maskMoneyText = (text: string) => text.replace(amount, "••••••");
const unchanged = (text: string) => text;

/** Display-only. Never pass the result to editors or save it in the ledger. */
export function usePrivateText() {
  const hidden = useData((s) => s.settings.hideAmounts);
  return hidden ? maskMoneyText : unchanged;
}
