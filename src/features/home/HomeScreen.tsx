import { showcase, exitShowcase } from "../../store/showcase";
import { usePrivateText } from "../../ui/privateText";
import { coverImage, goalCover, goalPercent } from "../goals/presentation";
import { useMemo, useState } from "react";
import { Banknote, ChevronDown, ListChecks, ReceiptText, Search, SlidersHorizontal, Sparkles, Target } from "../../ui/glyphs";
import { formatDate } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import { goalInfo, goalSaved } from "../../lib/finance";
import { useBalances, useEnvelopes, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav, useUI } from "../../store/ui";
import { Screen } from "../../nav/Screen";
import { Wordmark } from "../../ui/Brand";
import { Money } from "../../ui/Money";
import { introActive, Reveal } from "../../ui/intro";
import { Avatar, Group, IconButton, IconChip, ProgressBar, SectionHeader, Toggle } from "../../ui/primitives";
import { Sheet } from "../../ui/Sheet";
import type { HomeBlock } from "../../store/types";
import { TxRow, usePresentCtx } from "../transactions/TxRow";
import { useCardModels } from "./WalletCarousel";
import { HomeHero } from "./HomeHero";
import { IncomeCard } from "./Incomes";
import { HomeFeed } from "./HomeCards";
import { HomeToday } from "../planner/HomeToday";
import { tr } from "../../i18n/i18n";

export function HomeScreen() {
  const name = useData((s) => s.settings.name);
  const [intro] = useState(introActive);

  return (
    <Screen
      header={
        <Reveal intro={intro} delay={0.55} y={-6} className="flex w-full items-center justify-between">
          {showcase ? <button type="button" className="min-h-11 font-semibold" onClick={exitShowcase}>{tr("Выйти из демо")}</button> : <Wordmark className="lg:invisible" />}
          <div className="horizon-tools flex items-center">
            <IconButton icon={Sparkles} label={tr("Спросить Ardessa")} variant="plain" size={44} iconSize={20} onClick={() => nav.push("assistant", {})} />
            <IconButton icon={Search} label={tr("Поиск")} variant="plain" size={44} iconSize={20} onClick={() => nav.sheet("search")} />
            <button type="button" aria-label={tr("Настройки и профиль")} onClick={() => nav.push("settings")} className="grid h-11 w-11 place-items-center rounded-full active:opacity-70">
              <Avatar name={name || tr("Я")} size={36} />
            </button>
          </div>
        </Reveal>
      }
    >
      <Reveal intro={intro} delay={0.7} y={14}>
        <HomeHero />
      </Reveal>

      <Reveal intro={intro} delay={0.95} y={12}>
        <HomeBlocks />
      </Reveal>
    </Screen>
  );
}

/** The blocks under the quick actions; any of them can be hidden in «Настроить главную». */
function HomeBlocks() {
  const hidden = useData((s) => s.settings.homeHidden);
  const blocks = useOrderedBlocks();
  return (
    <div className="home-bento-blocks">
      {blocks.map(({ id, Component }) => !hidden?.includes(id) && <Component key={id} />)}
      <div className="home-bento-foot mt-8 flex justify-center">
        <button type="button" onClick={() => nav.sheet("homeLayout")} className="flex h-11 items-center gap-2 rounded-full px-4 text-footnote font-medium text-ink-2 active:bg-surface-press">
          <SlidersHorizontal size={15} strokeWidth={2} />{tr("Настроить главную")}</button>
      </div>
    </div>
  );
}

const HOME_BLOCKS = [
  { id: "recent", title: tr("Последние операции"), subtitle: tr("Три последние записи"), icon: ReceiptText, Component: RecentOperations },
  { id: "goal", title: tr("Цель"), subtitle: tr("Главная цель и её прогресс"), icon: Target, Component: PrimaryGoal },
  { id: "today", title: tr("Сегодня и скоро"), subtitle: tr("Дела дня и платежи на неделю"), icon: ListChecks, Component: HomeToday },
  { id: "feed", title: tr("Важное"), subtitle: tr("Итоги месяца, копия данных, подсказки"), icon: Sparkles, Component: HomeFeed },
  { id: "income", title: tr("Доходы месяца"), subtitle: tr("Выплаты"), icon: Banknote, Component: IncomeCard }
] as const;

