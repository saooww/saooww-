import { useMemo, useRef, useState } from "react";
import { tr } from "../../i18n/i18n";
import { formatDate, nowISO } from "../../lib/dates";
import { activeWallets } from "../../lib/finance";
import { previewSelection, selectableRow, stageStatement, readStatement, reconcileStatement, statementSize, suggestColumns, type StatementColumns, type StatementTable } from "../../lib/statement";
import { pickData, useData } from "../../store/store";
import { BackupActionError } from "./restore";
import type { AppData } from "../../store/types";
import { nav, useUI } from "../../store/ui";
import { ListChecks } from "../../ui/glyphs";
import { formatMoney } from "../../lib/money";
import { Button, FormRow, Group, Row, Segmented, inputCls } from "../../ui/primitives";

const labels = {
  date: tr("Дата"), description: tr("Описание"), amount: tr("Сумма"),
  balance: tr("Остаток"), currency: tr("Валюта")
};

type SaveProps = {
  busy: boolean;
  commit: (prepare: () => AppData, done: () => void) => void;
};

/** Discard all file contents when the user hides balances or leaves this screen. */
export function StatementCheck(props: SaveProps) {
  const hidden = useData(s => s.settings.hideAmounts);
  const visible = useUI(s => s.stacks[s.tab].slice(-1)[0]?.name === "data");
  if (!visible) return null;
  if (hidden) return <Group><Row icon={ListChecks} title={tr("Проверка выписки")} subtitle={tr("Суммы скрыты")} /></Group>;
  return <StatementFile {...props} />;
}

function StatementFile(props: SaveProps) {
  const input = useRef<HTMLInputElement>(null);
  const [table, setTable] = useState<StatementTable | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  async function load(file?: File) {
    if (!file || loading) return;
    setLoading(true);
    setTable(null);
    setError(false);
    try {
      const parsed = file.size <= statementSize && readStatement(await file.text());
      if (parsed) setTable(parsed);
      else setError(true);
    } catch { setError(true); }
    finally { setLoading(false); }
  }
  return (
    <Group footer={tr("CSV до 2 МБ в UTF-8. Укажите дату, описание и сумму со знаком в валюте счёта. Сверка не меняет операции.")}>
      <Row icon={ListChecks} title={tr("Проверка выписки")} subtitle={loading ? tr("Загружаем…") : "CSV · UTF-8"}
        ariaLabel={tr("Проверка выписки")} onClick={loading || props.busy ? undefined : () => input.current?.click()} chevron />
      <input ref={input} type="file" accept=".csv,text/csv" className="hidden"
        onChange={event => { void load(event.target.files?.[0]); event.target.value = ""; }} />
      {error && <p role="alert" className="px-4 py-3 text-footnote text-warning">{tr("Не удалось прочитать файл")}</p>}
      {table && <Preview {...props} table={table} close={() => setTable(null)} />}
    </Group>
  );
}

