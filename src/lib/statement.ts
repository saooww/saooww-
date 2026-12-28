import type { Transaction, Wallet } from "../store/types";
import { uid } from "./id";
import { dayOf, parseDay, toDayKey } from "./dates";
import { walletEffects } from "./finance";
import { parseBalance } from "./money";

export type StatementColumns = { date: number; description: number; amount: number; balance: number; currency: number };
export type StatementTable = { header: string[]; rows: string[][] };
export const statementSize = 2 * 1024 * 1024;

// One rectangular, UTF-8 table. Keep quoted delimiters and escaped quotes,
// including CRLF inside a field. Reject ragged rows rather than shifting money.
export function readStatement(text: string): StatementTable | null {
  const csv = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!csv || csv.length > statementSize || /[\u0000\uFFFD]/.test(csv)) return null;
  const header = csv.split("\n", 1)[0].replace(/"(?:[^"]|"")*"/g, "");
  const delimiter = [";", "\t", ","].find(c => header.split(c).length >= 3);
  if (!delimiter) return null;
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false, closed = false;
  for (let i = 0; i <= csv.length; i++) {
    const ch = csv[i] ?? "\n";
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (csv[i + 1] === '"') { cell += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (ch === delimiter || ch === "\n") {
      row.push(cell.trim());
      cell = "";
      closed = false;
      if (row.length > 64) return null;
      if (ch === "\n") {
        if (row.length !== 1 || row[0]) {
          if (rows.length >= 10001 || (rows.length && row.length !== rows[0].length)) return null;
          rows.push(row);
        }
        row = [];
      }
    } else if (ch === '"' && !cell && !closed) quoted = true;
    else if (closed || ch === '"') return null;
    else cell += ch;
    if (cell.length > 4096) return null;
  }
  if (quoted || rows.length < 2 || rows[0].some(h => !h || h.length > 120)) return null;
  return { header: rows[0], rows: rows.slice(1) };
}

export function suggestColumns(header: string[]): StatementColumns {
  const find = (regex: RegExp) => header.findIndex(h => regex.test(h));
  return {
    date: find(/^(дата|date|booking date)/i),
    description: find(/^(описание|назначение|комментарий|операция|description|payee|merchant|details)/i),
    amount: find(/^(сумма|amount|signed amount)/i),
    balance: find(/^(баланс|остаток|конечный остаток|balance|closing balance)/i),
    currency: find(/^(валюта|currency)/i)
  };
}