function useOrderedBlocks() {
  const order = useData(s => s.settings.homeOrder);
  if (!Array.isArray(order)) return HOME_BLOCKS;
  const rank = (id: HomeBlock) => order.includes(id) ? order.indexOf(id) : order.length;
  return [...HOME_BLOCKS].sort((a,b) => rank(a.id) - rank(b.id));
}

export function HomeLayoutSheet() {
  const blocks = useOrderedBlocks();
  const weekend = useData(s => s.settings.weekendBrief);
  const move = (i: number, step: number) => {
    const homeOrder = blocks.map(b => b.id);
    [homeOrder[i], homeOrder[i+step]] = [homeOrder[i+step], homeOrder[i]];
    update({ homeOrder });
  };
  const hidden = useData((s) => s.settings.homeHidden ?? []);
  const update = useData((s) => s.updateSettings);
  return (
    <Sheet title={tr("Главная")} ariaLabel={tr("Настроить главную")}>
      <p className="px-6 pb-4 text-center text-footnote text-ink-2">{tr("Выберите разделы и их порядок.")}</p>
      <div className="mx-4 mb-4 grid grid-cols-2 gap-3">
        <button type="button" className="tile flex min-h-14 items-center justify-center gap-2 rounded-[16px] px-2 text-subhead font-semibold"
          onClick={()=>update({homeHidden:["today","feed"],homeOrder:["income","recent","goal","today","feed"]})}>
          <Banknote size={18}/>{tr("Только деньги")}
        </button>
        <button type="button" className="tile flex min-h-14 items-center justify-center gap-2 rounded-[16px] px-2 text-subhead font-semibold"
          onClick={()=>update({homeHidden:[],homeOrder:["today","recent","income","goal","feed"]})}>
          <ListChecks size={18}/>{tr("Мой день")}
        </button>
      </div>
      <Group>
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-body">{tr("Планы на выходные по пятницам")}</span>
          <Toggle label={tr("Планы на выходные по пятницам")} checked={!!weekend} onChange={weekendBrief => update({ weekendBrief })} />
        </div>
        {blocks.map((b, i) => (
          <div key={b.id} className="flex min-h-[58px] items-center gap-1.5 px-3 py-2.5">
            <IconChip icon={b.icon} size={30} />
            <div className="min-w-0 flex-1">
              <div className="text-body text-ink">{b.title}</div>
              <div className="text-footnote text-ink-2">{b.subtitle}</div>
            </div>
            <div className="flex">
              <button type="button" className="grid h-11 w-11 place-items-center disabled:opacity-20" aria-label={tr("Выше: {0}", b.title)} disabled={!i} onClick={() => move(i,-1)}><ChevronDown size={18} className="rotate-180" /></button>
              <button type="button" className="grid h-11 w-11 place-items-center disabled:opacity-20" aria-label={tr("Ниже: {0}", b.title)} disabled={i === blocks.length - 1} onClick={() => move(i,1)}><ChevronDown size={18} /></button>
            </div>
            <Toggle
              checked={!hidden.includes(b.id)}
              label={b.title}
              onChange={(on) => update({ homeHidden: on ? hidden.filter((h) => h !== b.id) : [...hidden, b.id] })}
            />
          </div>
        ))}
      </Group>
    </Sheet>
  );
}

