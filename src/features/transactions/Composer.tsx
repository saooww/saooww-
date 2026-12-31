import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import "../create/composer.css";
import { usePrivateText } from "../../ui/privateText";
import { ArrowRight, ChevronDown, ChevronRight, Plus, Split, X } from "../../ui/glyphs";
import { applyCalcKey, evaluate, formatExpression, hasOperator, type CalcKey } from "../../lib/calc";
import { cn } from "../../lib/cn";
import { dayOf, formatDate, formatDayHeading, nowISO, timeOf, todayKey, addDays } from "../../lib/dates";
import { safeToSpend } from "../../lib/safeToSpend";
import { activeWallets, crossAmount, totalWallets, toBase, walletEffects } from "../../lib/finance";
import { haptic } from "../../lib/haptics";
import { planLeft } from "../../lib/plans";
import { amountToInput, formatMoney, parseBalance, type Minor } from "../../lib/money";
import { anchorOf, freqLabel, nextAfter } from "../../lib/recurrence";
import { uid } from "../../lib/id";
import { walletKindInfo } from "../../store/catalog";
import { useAppData, useLedger, useToday, useBalances, useCategoryUsage } from "../../store/hooks";
import { useData } from "../../store/store";
import type { Category, Favorite, Frequency, ID, Transaction, Wallet } from "../../store/types";
import { photosSupported } from "../../store/photos";
import { PhotoStrip } from "./Photos";
import { nav, useUI } from "../../store/ui";
import { undoable } from "../../store/undo";
import { CardThumb } from "../../ui/cardFace";
import { Keypad } from "../../ui/Keypad";
import { Money } from "../../ui/Money";
import { ease, spring } from "../../ui/motion";
import { Button, Chip, FormRow, Group, IconButton, IconChip, Row, Segmented, Toggle, inputCls } from "../../ui/primitives";
import { NamedIcon } from "../../ui/icons";
import { Sheet, SheetAction, useSheet } from "../../ui/Sheet";
import { TagInput } from "../../ui/TagInput";
import { AmountDisplay } from "./AmountDisplay";
import { tr } from "../../i18n/i18n";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { DateMark, Facet } from "../../ui/Facet";
import { MoneyMark } from "../../ui/MoneyMark";

type FlowKind = "expense" | "income" | "transfer";
type View = "main" | "from" | "to" | "categories" | "details" | "split";

/** One extra category of a split receipt; whatever is left stays in the main category. */
interface Part {
  key: string;
  categoryId?: ID;
  buf: string;
}

export interface ComposerProps {
  kind?: FlowKind;
  walletId?: ID;
  toWalletId?: ID;
  categoryId?: ID;
  amount?: Minor;
  note?: string;
  editId?: ID;
  day?: string;
}

const KIND_ORDER: FlowKind[] = ["expense", "income", "transfer"];

/** Each kind has its own colour: the switch, the light behind the amount and the button follow it. */
const KIND_META: Record<FlowKind, { label: string; fill: string; on: string; tint: string; shadow?: string }> = {
  expense: { label: tr("Расход"), fill: "fill-accent", on: "text-[var(--accent-on)]", tint: "text-accent-ink", shadow: "inset 0 1px 0 rgba(255,255,255,0.22), 0 10px 24px -10px color-mix(in srgb, var(--accent) 70%, transparent)" },
  income: { label: tr("Доход"), fill: "fill-positive", on: "text-[var(--positive-on)]", tint: "text-positive", shadow: "inset 0 1px 0 rgba(255,255,255,0.22), 0 10px 24px -10px color-mix(in srgb, var(--positive) 70%, transparent)" },
  transfer: { label: tr("Перевод"), fill: "fill-transfer", on: "text-white", tint: "text-[var(--transfer)]", shadow: "inset 0 1px 0 rgba(255,255,255,0.22), 0 10px 24px -10px color-mix(in srgb, var(--transfer) 70%, transparent)" }
};


const KIND_TONE = { expense: "ruby", income: "mint", transfer: "indigo" } as const;
const SAVE_LABEL: Record<FlowKind, string> = { expense: tr("Добавить расход"), income: tr("Добавить доход"), transfer: tr("Перевести") };

