import { CardThumb } from "../../ui/cardFace";
import { useMemo, useState, type CSSProperties } from "react";
import "./create.css";
import { walletKindInfo } from "../../store/catalog";
import { maskMoneyText, usePrivateText } from "../../ui/privateText";
import { formatMoney } from "../../lib/money";
import { recentDrafts } from "./recent";
import { VoiceLine } from "./VoiceLine";
import { SmartLine } from "./SmartLine";
import { motion } from "framer-motion";
import { X, ChevronDown, ChevronRight } from "../../ui/glyphs";
import { Facet, type FacetName, type FacetTone } from "../../ui/Facet";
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


const MORE: Array<{ label: string; icon: FacetName; tone?: FacetTone; run: () => void }> = [
  { label: tr("Ожидаемый доход"), icon: "money", tone: "mint", run: () => nav.sheet("plan", { kind: "income", date: useUI.getState().incomeMonth ?? undefined }) },
  { label: tr("Запланировать расход"), icon: "calendar", run: () => nav.sheet("plan", { kind: "expense" }) },
  { label: tr("Цель"), icon: "goal", run: () => nav.sheet("goal", {}) },
  {
    label: tr("Отложить в цель"),
    icon: "flag", tone: "silver",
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
  { label: tr("Долг"), icon: "debt", run: () => nav.sheet("debt", {}) },
  { label: tr("Бюджет"), icon: "budget", run: () => nav.sheet("budget", {}) },
  { label: tr("Подписка"), icon: "repeat", tone: "silver", run: () => nav.sheet("recurring", {isSubscription:true}) },
  { label: tr("Счёт"), icon: "wallet", run: () => nav.sheet("wallet", {}) },
  { label: tr("Дело"), icon: "tasks", run: () => nav.sheet("quickAdd", {}) },
  {
    label: tr("Заметка"),
    icon: "diary", tone: "silver",
    run: () => {
      nav.planner("notes");
      void import("../notes/Notes").then((m) => m.createNote());
    }
  },
  { label: tr("Список дел"), icon: "plans", run: () => nav.sheet("project", {}) }
];

/** The «+» in the tab bar: show secondary creation modes only on demand. */
export function CreateSheet() {
  const { close } = useSheet();
  const cards = useCardModels();
  const onWallets = useUI(s => s.tab === "wallets");
  const balances = useBalances();
  const index = useUI(s => s.homeCardIndex);
  const onCards = useUI(s => (s.tab === "home" || s.tab === "wallets") && s.stacks[s.tab].length === 1);
  const selectedFilter = useUI(s => s.tab === "transactions" ? s.txFilter.walletId : undefined);
  const [panel,setPanel] = useState<"methods" | "other" | null>(null);
  const [tab, setTab] = useState<"recent"|"line"|"voice">("recent");
  const display = usePrivateText();
  const wallets = useData(s => s.wallets);
  const transactions = useData(s => s.transactions);
  const categories = useData(s => s.categories);
  const favorites = useData(s=>s.favorites);
  const {defaultWalletId, hideAmounts} = useData(s => s.settings);
  const [choice, setChoice] = useState<string>();
  const live = wallets.filter(w=>!w.archived);
  // In the carousel the total slot displays the first real account.
  const currentCard = onWallets ? live[Math.min(live.length-1,Math.max(0,index-1))]?.id : cards[index]?.walletId;
  const selected = choice ?? (onCards ? currentCard : selectedFilter) ?? defaultWalletId;
  const wallet = live.find(w=>w.id===selected) ?? live[0];
  const walletId = wallet?.id;
  const recent = useMemo(() => wallet && panel === "methods" && tab === "recent" && !hideAmounts
    ? recentDrafts(wallet, transactions, categories) : [], [wallet, tab, panel, hideAmounts, transactions, categories]);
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
    <Sheet title={tr("Создать")} ariaLabel={tr("Создать")} tone="ruby" className="nf-create launch37" right={<button type="button" className="grid h-11 w-11 place-items-center text-ink-2" aria-label={tr("Закрыть")} onClick={close}><X size={21} /></button>}>
      {wallet && <button type="button" className="create-wallet" onClick={choose}>
        <span className="launch-card" aria-hidden="true"><CardThumb look={wallet}/></span>
        <span className="min-w-0 flex-1 text-left">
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
            data-optic={a.tone} data-action-tone={a.icon}
            style={{ "--k": a.color, "--glyph-fill": "currentColor", "--glyph-fill-o": 0.25 } as CSSProperties}
          >
            <span className="optics-badge relative grid h-10 w-10 shrink-0 place-items-center rounded-[12px]" style={{ color: "var(--k)" }}>
              <MoneyMark kind={a.icon} />
            </span>
            <span className="relative min-w-0 text-subhead font-semibold leading-tight text-ink [overflow-wrap:anywhere]">{a.label}</span>
          </motion.button>
        ))}
      </div>
      <div className="launch-rows">
        <button type="button" className="launch-more" aria-label={tr("Другие способы")} aria-expanded={panel==="methods"}
          onClick={()=>{haptic();setPanel(panel==="methods"?null:"methods")}}>
          <span className="launch-symbol"><Facet name="spark" size={32}/></span><span><b>{tr("Другие способы")}</b>
            <small>{[tr("Чек"),tr("Голосом"),tr("Строкой"),tr("Повторить")].join(" · ")}</small></span><ChevronDown size={17}/>
        </button>
        {panel==="methods" && <div className="launch-methods">
          <button type="button" className="launch-scan" onClick={go(() => nav.sheet("receipt", {walletId}))}>
            <Facet name="diary" size={26} tone="silver"/><span>{tr("Сканировать чек")}</span><ChevronRight size={17}/>
          </button>
          <Segmented<typeof tab> className="create-tabs" size="sm" value={tab} onChange={setTab} options={[
            {value:"recent",label:tr("Повторить")}, {value:"line",label:tr("Строкой")}, {value:"voice",label:tr("Голосом")}
          ]}/>
        </div>}
        {panel!=="methods" && <button className="launch-more" type="button" aria-expanded={panel==="other"} aria-label={tr("Ещё")}
          onClick={()=>{haptic();setPanel(panel==="other"?null:"other")}}>
          <span className="launch-symbol"><Facet name="widgets" size={30}/></span><span><b>{tr("Ещё")}</b>
            <small>{[tr("Планы"),tr("Цели"),tr("Дела"),tr("Заметки")].join(" · ")}</small></span><ChevronDown size={17}/>
        </button>}
      </div>
      {panel==="other" && [tr("Финансы"), tr("Дела")].map((title,i) =>
        <section key={title} className="create-section">
          <h3>{title}</h3>
          <div className="create-actions">
            {(i ? MORE.slice(8) : MORE.slice(0,8)).map(a =>
              <button type="button" key={a.label} onClick={go(a.run)} className="create-action" aria-label={a.label}>
                <span><Facet name={a.icon} size={26} tone={a.tone}/></span><b>{a.label}</b>
              </button>)}
          </div>
        </section>)}
      {panel==="methods" && tab==="recent" && <div className="entry36-recent min-h-48 px-4">
        <p className="mb-3 text-footnote text-ink-2">{hideAmounts ? tr("Суммы скрыты") : recent.length || quick.length
          ? tr("Выберите запись, проверьте сумму и подтвердите.") : tr("На этом счёте пока нет записей для повтора.")}</p>
        {wallet && !hideAmounts && <div className="launch-repeats">
          {quick.map(f => {
            const category=categories.find(c=>c.id===f.categoryId)!;
            return <button key={f.id} type="button" className="create-repeat" onClick={go(()=>nav.sheet("composer", {
            walletId,kind:f.kind,categoryId:f.categoryId,note:f.note,amount:f.amount
          }))}>
            <IconChip name={category.icon} color={category.color} size={32}/><span className="min-w-0 flex-1 truncate">{f.title}</span>
            {f.amount && <span className="num">{formatMoney(f.kind==="income"?f.amount:-f.amount,{currency:wallet.currency,sign:"always"})}</span>}
          </button>})}
          {recent.map((draft,i) => {
            const c=categories.find(c=>c.id===draft.categoryId)!;
            return <button key={i} type="button" className="create-repeat" onClick={go(()=>nav.sheet("composer",draft))}>
              <IconChip name={c.icon} color={c.color} size={32}/><span className="min-w-0 flex-1 truncate">{draft.note || c.name}</span>
              <span className={draft.kind==="income"?"num text-positive":"num"}>{formatMoney(draft.kind==="income"?draft.amount:-draft.amount,{currency:wallet.currency,sign:"always"})}</span>
            </button>;
          })}
        </div>}
      </div>}
      {panel==="methods" && tab==="voice" && <VoiceLine walletId={walletId}/>}
      {panel==="methods" && tab==="line" && <div className="entry36-line min-h-48 px-4">
        <SmartLine walletId={walletId} onDone={close}/>
      </div>}
    </Sheet>
  );
}
