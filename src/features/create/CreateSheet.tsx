import { FinanceLink } from "../../ui/FinanceLink";
import { useMemo, useState, type CSSProperties } from "react";
import "./create.css";
import { walletKindInfo } from "../../store/catalog";
import { maskMoneyText, usePrivateText } from "../../ui/privateText";
import { formatMoney } from "../../lib/money";
import { recentDrafts } from "./recent";
import { VoiceLine } from "./VoiceLine";
import { SmartLine } from "./SmartLine";
import { motion } from "framer-motion";
import { X, CalendarDays, ChevronDown, WalletCards, Repeat, ChartColumn, ListPlus, PiggyBank, Star, ArrowDownLeft, CircleCheckBig, HandCoins, NotebookPen, Target, type LucideIcon } from "../../ui/glyphs";
import { haptic } from "../../lib/haptics";
import { Money } from "../../ui/Money";
import { useBalances } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav, useUI } from "../../store/ui";
import { useCardModels } from "../home/WalletCarousel";
import { ease } from "../../ui/motion";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { MoneyMark } from "../../ui/MoneyMark";
import { Segmented, IconChip } from "../../ui/primitives";
import { Sheet, useSheet } from "../../ui/Sheet";
import { tr } from "../../i18n/i18n";

interface Big {
  label: string;
  icon: "expense" | "income" | "transfer";
  tone: "ruby" | "mint" | "indigo" | "amber";
  /** the kind's own colour (a token, so the light theme gets its darker twin): expense, income, transfer, saving */
  color: string;
  run: (walletId?: string) => void;
}

const BIG: Big[] = [
  { label: tr("Расход"), icon: "expense", tone: "ruby", color: "var(--accent)", run: (walletId) => nav.sheet("composer", { kind: "expense", walletId }) },
  { label: tr("Доход"), icon: "income", tone: "mint", color: "var(--positive)", run: (walletId) => nav.sheet("composer", { kind: "income", walletId }) },
  { label: tr("Перевод"), icon: "transfer", tone: "indigo", color: "var(--transfer)", run: (walletId) => nav.sheet("composer", { kind: "transfer", walletId }) },
];


const MORE: Array<{ label: string; icon: LucideIcon; run: () => void }> = [
  { label: tr("Ожидаемый доход"), icon: ArrowDownLeft, run: () => nav.sheet("plan", { kind: "income", date: useUI.getState().incomeMonth ?? undefined }) },
  { label: tr("Запланировать расход"), icon: CalendarDays, run: () => nav.sheet("plan", { kind: "expense" }) },
  { label: tr("Цель"), icon: Target, run: () => nav.sheet("goal", {}) },
  {
    label: tr("Отложить в цель"),
    icon: PiggyBank,
    run: () => {
      const goals = useData.getState().goals.filter((g) => !g.archived);
      const goal = goals.find((g) => g.primary) ?? goals[0];
      if (goals.length > 1) nav.sheet("picker", {
        title: tr("Отложить в цель"),
        options: goals.map(g => ({value:g.id, label:useData.getState().settings.hideAmounts ? maskMoneyText(g.name) : g.name, iconName:g.icon, sub:g.currency})),
        onSelect: (id:string) => nav.sheet("goalMoney", {goalId:id, direction:"deposit"})
      });
      else if (goal) nav.sheet("goalMoney", { goalId: goal.id, direction: "deposit" });
      else nav.sheet("goal", {});
    }
  },
  { label: tr("Долг"), icon: HandCoins, run: () => nav.sheet("debt", {}) },
  { label: tr("Бюджет"), icon: ChartColumn, run: () => nav.sheet("budget", {}) },
  { label: tr("Подписка"), icon: Repeat, run: () => nav.sheet("recurring", {isSubscription:true}) },
  { label: tr("Счёт"), icon: WalletCards, run: () => nav.sheet("wallet", {}) },
  { label: tr("Дело"), icon: CircleCheckBig, run: () => nav.sheet("quickAdd", {}) },
  {
    label: tr("Заметка"),
    icon: NotebookPen,
    run: () => {
      nav.planner("notes");
      void import("../notes/Notes").then((m) => m.createNote());
    }
  },
  { label: tr("Список дел"), icon: ListPlus, run: () => nav.sheet("project", {}) }
];