function RecentOperations() {
  const transactions = useData((s) => s.transactions);
  const ctx = usePresentCtx();
  const cards = useCardModels();
  const index = useUI(s => s.homeCardIndex);
  const id = cards[Math.min(index, cards.length - 1)]?.walletId;
  const recent = useMemo(() => transactions
    .filter(tx => !id || tx.walletId === id || tx.toWalletId === id)
    .sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 3), [transactions, id]);
  return (
    <div className="nf-recent mt-5">
      <SectionHeader title={tr("Последние операции")} action={recent.length ? { label: tr("Все"), onClick: () => id ? nav.push("wallet", { id }) : nav.tab("transactions") } : undefined} />
      {recent.length ? (
        <Group>
          {recent.map((tx) => (
            <TxRow key={tx.id} tx={tx} ctx={ctx} onOpen={(t) => nav.sheet("tx", { id: t.id })} />
          ))}
        </Group>
      ) : (
        <div className="mx-4 rounded-lg border border-dashed border-line-strong px-4 py-7 text-center text-subhead text-ink-2">{tr("Здесь появятся ваши операции. Начните с кнопок выше.")}</div>
      )}
    </div>
  );
}

function PrimaryGoal() {
  const display = usePrivateText();
  const hidden = useData(s => s.settings.hideAmounts);
  const goals = useData((s) => s.goals);
  const balances = useBalances();
  const env = useEnvelopes();
  const today = useToday();
  const goal = useMemo(() => {
    const live = goals.filter((g) => !g.archived);
    return live.find((g) => g.primary) ?? live.sort((a, b) => (a.deadline ?? "9999") < (b.deadline ?? "9999") ? -1 : 1)[0];
  }, [goals]);
  if (!goal) return null;
  const info = goalInfo(goal, goalSaved(goal, env, balances), today);
  return (
    <div className="mt-8">
      <SectionHeader title={tr("Цель")} action={{ label: tr("Все цели"), onClick: () => nav.push("goals") }} />
      <div className="horizon-goal home-target on-dark mx-4 rounded-[22px]">
        <div aria-hidden className="absolute inset-0 -z-10 bg-cover bg-center" style={{ backgroundImage:
          "linear-gradient(90deg, #020611bd, #02061134), linear-gradient(0deg,#020611ec, #02061122 95%), " + coverImage(goalCover(goal), goal.color ?? "#423872") }} />
        <button
          type="button"
          onClick={() => nav.push("goal", { id: goal.id })}
          className="relative block w-full px-4 py-4 text-left active:opacity-80"
        >
          <div className="flex items-center gap-3">
            <IconChip name={goal.icon} tone="accent" size={40} />
            <div className="min-w-0 flex-1">
              <div className="text-title-3 font-semibold leading-tight [overflow-wrap:anywhere]">{display(goal.name)}</div>
              <div className="text-footnote text-ink-2">
                {info.done ? tr("Цель достигнута") : goal.deadline ? tr("до {0}", formatDate(goal.deadline, { year: "auto" })) : tr("без срока")}
                {!hidden && info.monthly && !info.done ? tr(" · {0} в месяц", formatMoney(info.monthly, { currency: goal.currency })) : ""}
              </div>
            </div>
            {!hidden && <div className="target-percent text-right">

              <div className="text-title-3 font-semibold tracking-[-0.03em] tnum">
                {goalPercent(info.progress)}
              </div>
            </div>}
          </div>
          {!hidden && <ProgressBar value={info.progress} className="horizon-target-bar !mt-10" tone={info.done ? "positive" : "ink"} color={info.done ? undefined : goal.color} />}
          <div className="mt-2 flex flex-wrap justify-between gap-x-2 text-footnote text-ink-2">
            <Money value={info.saved} currency={goal.currency} privacy />
            <Money value={goal.target} currency={goal.currency} />
          </div>
        </button>
        {!info.done && <div className="px-4 pb-3">
          <button
            type="button"
            onClick={() => nav.sheet("goalMoney", { goalId: goal.id, direction: "deposit" })}
            className="horizon-deposit relative flex min-h-11 w-full items-center justify-center rounded-[14px] px-3 text-subhead font-semibold text-white"
          >
            {tr("Отложить")}
          </button>
        </div>}
      </div>
    </div>
  );
}