export function ComposerSheet(props: ComposerProps) {
  const { close, depth, id: sheetId } = useSheet();
  const saved = useRef(false);
  const display = usePrivateText();
  const [query, setQuery] = useState("");
  const animated = useOpticalMotion();
  const wallets = useData((s) => s.wallets);
  const categories = useData((s) => s.categories);
  const favorites = useData((s) => s.favorites);
  const transactions = useData((s) => s.transactions);
  const settings = useData((s) => s.settings);
  const recurringList = useData((s) => s.recurring);
  const balances = useBalances();

  const editing: Transaction | undefined = useMemo(() => (props.editId ? transactions.find((t) => t.id === props.editId) : undefined), [props.editId, transactions]);
  const lockedKind = editing && !["income", "expense", "transfer"].includes(editing.kind) ? editing.kind : null;
  const live = activeWallets(wallets);
  const fallbackWallet = props.walletId ?? (settings.defaultWalletId && live.some((w) => w.id === settings.defaultWalletId) ? settings.defaultWalletId : live[0]?.id);

  const [kind, setKind] = useState<FlowKind>((editing && !lockedKind ? (editing.kind as FlowKind) : props.kind) ?? "expense");
  const [buf, setBuf] = useState(amountToInput(editing?.amount ?? props.amount ?? 0));
  const [toBuf, setToBuf] = useState(amountToInput(editing?.toAmount ?? 0));
  const [field, setField] = useState<"amount" | "to">("amount");
  const [walletId, setWalletId] = useState<ID | undefined>(editing ? editing.walletId : fallbackWallet);
  const explicitWallet = useRef(Boolean(editing || props.walletId));
  const [toWalletId, setToWalletId] = useState<ID | undefined>(editing?.toWalletId ?? props.toWalletId ?? live.find((w) => w.id !== (editing?.walletId ?? fallbackWallet))?.id);
  const [categoryId, setCategoryId] = useState<ID | undefined>(editing?.categoryId ?? props.categoryId);
  const [date, setDate] = useState(editing?.date ?? (props.day ? props.day+"T12:00" : nowISO()));
  const [note, setNote] = useState(editing?.note ?? props.note ?? "");
  const [tags, setTags] = useState<string[]>(editing?.tags ?? []);
  const [repeat, setRepeat] = useState<"none" | Frequency>("none");
  const [distribute, setDistribute] = useState(false);
  const [saveFav, setSaveFav] = useState(false);
  // an income that arrived by itself can be counted against an expected one (the salary), so it is not awaited twice
  const [planId, setPlanId] = useState<string>("");
  const plans = useData((s) => s.plans);
  const [photos, setPhotos] = useState<string[]>(editing?.photos ?? []);
  const [parts, setParts] = useState<Part[]>([]);
  const [view, setView] = useState<View>("main");
  const [hint, setHint] = useState<string | null>(null);
  const amountCtl = useAnimationControls();
  const catCtl = useAnimationControls();

  const walletOf = (id?: ID) => wallets.find((w) => w.id === id);
  const from = walletOf(walletId);
  const to = walletOf(toWalletId);
  const currency = from?.currency ?? settings.baseCurrency;
  const openIncomePlans = useMemo(() => plans.filter(p => p.kind === "income" && p.status === "planned" &&
    (walletOf(p.walletId)?.currency ?? settings.baseCurrency) === currency), [plans, wallets, currency, settings.baseCurrency]);
  const selectedIncomeId = openIncomePlans.find(p => p.id === planId)?.id;
  const cross = kind === "transfer" && !!to && !!from && to.currency !== from.currency;
  const amount = Math.max(0, evaluate(buf) ?? 0);
  const quote = cross && from && to && amount ? crossAmount(amount,from.currency,to.currency,settings) : null;
  const swap = () => {
    if (!from || !to) return;
    haptic();
    explicitWallet.current = true;
    setWalletId(to.id);
    setToWalletId(from.id);
    if (cross) { setBuf(toBuf); setToBuf(buf); }
    setField("amount");
    setHint(null);
  };
  const today = useToday();
  const linkedIncome = kind === "income" && !!(editing ? editing.planId : selectedIncomeId);
  const futureReceipt = linkedIncome && dayOf(date) > today;
  const data = useAppData();
  const { entries } = useLedger();
  const limit = useMemo(() =>
    !editing && kind === "expense" && dayOf(date) === today && !settings.hideAmounts
      ? safeToSpend(data, balances, entries, today) : null,
    [data, balances, entries, today, settings.hideAmounts, date, editing, kind]);
  const cost = from && amount > 0 ? toBase(amount, from.currency, settings) : null;
  const after = limit && cost !== null && from && (limit.basis === "budget" ||
    (from.kind !== "savings" && from.kind !== "investment" && totalWallets(wallets).some(w => w.id === from.id)))
    ? limit.today - cost : null;
  const negative = (evaluate(buf) ?? 0) < 0;
  const usage = useCategoryUsage(kind === "income" ? "income" : "expense");
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const editingRecurring = editing?.recurringId ? recurringList.find((r) => r.id === editing.recurringId) : undefined;

  // keep category consistent with kind
  useEffect(() => {
    if (kind === "transfer") return;
    const c = categoryId ? catMap.get(categoryId) : undefined;
    if (c && c.kind !== kind) setCategoryId(undefined);
  }, [kind, categoryId, catMap]);

  // transfer needs two different wallets
  useEffect(() => {
    if (kind === "transfer" && (!toWalletId || toWalletId === walletId)) setToWalletId(live.find((w) => w.id !== walletId)?.id);
    if (kind !== "transfer") setField("amount");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, walletId]);

  const press = (k: CalcKey) => {
    setHint(null);
    if (field === "to") setToBuf((b) => applyCalcKey(b, k));
    else setBuf((b) => applyCalcKey(b, k));
  };

  // physical keyboard
  const pressRef = useRef(press);
  pressRef.current = press;
  const saveRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (view !== "main" || depth !== 0) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || t?.isContentEditable || t?.closest("input,textarea,select")) return;
      if (e.key === "Enter" && (e.repeat || t?.closest("button,a"))) return;
      if (useUI.getState().locked) return; // digits belong to the lock screen
      if (/^[0-9]$/.test(e.key)) pressRef.current(e.key as CalcKey);
      else if (e.key === "," || e.key === ".") pressRef.current(",");
      else if (e.key === "Backspace") pressRef.current("back");
      else if (e.key === "+" || e.key === "-") pressRef.current(e.key);
      else if (e.key === "*" || e.key === "x" || e.key === tr("х")) pressRef.current("×");
      else if (e.key === "=") pressRef.current("=");
      else if (e.key === "Enter") saveRef.current();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, depth]);

  const shake = (ctl: typeof amountCtl) => {
    haptic("warning");
    if (animated) void ctl.start({ x: [0, -7, 7, -4, 4, 0], transition: { duration: 0.32 } });
  };

  const save = () => {
    const ui = useUI.getState();
    if (saved.current || ui.locked || ui.sheets[ui.sheets.length-1]?.id !== sheetId) return;
    if (props.editId && !editing) {
      nav.toast(tr("Операция удалена"), {tone:"warning"});
      return;
    }
    if (!Number.isSafeInteger(amount) || (cross && toBuf && !Number.isSafeInteger(evaluate(toBuf)))) {
      setHint(tr("Проверьте сумму"));
      return;
    }
    if (/[+×-]$/.test(buf) || (cross && /[+×-]$/.test(toBuf))) {
      setHint(tr("Завершите вычисление"));
      return;
    }
    if (!amount) {
      shake(amountCtl);
      setHint(negative ? tr("Получилось меньше нуля") : tr("Введите сумму"));
      return;
    }
    if (!walletId || !from) {
      nav.toast(tr("Сначала добавьте кошелёк"), { tone: "warning" });
      return;
    }
    if (kind === "expense" && !editing && parts.some(p => (p.buf || p.categoryId) && (parseBalance(p.buf) ?? 0) <= 0)) {
      setView("split");
      nav.toast(tr("Проверьте суммы частей чека"), {tone:"warning"});
      return;
    }
    const splitParts = kind === "expense" && !editing ? parts.filter((p) => (parseBalance(p.buf) ?? 0) > 0) : [];
    const remainder = amount - splitParts.reduce((s, p) => s + (parseBalance(p.buf) ?? 0), 0);
    if (splitParts.length) {
      if (splitParts.some((p) => !p.categoryId)) {
        setView("split");
        nav.toast(tr("Выберите категорию для каждой части чека"), { tone: "warning" });
        return;
      }
      if (remainder < 0) {
        setView("split");
        nav.toast(tr("Части чека больше его суммы"), { tone: "warning" });
        return;
      }
    }
    if (kind !== "transfer" && !lockedKind && !categoryId && !(splitParts.length && remainder === 0)) {
      shake(catCtl);
      setHint(tr("Выберите категорию"));
      return;
    }
    let toAmount: Minor | undefined;
    if (kind === "transfer" && !lockedKind) {
      if (!to || !toWalletId || toWalletId === walletId) {
        setHint(tr("Выберите кошелёк назначения"));
        haptic("warning");
        return;
      }
      if (cross) {
        toAmount = Math.max(0, evaluate(toBuf) ?? 0);
        if (!toAmount) {
          setField("to");
          shake(amountCtl);
          setHint(tr("Сколько поступит на второй счёт?"));
          return;
        }
      }
    }

    const st = useData.getState();
    const cleanNote = note.trim() || undefined;
    const effectiveKind = (lockedKind ?? kind) as Transaction["kind"];
    if (futureReceipt) {
      haptic("warning");
      setView("details");
      return;
    }
    if (editing?.planId) {
      const bound = plans.find(p => p.id === editing.planId);
      if (bound && (effectiveKind !== bound.kind || currency !== (walletOf(bound.walletId)?.currency ?? settings.baseCurrency))) {
        setHint(tr("Сохраните тип и валюту связанного плана"));
        return;
      }
    }
    const fields: Partial<Transaction> = {
      kind: effectiveKind,
      amount,
      walletId,
      toWalletId: effectiveKind === "transfer" ? toWalletId : undefined,
      toAmount: effectiveKind === "transfer" ? toAmount : undefined,
      categoryId: effectiveKind === "income" || effectiveKind === "expense" ? categoryId : editing?.categoryId,
      date,
      note: cleanNote,
      tags,
      planId: effectiveKind === "income" && !editing ? selectedIncomeId : editing?.planId,
      photos: photos.length ? photos : undefined
    };

    const isNew = !editing;
    const label = isNew ? (effectiveKind === "income" ? tr("Доход добавлен") : effectiveKind === "expense" ? tr("Расход добавлен") : tr("Перевод выполнен")) : tr("Изменения сохранены");

    let addedId: string | undefined;
    saved.current = true;
    undoable(label, () => {
      let recurringId = editing?.recurringId;
      if (repeat !== "none" && !recurringId && !splitParts.length && (kind === "income" || kind === "expense" || kind === "transfer")) {
        const day = dayOf(date);
        const anchor = anchorOf(day);
        recurringId = st.addRecurring({
          kind,
          title: cleanNote || (categoryId ? catMap.get(categoryId)?.name : undefined) || tr("Перевод"),
          amount,
          walletId,
          toWalletId: kind === "transfer" ? toWalletId : undefined,
          categoryId: kind === "transfer" ? undefined : categoryId,
          note: cleanNote,
          freq: repeat,
          interval: 1,
          anchorDay: anchor,
          nextDate: nextAfter(day, repeat, 1, anchor),
          autoPost: true,
          isSubscription: categoryId === "c-subs",
          active: true
        });
      }
      if (editing) st.updateTransaction(editing.id, { ...fields, recurringId });
      else if (splitParts.length) {
        // One receipt → several ordinary expenses that know they belong together.
        const splitId = uid("s-");
        const base = fields as Omit<Transaction, "id" | "createdAt">;
        if (remainder > 0) st.addTransaction({ ...base, amount: remainder, categoryId, splitId });
        for (const p of splitParts) st.addTransaction({ ...base, amount: (parseBalance(p.buf) ?? 0), categoryId: p.categoryId, splitId });
      } else {
        addedId = st.addTransaction({ ...(fields as Omit<Transaction, "id" | "createdAt">), recurringId });
        if (fields.planId && !editing) st.syncPlan(fields.planId);
      }
      if (saveFav && kind !== "transfer") {
        st.addFavorite({ kind, title: cleanNote || catMap.get(categoryId!)?.name || tr("Избранное"), amount, walletId, categoryId, note: cleanNote });
      }
    });
    haptic("success");
    if (distribute && addedId && isNew && effectiveKind === "income" && !settings.hideAmounts && dayOf(date) <= today) {
      nav.allocation(addedId);
      return;
    }
    close();
    // On the home screen the amount flies into the card.
    if (isNew && (effectiveKind === "income" || effectiveKind === "expense") && useUI.getState().tab === "home") {
      nav.fly({ amount, currency, kind: effectiveKind, walletId });
    }
  };
  saveRef.current = save;

  const applyFavorite = (f: Favorite) => {
    haptic();
    const source = walletOf(f.walletId);
    const switchWallet = !explicitWallet.current && source && live.some(w => w.id === source.id);
    const mismatch = f.amount && !switchWallet && (source?.currency ?? settings.baseCurrency) !== currency;
    if (f.amount) setBuf(mismatch || settings.hideAmounts ? "" : amountToInput(f.amount));
    setField("amount");
    if (f.categoryId) setCategoryId(f.categoryId);
    if (switchWallet) setWalletId(source.id);
    if (f.note) setNote(f.note);
    setHint(mismatch ? tr("Другая валюта. Введите сумму в {0}", currency) : null);
  };

  // Remove both legs of an edited transfer before previewing its replacement.
  const before = (id: ID) => (balances[id] ?? 0) - (editing
    ? walletEffects(editing).reduce((sum, [key, delta]) => key === id ? sum + delta : sum, 0) : 0);
  const incoming = lockedKind ? editing?.flow !== "out" : kind === "income";
  const balanceAfter = from ? before(from.id) + (incoming ? amount : -amount) : 0;
  const credit = cross ? Math.max(0, evaluate(toBuf) ?? 0) : amount;
  const recipientAfter = !lockedKind && kind === "transfer" && to && to.id !== from?.id && credit > 0
    ? before(to.id) + credit : null;
  const tagSuggestions = useMemo(() => {
    const count = new Map<string, number>();
    for (const t of transactions.slice(0, 500)) for (const tag of t.tags) count.set(tag, (count.get(tag) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  }, [transactions]);

  const kindFavorites = favorites.filter((f) => f.kind === kind);

  const quickCats = useMemo(() => {
    const ids = usage.slice(0, 8);
    if (categoryId && !ids.includes(categoryId) && catMap.get(categoryId)?.kind === kind) ids.unshift(categoryId);
    return ids.map((id) => catMap.get(id)).filter((c): c is Category => !!c);
  }, [usage, categoryId, catMap, kind]);
  /** A comment typed before suggests the category it had then. */
  const suggested = useMemo(() => {
    const q = note.trim().toLowerCase();
    if (q.length < 2 || kind === "transfer") return undefined;
    const past = transactions.find((t) => t.kind === kind && t.categoryId && t.note?.trim().toLowerCase() === q);
    const c = past?.categoryId ? catMap.get(past.categoryId) : undefined;
    return c && c.id !== categoryId && !c.archived ? c : undefined;
  }, [note, kind, transactions, catMap, categoryId]);
  /** While an expression is typed, the big figure shows its result. */
  const shown = (b: string) => (hasOperator(b) ? amountToInput(Math.max(0, evaluate(b) ?? 0)) : b);
  const lastOp = (b: string) => (/[+\-×]$/.test(b) ? b[b.length - 1] : undefined);
  const dateLabel = (() => {
    const d = dayOf(date);
    return d === todayKey() || d === addDays(todayKey(), -1) ? formatDayHeading(d) : formatDate(d);
  })();

  const titleFor: Record<View, string | undefined> = {
    main: editing ? tr("Изменить операцию") : undefined,
    from: kind === "transfer" ? tr("Откуда") : tr("Кошелёк"),
    to: tr("Куда"),
    categories: tr("Категория"),
    details: tr("Подробности"),
    split: tr("Разделить чек")
  };

  return (
    <Sheet
      tall
      className="optics-composer"
      tone={KIND_TONE[lockedKind ? "transfer" : kind]}
      ariaLabel={editing ? tr("Изменить операцию") : tr("Новая операция")}
      title={view === "main" ? undefined : titleFor[view]}
      left={view === "main" ? undefined : <SheetAction onClick={() => setView("main")}>{tr("Назад")}</SheetAction>}
      right={view === "details" ? <SheetAction strong onClick={() => setView("main")}>{tr("Готово")}</SheetAction> : undefined}
      contentClassName="flex flex-col"
    >
      <AnimatePresence mode="wait" initial={false}>
        {view === "main" && (
          <motion.div
            key="main"
            data-flow-kind={kind} className="nf-entry flex min-h-full flex-1 flex-col"
            initial={animated ? { opacity: 0, x: -14 } : false}
            animate={{ opacity: 1, x: 0 }}
            exit={animated ? { opacity: 0, x: -14 } : { opacity: 0 }}
            transition={{ duration: animated ? 0.18 : 0, ease: ease.out }}
          >
            <div className="flex shrink-0 items-center gap-1.5 px-3">
              <IconButton icon={X} label={tr("Закрыть")} variant="plain" size={44} iconSize={20} onClick={close} />
              {lockedKind ? (
                <div className="flex-1 text-center text-headline font-semibold">{tr("Изменить операцию")}</div>
              ) : (
                <KindSwitch value={kind} onChange={(next)=>{
                  setKind(next);
                  setHint(null);
                  setPlanId("");
                  setSaveFav(false);
                  setRepeat("none");
                }} animated={animated} />
              )}
              <span className="hidden" />
            </div>

            {/* amount */}
            <motion.div animate={amountCtl} className="optics-composer-well mx-4 my-2 flex min-h-[104px] flex-1 flex-col items-center justify-center px-4 py-2">
              {cross ? (
                <div className="flex w-full flex-col items-center gap-3">
                  <AmountDisplay compact buffer={shown(buf)} currency={from!.currency} active={field === "amount"} label={tr("Списать")} onClick={() => setField("amount")} />
                  <AmountDisplay compact buffer={shown(toBuf)} currency={to!.currency} active={field === "to"} label={tr("Зачислить")} onClick={() => setField("to")} />
                  {!!quote && quote>0 && Number.isSafeInteger(quote) && !settings.hideAmounts &&
                    <button className="min-h-11 rounded-full bg-surface px-3 text-footnote font-semibold"
                      type="button" onClick={()=>{setField("to");setToBuf(amountToInput(quote));setHint(null);}}>
                      {tr("По курсу · {0}", formatMoney(quote,{currency:to!.currency,kopecks:"auto"}))}
                    </button>}
                </div>
              ) : (
                <>
                  <div className="min-h-5 max-w-full text-center text-callout text-ink-3 num [overflow-wrap:anywhere]">
                    <AnimatePresence>
                      {hasOperator(buf) && (
                        <motion.span key="expr" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                          {formatExpression(buf)} =
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                  <AmountDisplay buffer={shown(buf)} currency={currency} sign={incoming ? "+" : kind === "expense" ? "−" : undefined} />
                </>
              )}
              <div className="relative mt-1 min-h-5 max-w-full break-words text-center text-footnote">
                <AnimatePresence mode="wait">
                  {hint ? (
                    <motion.span key="hint" className="font-medium text-negative" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                      {hint}
                    </motion.span>
                  ) : from && amount > 0 && !settings.hideAmounts ? (
                    <motion.span key="after" className="text-ink-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                      {recipientAfter !== null && to ? <span className="entry-pair">
                        <span className="entry-account">{display(from.name)}</span>
                        <span>{tr("Останется")} <Money value={balanceAfter} currency={from.currency} /></span>
                        <span className="entry-account">{display(to.name)}</span>
                        <span>{tr("Станет")} <Money value={recipientAfter} currency={to.currency} /></span>
                      </span> : <>
                        {incoming ? tr("Станет") : tr("Останется")} <Money value={balanceAfter} currency={from.currency} className="text-ink-2" />{" "}{tr("на «")}{display(from.name)}»
                      </>}
                    </motion.span>
                  ) : note ? (
                    <motion.span key="note" className="text-ink-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                      «{display(note)}»
                    </motion.span>
                  ) : null}
                </AnimatePresence>
              </div>
              {after !== null && !hint && limit && limit.allowance > 0 &&
                <div className="entry-change" aria-hidden="true" data-flow={after < 0 ? "over" : "out"}>
                  <i style={{width:Math.max(0, Math.min(1, after / limit.allowance)) * 100 + "%"}}/>
                </div>}
              {after !== null && !hint && (
                <div className={cn("relative mt-1 text-center text-footnote", after < 0 ? "text-warning" : "text-ink-2")} aria-live="polite">
                  {after < 0 ? tr("Сегодня сверх нормы") : tr("На сегодня")} · <Money value={Math.abs(after)} currency={settings.baseCurrency} privacy className="font-semibold" />
                </div>
              )}
            </motion.div>

            {/* where the money goes: from → to */}
            <div className="nf-flow flex shrink-0 items-center gap-1.5 px-4">
              {kind === "income" && !lockedKind ? (
                <>
                  <CategoryTile ctl={catCtl} caption={tr("Откуда")} category={categoryId ? catMap.get(categoryId) : undefined} onClick={() => {setQuery(""); setView("categories");}} />
                  <FlowArrow kind={kind} />
                  <WalletTile caption={tr("Куда")} wallet={from} onClick={() => setView("from")} />
                </>
              ) : (
                <>
                  <WalletTile caption={kind === "expense" ? tr("Оплата") : tr("Откуда")} wallet={from} onClick={() => setView("from")} />
                  {!lockedKind && (kind === "transfer" && from && to ? <button type="button" className="entry-swap" onClick={swap} aria-label={tr("Поменять счета местами")}><Facet name="transfer" tone="ice" size={26}/></button> : <FlowArrow kind={kind} />)}
                  {kind === "transfer" && !lockedKind ? (
                    <WalletTile caption={tr("Куда")} wallet={to} onClick={() => setView("to")} />
                  ) : !lockedKind ? (
                    <CategoryTile ctl={catCtl} caption={tr("Категория")} category={categoryId ? catMap.get(categoryId) : undefined} onClick={() => {setQuery(""); setView("categories");}} />
                  ) : null}
                </>
              )}
            </div>

            {/* one row of quick picks: templates (until you type), then the usual categories */}
            {kind !== "transfer" && !lockedKind && (
              <div className="nf-favorites scroll-x mt-3 flex shrink-0 gap-2 px-4">
                <AnimatePresence initial={false}>
                  {!editing &&
                    !buf &&
                    kindFavorites.map((f) => (
                      <motion.span key={f.id} layout initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: "auto" }} exit={{ opacity: 0, width: 0 }} transition={{ duration: 0.2 }} className="shrink-0 overflow-hidden">
                        <QuickChip icon={<Facet name="spark" size={17} />} onClick={() => applyFavorite(f)}>
                          {display(f.title)}
                          {f.amount && !settings.hideAmounts ? <span className="num ml-1 text-ink-3">{formatMoney(f.amount, { currency: walletOf(f.walletId)?.currency ?? settings.baseCurrency })}</span> : null}
                        </QuickChip>
                      </motion.span>
                    ))}
                </AnimatePresence>
                {quickCats.map((c) => (
                  <QuickChip
                    key={c.id}
                    selected={categoryId === c.id}
                    icon={<NamedIcon name={c.icon} size={15} strokeWidth={2} style={{ color: categoryId === c.id ? undefined : c.color }} />}
                    onClick={() => {
                      haptic();
                      setCategoryId(c.id);
                      setHint(null);
                    }}
                  >
                    {c.name}
                  </QuickChip>
                ))}
                <QuickChip icon={<Facet name="widgets" size={17} />} onClick={() => {setQuery(""); setView("categories");}}>{tr("Все")}</QuickChip>
              </div>
            )}

            {/* an income can be counted against an expected one */}
            {kind === "income" && !editing && !lockedKind && openIncomePlans.length > 0 && (
              <div className="mt-2.5 shrink-0">
                <div className="px-5 pb-1.5 text-caption font-semibold uppercase tracking-[0.08em] text-ink-3">{tr("Зачесть в ожидаемый доход")}</div>
                <div className="scroll-x flex gap-1.5 px-4" role="radiogroup" aria-label={tr("Зачесть в ожидаемый доход")}>
                  <QuickChip selected={!selectedIncomeId} onClick={() => setPlanId("")}>{tr("Нет")}</QuickChip>
                  {openIncomePlans.map((p) => (
                    <QuickChip
                      key={p.id}
                      selected={planId === p.id}
                      onClick={() => {
                        haptic();
                        setPlanId(planId === p.id ? "" : p.id);
                      }}
                    >
                      {display(p.title)} · {formatDate(p.date)}
                      {!settings.hideAmounts && <span className="num ml-1 text-ink-3">{formatMoney(planLeft(p, transactions) || p.amount, { currency: walletOf(p.walletId)?.currency ?? settings.baseCurrency })}</span>}
                    </QuickChip>
                  ))}
                </div>
              </div>
            )}

            <div className="entry-when mt-2 shrink-0 px-4">
              <label>
                <DateMark date={dayOf(date)} size={36} />
                <span className="truncate">{dateLabel}</span>
                <input type="date" aria-label={tr("Дата операции")} value={dayOf(date)} max={linkedIncome ? today : addDays(today,366)}
                  aria-invalid={futureReceipt} onChange={event => {
                    const d = event.target.value;
                    if (d) setDate(d+"T"+(timeOf(date)||"12:00"));
                  }}/>
              </label>
              <button type="button" aria-label={tr("Подробности")+" "+dateLabel} onClick={() => setView("details")}>
                <span>{tr("Подробности")}</span>
                <ChevronRight size={16} className="shrink-0 text-ink-3" />
              </button>
            </div>

            <div className="shrink-0 pt-1">
              <Keypad<CalcKey> onKey={press} compact ops activeOp={lastOp(field === "to" ? toBuf : buf)} />
            </div>

            <div className="shrink-0 px-4 pb-[calc(var(--safe-bottom)+10px)] pt-2.5">
              <motion.button
                type="button"
                onClick={save}
                whileTap={animated ? { scale: 0.97 } : undefined}
                transition={spring.press}
                data-ready={Boolean(amount > 0 || editing)}
                className={cn("optics-save flex w-full flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-[14px] px-3 text-callout font-semibold transition-[background-color,color,box-shadow] duration-200", !(amount > 0 || editing) && KIND_META[lockedKind ? "transfer" : kind].tint)}
              >
                {editing || lockedKind ? tr("Сохранить") : SAVE_LABEL[kind]}
                {amount > 0 && !cross && !settings.hideAmounts && <span className="num font-medium opacity-75">· {formatMoney(amount, { currency })}</span>}
              </motion.button>
            </div>
          </motion.div>
        )}

        {(view === "from" || view === "to") && (
          <motion.div key={view} initial={animated ? { opacity: 0, x: 14 } : false} animate={{ opacity: 1, x: 0 }} exit={animated ? { opacity: 0, x: 14 } : { opacity: 0 }} transition={{ duration: animated ? 0.18 : 0, ease: ease.out }} className="pt-1">
            <Group>
              {live
                .filter((w) => view === "from" || w.id !== walletId)
                .map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      haptic();
                      if (view === "from") {
                        explicitWallet.current = true;
                        if (w.currency !== currency) {
                          setBuf(""); setToBuf(""); setParts([]); setPlanId(""); setField("amount");
                          setHint(tr("Другая валюта. Введите сумму в {0}",w.currency));
                        } else if (w.id === toWalletId) { setToBuf(""); setField("amount"); }
                        setWalletId(w.id);
                        if (w.id === toWalletId) setToWalletId(live.find((x) => x.id !== w.id)?.id);
                      } else {
                        if (toWalletId !== w.id) { setToBuf(""); setField("amount"); setHint(null); }
                        setToWalletId(w.id);
                      }
                      setView("main");
                    }}
                    className={cn("flex min-h-[60px] w-full items-center gap-3 px-4 py-2 text-left active:bg-surface-press")}
                  >
                    <IconChip name={walletKindInfo(w.kind).icon} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-body">{w.name}</div>
                      <div className="text-footnote text-ink-2">{walletKindInfo(w.kind).label} · {w.currency}</div>
                    </div>
                    <Money value={balances[w.id] ?? 0} currency={w.currency} privacy className="text-callout text-ink-2" />
                    {(view === "from" ? walletId : toWalletId) === w.id && <span className="ml-1 h-2 w-2 rounded-full bg-accent" />}
                  </button>
                ))}
            </Group>
          </motion.div>
        )}

        {view === "categories" && (
          <motion.div key="categories" initial={animated ? { opacity: 0, x: 14 } : false} animate={{ opacity: 1, x: 0 }} exit={animated ? { opacity: 0, x: 14 } : { opacity: 0 }} transition={{ duration: animated ? 0.18 : 0, ease: ease.out }} className="px-3 pt-1">
            <input type="search" value={query} onChange={e=>setQuery(e.target.value)}
              placeholder={tr("Найти категорию")} aria-label={tr("Найти категорию")}
              className="tile mb-4 min-h-11 w-full rounded-[15px] px-4 text-body text-ink placeholder:text-ink-3"/>
            <div className="grid grid-cols-4 gap-y-3">
              {categories
                .filter((c) => c.kind === (kind === "income" ? "income" : "expense") && !c.archived && c.name.toLowerCase().includes(query.trim().toLowerCase()))
                .map((c) => (
                  <CategoryItem
                    key={c.id}
                    wide
                    name={c.name}
                    icon={c.icon}
                    color={c.color}
                    selected={categoryId === c.id}
                    onClick={() => {
                      haptic();
                      setCategoryId(c.id);
                      setHint(null);
                      setView("main");
                    }}
                  />
                ))}
              <CategoryItem
                wide
                name={tr("Новая")}
                iconNode={<Plus size={20} strokeWidth={2} />}
                onClick={() =>
                  nav.sheet("category", {
                    kind: kind === "income" ? "income" : "expense",
                    onCreated: (id: ID) => {
                      setCategoryId(id);
                      setView("main");
                    }
                  })
                }
              />
            </div>
          </motion.div>
        )}

        {view === "details" && (
          <motion.div key="details" initial={animated ? { opacity: 0, x: 14 } : false} animate={{ opacity: 1, x: 0 }} exit={animated ? { opacity: 0, x: 14 } : { opacity: 0 }} transition={{ duration: animated ? 0.18 : 0, ease: ease.out }} className="flex flex-col gap-5 pt-1">
            <Group>
              {!editing && kind === "income" && !settings.hideAmounts && dayOf(date) <= today &&
                <FormRow label={tr("Распределить после добавления")}>
                  <Toggle checked={distribute} onChange={setDistribute} label={tr("Распределить после добавления")} />
                </FormRow>}
              <FormRow label={tr("Дата и время")}>
                <input type="datetime-local" value={date} max={`${linkedIncome ? today : addDays(today, 366)}T23:59`} aria-invalid={futureReceipt} onChange={(e) => e.target.value && setDate(e.target.value.slice(0, 16))} className={cn(inputCls, "text-right")} />
              </FormRow>
              {futureReceipt && <p role="alert" className="px-4 pt-2 text-footnote text-negative">{tr("Укажите дату не позднее сегодняшней.")}</p>}
              <div className="flex gap-2 px-4 py-2.5">
                <Chip selected={dayOf(date) === todayKey()} onClick={() => setDate(`${todayKey()}T${timeOf(nowISO())}`)}>{tr("Сегодня")}</Chip>
                <Chip selected={dayOf(date) === addDays(todayKey(), -1)} onClick={() => setDate(`${addDays(todayKey(), -1)}T${timeOf(date) || "12:00"}`)}>{tr("Вчера")}</Chip>
              </div>
            </Group>
            <Group>
              <div className="px-4 py-3">
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr("Комментарий")} maxLength={120} enterKeyHint="done" className={inputCls} />
              </div>
              {suggested && (
                <button
                  type="button"
                  onClick={() => {
                    haptic();
                    setCategoryId(suggested.id);
                    setHint(null);
                  }}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-press"
                >
                  <IconChip name={suggested.icon} color={suggested.color} size={28} />
                  <span className="min-w-0 flex-1 text-subhead text-ink-2">{tr("Как в прошлый раз:")}{" "}<span className="font-semibold text-ink">{suggested.name}</span>
                  </span>
                  <span className="text-subhead font-semibold text-accent-ink">{tr("Выбрать")}</span>
                </button>
              )}
            </Group>
            <Group header={tr("Теги")}>
              <div className="px-4 py-3">
                <TagInput value={tags} onChange={setTags} suggestions={tagSuggestions} />
              </div>
            </Group>
            {kind === "expense" && !editing && (
              <Group>
                <Row
                  icon={Split}
                  title={tr("Разделить чек")}
                  onClick={() => {
                    if (!parts.length) setParts([{ key: uid(), buf: "" }]);
                    setView("split");
                  }}
                  chevron
                />
              </Group>
            )}
            {photosSupported() && (
              <Group header={tr("Фото чека")}>
                <PhotoStrip ids={photos} onChange={setPhotos} />
              </Group>
            )}
            {!editingRecurring && !lockedKind && (
              <Group header={tr("Повторять")} footer={repeat !== "none" ? tr("Следующие операции будут записываться автоматически. Управлять ими можно в разделе «Подписки и платежи».") : undefined}>
                <div className="px-3 py-3">
                  <Segmented
                    value={repeat}
                    onChange={(v) => setRepeat(v)}
                    options={[
                      { value: "none", label: tr("Нет") },
                      { value: "week", label: tr("Неделя") },
                      { value: "month", label: tr("Месяц") },
                      { value: "year", label: tr("Год") }
                    ]}
                  />
                </div>
              </Group>
            )}
            {editingRecurring && (
              <Group footer={tr("Операция из регулярного платежа «{0}»", editingRecurring.title)}>
                <FormRow label={tr("Повтор")}>
                  <span className="text-ink-2">{freqLabel(editingRecurring.freq, editingRecurring.interval)}</span>
                </FormRow>
              </Group>
            )}
            {!editing && kind !== "transfer" && (
              <Group footer={tr("Появится над категориями — одно касание, и всё заполнено.")}>
                <FormRow label={tr("Добавить в избранное")}>
                  <Toggle checked={saveFav} onChange={setSaveFav} label={tr("Добавить в избранное")} />
                </FormRow>
              </Group>
            )}
          </motion.div>
        )}
        {view === "split" && (
          <motion.div key="split" initial={animated ? { opacity: 0, x: 14 } : false} animate={{ opacity: 1, x: 0 }} exit={animated ? { opacity: 0, x: 14 } : { opacity: 0 }} transition={{ duration: animated ? 0.18 : 0, ease: ease.out }} className="flex flex-col gap-4 pt-1">
            <SplitEditor
              total={amount}
              currency={currency}
              parts={parts}
              onChange={setParts}
              mainCategory={categoryId ? catMap.get(categoryId) : undefined}
              categories={categories.filter((c) => c.kind === "expense" && !c.archived)}
            />
            <div className="px-4 pb-2">
              <Button block onClick={() => setView("main")}>{tr("Готово")}</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}

/** Extra categories of one receipt; the rest stays in the main category. */
function SplitEditor({
  total,
  currency,
  parts,
  onChange,
  mainCategory,
  categories
}: {
  total: Minor;
  currency: string;
  parts: Part[];
  onChange: (p: Part[]) => void;
  mainCategory?: Category;
  categories: Category[];
}) {
  const used = parts.reduce((s, p) => s + (parseBalance(p.buf) ?? 0), 0);
  const remainder = total - used;
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const set = (k: number, patch: Partial<Part>) => onChange(parts.map((p, i) => (i === k ? { ...p, ...patch } : p)));

  return (
    <>
      <p className="px-5 text-callout text-ink-2">{tr("Чек на")}{" "}<Money value={total} currency={currency} className="font-semibold text-ink" />{tr(". Укажите, сколько ушло на другие категории, — остаток останется в")}{" "}{mainCategory ? `«${mainCategory.name}»` : tr("основной категории")}.
      </p>
      <Group>
        {parts.map((p, k) => {
          const c = p.categoryId ? catMap.get(p.categoryId) : undefined;
          return (
            <div key={p.key} className="flex items-center gap-2 py-2 pl-3 pr-2">
              <button
                type="button"
                onClick={() =>
                  nav.sheet("picker", {
                    title: tr("Категория части"),
                    value: p.categoryId,
                    options: categories.map((x) => ({ value: x.id, label: x.name, iconName: x.icon })),
                    onSelect: (id: string) => set(k, { categoryId: id })
                  })
                }
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[12px] py-1 text-left active:opacity-60"
              >
                <IconChip name={c?.icon ?? "CircleDashed"} color={c?.color} size={36} />
                <span className={cn("truncate text-body", c ? "text-ink" : "text-ink-3")}>{c?.name ?? tr("Категория")}</span>
                <ChevronDown size={15} className="shrink-0 text-ink-3" />
              </button>
              <div className="w-24 shrink-0">
                <input
                  inputMode="decimal"
                  value={p.buf}
                  placeholder="0"
                  aria-label={tr("Сумма части {0}", k + 1)}
                  aria-invalid={!!p.buf && (parseBalance(p.buf) ?? 0) <= 0}
                  onChange={(e) => set(k, { buf: e.target.value })}
                  className={cn(inputCls, "num text-right text-headline")}
                />
              </div>
              <button type="button" aria-label={tr("Убрать часть")} onClick={() => onChange(parts.filter((_, i) => i !== k))} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-3 active:bg-surface-press">
                <X size={17} />
              </button>
            </div>
          );
        })}
        <Row icon={Plus} title={tr("Добавить часть")} onClick={() => onChange([...parts, { key: uid(), buf: "" }])} />
      </Group>
      <Group>
        <Row
          leading={<IconChip name={mainCategory?.icon ?? "CircleDashed"} color={mainCategory?.color} size={36} />}
          title={mainCategory ? tr("Остаток — {0}", mainCategory.name) : tr("Остаток")}
          subtitle={!mainCategory && remainder > 0 ? tr("Выберите основную категорию на главном экране") : undefined}
          value={<Money value={remainder} currency={currency} tone={remainder < 0 ? "negative" : "default"} className="font-medium" />}
        />
      </Group>
    </>
  );
}

/** Расход · Доход · Перевод — the pill slides and takes the colour of the kind. */
function KindSwitch({ value, onChange, animated }: { value: FlowKind; onChange: (k: FlowKind) => void; animated: boolean }) {
  return (
    <div role="tablist" aria-label={tr("Тип операции")} className="optics-composer-switch relative flex min-w-0 flex-1 rounded-full p-1">
      <motion.span
        aria-hidden="true"
        className={cn("pointer-events-none absolute inset-y-1 left-1 rounded-full", KIND_META[value].fill)}
        style={{ width: "calc((100% - 8px) / 3)", boxShadow: KIND_META[value].shadow }}
        initial={false}
        animate={{ x: `${KIND_ORDER.indexOf(value) * 100}%` }}
        transition={animated ? spring.snappy : { duration: 0 }}
      />
      {KIND_ORDER.map((k) => {
        const m = KIND_META[k];
        const on = k === value;
        return (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => {
              if (on) return;
              haptic();
              onChange(k);
            }}
            className="relative flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-full text-[min(calc(14px*var(--text-scale)),15px)] font-semibold"
          >
            <span aria-hidden="true" data-action-tone={k} className="flow-sign"><MoneyMark kind={k} /></span>
            <span className={cn("relative truncate transition-colors duration-200", on ? m.on : "text-ink-2")}>{m.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function FlowArrow({ kind }: { kind: FlowKind }) {
  return (
    <motion.span key={kind} className="grid h-7 w-7 shrink-0 place-items-center rounded-full tile" initial={{ x: -4, opacity: 0.4 }} animate={{ x: 0, opacity: 1 }} transition={spring.snappy}>
      <ArrowRight size={14} strokeWidth={2.4} className={kind === "expense" ? "text-accent-ink" : kind === "income" ? "text-positive" : "text-ink-2"} />
    </motion.span>
  );
}

function WalletTile({ caption, wallet, onClick }: { caption: string; wallet?: Wallet; onClick: () => void }) {
  const display = usePrivateText();
  const name = wallet ? display(wallet.name) : undefined;
  return (
    <motion.button type="button" whileTap={{ scale: 0.97 }} transition={spring.press} onClick={onClick} aria-label={`${caption}: ${name ?? tr("выберите кошелёк")}`} className="panel optics-panel optics-composer-field-edge flex h-[60px] min-w-0 flex-1 items-center gap-2.5 rounded-[18px] px-2.5 text-left">
      {wallet ? <CardThumb look={wallet}/> : <IconChip name="Wallet" size={34} />}
      <span className="min-w-0 flex-1">
        <span className="block text-caption text-ink-3">{caption}</span>
        <span className={cn("block text-[13px] leading-tight [overflow-wrap:anywhere] font-semibold", name ? "text-ink" : "text-ink-3")}>{name ?? tr("Кошелёк")}</span>
      </span>
    </motion.button>
  );
}

function CategoryTile({ caption, category, onClick, ctl }: { caption: string; category?: Category; onClick: () => void; ctl: ReturnType<typeof useAnimationControls> }) {
  return (
    <motion.button
      type="button"
      animate={ctl}
      whileTap={{ scale: 0.97 }}
      onClick={onClick}
      aria-label={`${caption}: ${category?.name ?? tr("выберите категорию")}`}
      className={cn("flex h-[60px] min-w-0 flex-1 items-center gap-2.5 rounded-[18px] px-2.5 text-left", category ? "panel optics-panel optics-composer-field-edge" : "border border-dashed border-line-strong")}
    >
      {category ? <IconChip name={category.icon} color={category.color} size={34} /> : <span className="grid h-[34px] w-[34px] shrink-0 place-items-center"><Facet name="widgets" size={25} tone="silver" /></span>}
      <span className="min-w-0 flex-1">
        <span className="block text-caption text-ink-3">{caption}</span>
        <span className={cn("block text-[13px] leading-tight [overflow-wrap:anywhere] font-semibold", category ? "text-ink" : "text-ink-3")}>{category?.name ?? tr("Выбрать")}</span>
      </span>
    </motion.button>
  );
}

function QuickChip({ children, icon, selected, onClick }: { children: React.ReactNode; icon?: React.ReactNode; selected?: boolean; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      transition={spring.press}
      aria-pressed={selected}
      onClick={onClick}
      className={cn("optics-tag-material inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-subhead font-medium transition-colors duration-200", selected ? "bg-ink text-ink-inverse" : "tile text-ink")}
    >
      {icon}
      {children}
    </motion.button>
  );
}

function CategoryItem({
  name,
  icon,
  iconNode,
  color,
  selected,
  onClick,
  wide
}: {
  name: string;
  icon?: string;
  color?: string;
  iconNode?: React.ReactNode;
  selected?: boolean;
  onClick: () => void;
  wide?: boolean;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.92 }}
      onClick={onClick}
      aria-pressed={selected}
      className={cn("flex shrink-0 flex-col items-center gap-1.5 px-0.5", wide ? "w-full" : "w-[70px]")}
    >
      <motion.span
        className={cn("grid h-[48px] w-[48px] place-items-center rounded-[16px]", !(color && selected) && (selected ? "bg-ink text-ink-inverse" : "tile"), !color && !selected && "text-ink")}
        animate={{ scale: selected ? 1.06 : 1 }}
        transition={spring.snappy}
        style={
          color
            ? selected
              ? {
                  color: "#fff",
                  background: `linear-gradient(180deg, color-mix(in srgb, ${color} 82%, white), ${color})`,
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,0.28), 0 8px 18px -8px ${color}`
                }
              : { color: `color-mix(in srgb, ${color} var(--icon-mix), black)` }
            : undefined
        }
      >
        {iconNode ?? <NamedIcon name={icon} size={21} strokeWidth={selected ? 2 : 1.8} />}
      </motion.span>
      <span className={cn("line-clamp-2 h-[28px] text-center text-[11px] leading-[14px]", selected ? "font-semibold text-ink" : "text-ink-2")}>{name}</span>
    </motion.button>
  );
}