/** The «+» in the tab bar: every kind of record one tap away, each in its own colour. */
export function CreateSheet() {
  const { close } = useSheet();
  const cards = useCardModels();
  const balances = useBalances();
  const index = useUI(s => s.homeCardIndex);
  const onHome = useUI(s => s.tab === "home" && s.stacks.home.length === 1);
  const [tab, setTab] = useState<"all"|"recent"|"line"|"voice">("all");
  const display = usePrivateText();
  const wallets = useData(s => s.wallets);
  const transactions = useData(s => s.transactions);
  const categories = useData(s => s.categories);
  const favorites = useData(s=>s.favorites);
  const {defaultWalletId, hideAmounts} = useData(s => s.settings);
  const [choice, setChoice] = useState<string>();
  const selected = choice ?? (onHome ? cards[index]?.walletId : null) ?? defaultWalletId;
  const live = wallets.filter(w=>!w.archived);
  const wallet = live.find(w=>w.id===selected) ?? live[0];
  const walletId = wallet?.id;
  const recent = useMemo(() => wallet && tab === "recent" && !hideAmounts
    ? recentDrafts(wallet, transactions, categories) : [], [wallet, tab, hideAmounts, transactions, categories]);
  const quick = favorites.filter(f=>f.walletId===walletId && f.categoryId &&
    categories.some(c=>!c.archived && c.id===f.categoryId && c.kind===f.kind));
  const choose = () => nav.sheet("picker", {title:tr("Счёт для операций"), value:walletId, onSelect:setChoice,
    options:live.map(w=>({value:w.id, label:display(w.name), sub:w.currency, iconName:walletKindInfo(w.kind).icon}))});
  const animated = useOpticalMotion();
  const go = (run: () => void) => () => {
    haptic();
    close();
    run();
  };
  return (
    <Sheet title={tr("Создать")} ariaLabel={tr("Создать")} tone="ruby" className="nf-create" right={<button type="button" className="grid h-11 w-11 place-items-center text-ink-2" aria-label={tr("Закрыть")} onClick={close}><X size={21} /></button>}>
      {wallet && <button type="button" className="create-wallet" onClick={choose}>
        <span className="create-wallet-mark"><WalletCards size={20}/></span><span className="min-w-0 flex-1 text-left">
          <span className="block text-caption text-white/80">{tr("Счёт для операций")}</span>
          <strong className="block truncate text-body">{display(wallet.name)}</strong>
        </span>
        <span className="create-balance">
          <span className="block text-caption text-white/80">{tr("Остаток")}</span>
          <Money key={wallet.id} className="cash-figure" value={balances[wallet.id] ?? 0} currency={wallet.currency}/>
        </span>
        <ChevronDown size={16}/>
      </button>}
      <div className="horizon-choices grid grid-cols-3 gap-2 px-4">
        {BIG.map((a, i) => (
          <motion.button
            key={a.label}
            type="button"
            aria-label={a.label}
            initial={animated ? { opacity: 0, y: 8 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: animated ? 0.2 : 0, ease: ease.out, delay: animated ? 0.025 * i : 0 }}
            whileTap={animated ? { scale: 0.97 } : undefined}
            onClick={go(() => a.run(walletId))}
            className="panel optics-panel relative flex min-h-[86px] flex-col items-center justify-center gap-1 overflow-hidden rounded-[18px] px-1 py-2 text-center"
            data-optic={a.tone}
            style={{ "--k": a.color, "--glyph-fill": "currentColor", "--glyph-fill-o": 0.25 } as CSSProperties}
          >
            <span className="optics-badge relative grid h-10 w-10 shrink-0 place-items-center rounded-[12px]" style={{ color: "var(--k)" }}>
              <MoneyMark kind={a.icon} />
            </span>
            <span className="relative min-w-0 text-subhead font-semibold leading-tight text-ink [overflow-wrap:anywhere]">{a.label}</span>
          </motion.button>
        ))}
      </div>
      <div className="my-4 px-4">
        <Segmented<typeof tab> className="create-tabs" size="sm" value={tab} onChange={setTab} options={[
          {value:"all",label:tr("Все")}, {value:"recent",label:tr("Повторить")}, {value:"line",label:tr("Строкой")}, {value:"voice",label:tr("Голосом")}
        ]}/>
      </div>
      {tab==="all" && <div className="mb-3 px-4">
        <FinanceLink to="receipt" onClick={go(() => nav.sheet("receipt", {walletId}))} />
      </div>}
      {tab==="all" && [tr("Финансы"), tr("Дела")].map((title,i) =>
        <section key={title} className="create-section">
          <h3>{title}</h3>
          <div className="create-actions">
            {(i ? MORE.slice(8) : MORE.slice(0,8)).map(a =>
              <button type="button" key={a.label} onClick={go(a.run)} className="create-action" aria-label={a.label}>
                <span><a.icon size={18}/></span>{a.label}
              </button>)}
          </div>
        </section>)}
      {tab==="recent" && <div className="entry36-recent min-h-48 px-4">
        <p className="mb-3 text-footnote text-ink-2">{hideAmounts ? tr("Суммы скрыты") : recent.length || quick.length
          ? tr("Выберите запись, проверьте сумму и подтвердите.") : tr("На этом счёте пока нет записей для повтора.")}</p>
        {wallet && !hideAmounts && <>
          {quick.map(f => <button key={f.id} type="button" className="create-repeat" onClick={go(()=>nav.sheet("composer", {
            walletId,kind:f.kind,categoryId:f.categoryId,note:f.note,amount:f.amount
          }))}>
            <Star size={18} className="shrink-0 text-accent-ink"/><span className="min-w-0 flex-1 truncate">{f.title}</span>
            {f.amount && <span className="num">{formatMoney(f.kind==="income"?f.amount:-f.amount,{currency:wallet.currency,sign:"always"})}</span>}
          </button>)}
          {recent.map((draft,i) => {
            const c=categories.find(c=>c.id===draft.categoryId)!;
            return <button key={i} type="button" className="create-repeat" onClick={go(()=>nav.sheet("composer",draft))}>
              <IconChip name={c.icon} color={c.color} size={32}/><span className="min-w-0 flex-1 truncate">{draft.note || c.name}</span>
              <span className={draft.kind==="income"?"num text-positive":"num"}>{formatMoney(draft.kind==="income"?draft.amount:-draft.amount,{currency:wallet.currency,sign:"always"})}</span>
            </button>;
          })}
        </>}
      </div>}
      {tab==="voice" && <VoiceLine walletId={walletId}/>}
      {tab==="line" && <div className="entry36-line min-h-48 px-4">
        <SmartLine walletId={walletId} onDone={close}/>
      </div>}
    </Sheet>
  );
}
