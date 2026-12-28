import type { DayKey } from "../../lib/dates";
import { parseBalance } from "../../lib/money";
import { parseTask } from "../../lib/quickParse";

/** Deliberately narrow syntax: one selected line, one amount and one date.
 * The existing date parser handles local calendar words and year rollover. */
export function paymentFromLine(selection: string, today: DayKey, base: string) {
  const line = selection.trim();
  if (line.length > 140 || /[\r\n]/.test(line)) return;
  const m = line.match(/^([^\d,;₽$€£¥]{1,60}?)\s+(\d[\d \u00a0\u202f]*(?:[.,]\d{1,2})?)\s*(₽|руб\.?|[a-z]{3})?\s*[,;]\s*(.+)$/iu);
  if (!m || !/\p{L}$/u.test(m[1].trim())) return;
  const amount = parseBalance(m[2]);
  if (!amount || amount <= 0) return;
  const date = parseTask(m[4], today);
  if (!date.due || date.title || date.tokens.length !== 1 || date.tokens[0].kind !== "date") return;
  const currency = !m[3] ? base : /^(₽|руб)/iu.test(m[3]) ? "RUB" : m[3].toUpperCase();
  return { title: m[1].trim(), amount, currency, date: date.due };
}