function Preview({table, close, busy, commit}: SaveProps & {table: StatementTable; close: () => void}) {
  const wallets = activeWallets(useData(s => s.wallets));
  const transactions = useData(s => s.transactions);
  const [walletId, setWallet] = useState(wallets.length === 1 ? wallets[0].id : "");
  const wallet = wallets.find(w => w.id === walletId);
  const [columns, setColumns] = useState(() => suggestColumns(table.header));
  const [order, setOrder] = useState<"old" | "new">("old");
  const [count, setCount] = useState(10);
  const result = useMemo(() => wallet && reconcileStatement(table, columns, wallet, transactions, order === "new"),
    [table, columns, wallet, transactions, order]);
  const today = useUI(s => s.today);
  const [picked, setPicked] = useState<{source: typeof result; ids: Set<number>}>();
  const selected = picked && picked.source === result ? picked.ids : new Set<number>();
  const preview = result && !result.error ? previewSelection(result, selected, today) : null;

  function confirm() {
    if (!wallet || !preview || busy) return;
    nav.sheet("confirm", {
      title: tr("Добавить операции из CSV?"),
      message: tr("Счёт «{0}» · {1}. Выбрано строк — {2}. Запишем доходы и расходы без категорий с меткой CSV. Сначала сохраним локальную копию.", wallet.name, wallet.currency, selected.size),
      confirmLabel: tr("Добавить"),
      destructive: false,
      onConfirm: () => commit(() => {
        const state = useData.getState();
        const current = state.wallets.find(w => w.id === wallet.id);
        const next = current === wallet && state.transactions === transactions && !state.settings.hideAmounts &&
          stageStatement(table, columns, wallet, transactions, order === "new", selected, nowISO());
        if (!next) throw new BackupActionError(tr("Проверьте выбранные строки ещё раз."));
        return {...pickData(state), transactions: next};
      }, close)
    });
  }

  const select = inputCls + " h-11 truncate text-right";
  // Keep the cents visible during reconciliation even with rounded display preferences.
  const amount = (value: number, signed = false) => <span className="num text-right [overflow-wrap:anywhere]">
    {formatMoney(value, { currency: wallet?.currency, kopecks: "always", sign: signed ? "always" : "auto" })}
  </span>;
  return (
    <div className="pb-3">
      <FormRow label={tr("Кошелёк")}>
        <select className={select} aria-label={tr("Кошелёк")} value={walletId} onChange={e => setWallet(e.target.value)}>
          <option value="" disabled>{wallets.length ? "—" : tr("Сначала добавьте кошелёк")}</option>
          {wallets.map(w => <option key={w.id} value={w.id}>{w.name} · {w.currency}</option>)}
        </select>
      </FormRow>
      {(Object.keys(labels) as Array<keyof StatementColumns>).map(key => (
        <FormRow key={key} label={labels[key]}>
          <select className={select} aria-label={labels[key]} value={columns[key]} onChange={e => setColumns({...columns,[key]:Number(e.target.value)})}>
            <option value={-1}>{key === "balance" || key === "currency" ? tr("Нет") : "—"}</option>
            {table.header.map((heading,i) => <option value={i} key={i}>{i+1} · {heading}</option>)}
          </select>
        </FormRow>
      ))}
      <div className="px-4">
        {columns.balance !== -1 && <Segmented size="sm" value={order} onChange={setOrder}
          options={[{value:"old", label: tr("Сначала старые")},{value:"new", label: tr("Сначала новые")}]} />}
        {result?.error && <p role="alert" className="py-3 text-footnote text-warning">
          {result.error === "row" ? tr("Строка {0}. Проверьте дату, описание, валюту и суммы.", result.row)
            : result.error === "columns" ? tr("Выберите разные столбцы") : tr("Не удалось прочитать файл")}
        </p>}
        {result && !result.error && (
          <section aria-label={tr("Проверка выписки")} className="mt-3 text-footnote">
            <div className="tile space-y-2 rounded-2xl p-3">
              <div className="font-semibold">{tr("Остаток · {0}", formatDate(result.until,{year:"always"}))}</div>
              <div className="flex flex-wrap justify-between gap-1"><span>Ardessa</span>{amount(result.actual)}</div>
              {result.statement !== null && <div className="flex flex-wrap justify-between gap-1"><span>CSV</span>{amount(result.statement)}</div>}
              {result.difference !== null && <div className={"flex flex-wrap justify-between gap-1 border-t border-line pt-2 font-semibold " + (result.difference ? "text-warning" : "text-positive")}>
                <span>CSV − Ardessa</span>{amount(result.difference)}
              </div>}
              <div className="flex flex-wrap gap-3 border-t border-line pt-2"><span>+ {amount(result.income)}</span><span>− {amount(result.expense)}</span></div>
            </div>
            <p className="mt-3 font-semibold">{tr("Совпадения по дате и сумме")} · {result.matched} / {result.rows.length}</p>
            <p className="mt-1 text-ink-2">{tr("Возможные повторы в CSV")} · {result.duplicates}</p>
            <p className="mt-3 text-ink-2">
              {result.currencySkipped ? tr("Укажите столбец валюты для импорта.") :
                tr("Отметьте только доходы и расходы в {0}. Переводы между своими счетами добавляйте вручную.", wallet?.currency ?? "")}
            </p>
            <ul className="mt-2">
              {result.rows.slice(0, count).map(r => {
                const eligible = !result.currencySkipped && selectableRow(r, today);
                return (
                  <li key={r.index} className="border-t border-line">
                    <label className="flex min-h-12 items-center gap-3 py-2">
                      {eligible && <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--accent)]"
                        checked={selected.has(r.index)} disabled={busy} onChange={event => {
                          const ids = new Set(selected);
                          if (event.target.checked) ids.add(r.index);
                          else ids.delete(r.index);
                          setPicked({source:result, ids});
                        }} />}
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline justify-between gap-1">
                          <span className="font-medium [overflow-wrap:anywhere]">{r.description}</span>
                          {amount(r.amount, true)}
                        </span>
                        <span className="text-caption text-ink-2">#{r.index} · {formatDate(r.date)}
                          {r.matched && " · Ardessa ✓"}{r.duplicate && <span className="text-warning"> · {tr("Повтор")}</span>}
                          {!eligible && !r.matched && !r.duplicate && " · " + tr("Только сверка")}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {count < result.rows.length && <Button variant="secondary" block onClick={() => setCount(count + 25)}>{tr("Показать ещё")}</Button>}
            {preview && <div className="tile mt-3 space-y-2 rounded-2xl p-3">
              <div className="flex flex-wrap justify-between gap-1 font-semibold">
                <span>{tr("Остаток после импорта")}</span>{amount(preview.balance)}
              </div>
              {preview.difference !== null && <div className={"flex flex-wrap justify-between gap-1 " + (preview.difference ? "text-warning" : "text-positive")}>
                <span>CSV − Ardessa</span>{amount(preview.difference)}
              </div>}
              <Button block disabled={busy} onClick={confirm}>{tr("Добавить выбранные")} · {selected.size}</Button>
            </div>}
            {!preview && selected.size > 0 && <p role="alert" className="py-2 text-warning">{tr("Проверьте выбранные строки ещё раз.")}</p>}
          </section>
        )}
        <Button className="mt-3" variant="secondary" block disabled={busy} onClick={close}>{tr("Закрыть")}</Button>
      </div>
    </div>
  );
}