function statementDate(raw: string) {
  const key = raw.replace(/[ T](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/, "")
    .replace(/^(\d{2})\.(\d{2})\.(\d{4})$/, "$3-$2-$1");
  return /^\d{4}-\d{2}-\d{2}$/.test(key) && toDayKey(parseDay(key)) === key ? key : null;
}

function safeAdd(a: number, b: number) {
  const n = a + b;
  if (!Number.isSafeInteger(n)) throw new RangeError();
  return n;
}

/** Pure reconciliation. A match is a candidate, never authority to mutate the ledger. */
export function reconcileStatement(table: StatementTable, c: StatementColumns, wallet: Wallet, transactions: Transaction[], newestFirst: boolean) {
  const used = Object.values(c).filter(i => i !== -1);
  if (c.date < 0 || c.description < 0 || c.amount < 0 || used.some(i => !table.header[i]) || used.length !== new Set(used).size) return { error: "columns" } as const;
  try {
    let income = 0, expense = 0;
    const records = table.rows.map((row, i) => {
      const date = statementDate(row[c.date]);
      const amount = parseBalance(row[c.amount]);
      const description = row[c.description];
      const currency = row[c.currency]?.toUpperCase();
      if (!date || !description || !amount || (c.currency !== -1 && currency !== wallet.currency)) return null;
      if (c.balance !== -1 && row[c.balance] && parseBalance(row[c.balance]) === null) return null;
      if (amount > 0) income = safeAdd(income, amount);
      else expense = safeAdd(expense, -amount);
      const time = row[c.date].match(/[ T](\d\d:\d\d)/)?.[1];
      return { date, timestamp: time ? date + "T" + time : date, description, amount, index: i + 2 };
    });
    const invalid = records.indexOf(null);
    if (invalid >= 0) return { error: "row", row: invalid + 2 } as const;
    const valid = records.filter(r => r !== null);
    if (newestFirst) valid.reverse();
    valid.sort((a,b) => a.date.localeCompare(b.date));
    const last = valid[valid.length - 1];
    const closing = c.balance === -1 ? "" : table.rows[last.index - 2][c.balance];
    const statement = closing ? parseBalance(closing) : null;
    if (c.balance !== -1 && statement === null) return { error: "row", row: last.index } as const;

    // Use the wallet's native currency and all actual movements through the
    // statement's last day. A split receipt is one bank operation.
    let actual = wallet.openingBalance;
    const deposits = new Map<string, { day: string; value: number }>();
    for (const tx of transactions) {
      const day = dayOf(tx.date);
      if (day > last.date) continue;
      for (const [id, delta] of walletEffects(tx)) {
        if (id !== wallet.id) continue;
        actual = safeAdd(actual, delta);
        const key = day + (tx.splitId ? ":split:" + tx.splitId : ":tx:" + tx.id);
        deposits.set(key, { day, value: safeAdd(deposits.get(key)?.value ?? 0, delta) });
      }
    }
    const available = new Map<string, number>();
    for (const {day, value} of deposits.values()) {
      const key = day + ":" + value;
      available.set(key, (available.get(key) ?? 0) + 1);
    }
    // A second same-day amount can be a different merchant or an alternate
    // description of the same charge. Exclude both from bulk recording.
    const counts = new Map<string, number>();
    for (const r of valid) {
      const key = r.date + ":" + r.amount;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const seen = new Set<string>();
    const rows = valid.map(r => {
      const key = r.date + ":" + r.amount;
      const signature = key + ":" + r.description.toLowerCase().replace(/\s+/g," ");
      const duplicate = seen.has(signature);
      seen.add(signature);
      const matches = available.get(key) ?? 0;
      if (matches > 0) available.set(key, matches - 1);
      const ambiguous = counts.get(key)! > 1 || /перевод|transfer|перечисл|снятие наличных|cash withdrawal/i.test(r.description);
      return { ...r, duplicate, ambiguous, matched: matches > 0 };
    });
    const currencySkipped = c.currency === -1 && suggestColumns(table.header).currency !== -1;
    return { rows, income, expense, until: last.date, statement, actual, currencySkipped,
      difference: statement === null ? null : safeAdd(statement, -actual),
      matched: rows.filter(r => r.matched).length,
      duplicates: rows.filter(r => r.duplicate).length };
  } catch (e) {
    if (e instanceof RangeError) return { error: "overflow" } as const;
    throw e;
  }
}

type CheckedStatement = Extract<ReturnType<typeof reconcileStatement>, {rows: unknown[]}>;
type CheckedRow = CheckedStatement["rows"][number];

export function selectableRow(r: CheckedRow, today: string): boolean {
  return !r.matched && !r.duplicate && !r.ambiguous && r.date <= today;
}

/** Never silently skip a row the user expected to import. */
export function previewSelection(result: CheckedStatement, selected: ReadonlySet<number>, today: string) {
  if (!selected.size || result.currencySkipped) return null;
  const rows = result.rows.filter(r => selected.has(r.index));
  if (rows.length !== selected.size || rows.some(r => !selectableRow(r, today))) return null;
  try {
    let balance = result.actual;
    for (const r of rows) balance = safeAdd(balance, r.amount);
    const difference = result.statement === null ? null : safeAdd(result.statement, -balance);
    return {rows, balance, difference};
  } catch { return null; }
}

/** Reconcile again at confirmation. Return a new ledger or reject the entire batch. */
export function stageStatement(table: StatementTable, c: StatementColumns, wallet: Wallet,
  transactions: Transaction[], newestFirst: boolean, selected: ReadonlySet<number>, now: string) {
  if (wallet.archived || !wallet.id) return null;
  const result = reconcileStatement(table, c, wallet, transactions, newestFirst);
  if (result.error) return null;
  const selection = previewSelection(result, selected, dayOf(now));
  if (!selection) return null;
  const incoming = selection.rows.reverse().map((r): Transaction => ({
    id: uid("t-"), kind: r.amount < 0 ? "expense" : "income", amount: Math.abs(r.amount),
    walletId: wallet.id, date: r.timestamp, createdAt: now, tags: ["CSV"], note: r.description
  }));
  const next = [...incoming, ...transactions];
  // Check in the same order used by computeBalances, including later movements.
  let balance = wallet.openingBalance;
  for (const tx of next) {
    for (const [id, delta] of walletEffects(tx)) {
      if (id === wallet.id) balance += delta;
      if (!Number.isSafeInteger(balance)) return null;
    }
  }
  return next;
}
