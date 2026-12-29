import { MoneyMark } from "../../ui/MoneyMark";
import { MoneyTitle } from "../../nav/NightTitle";
import { usePhone } from "../home/nightfall/City";
import { CardThumb, EditFace } from "../../ui/cardFace";
import { FinanceKicker } from "../../ui/FinanceOptics";
import { useMemo, useState, useRef, useLayoutEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Archive, ChevronDown, LifeBuoy, Plus, WalletCards } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { addDays, formatDate } from "../../lib/dates";
import { capitalSeries } from "../../lib/analytics";
import { monthlyTotals } from "../../lib/analytics";
import { toBase } from "../../lib/finance";
import { haptic } from "../../lib/haptics";
import { formatCompact, formatMoney } from "../../lib/money";
import { materialFor, walletKindInfo } from "../../store/catalog";
import { useAppData, useBalances, useLedger, useNetWorth, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { Wallet } from "../../store/types";
import { nav, useUI } from "../../store/ui";
import { Screen } from "../../nav/Screen";
import { LineChart } from "../../charts/LineChart";
import { useWidth } from "../../charts/util";
import { iconByName } from "../../ui/icons";
import { AnimatedMoney, Money } from "../../ui/Money";
import { spring } from "../../ui/motion";
import { Button, EmptyState, Group, IconButton, Row } from "../../ui/primitives";
import { MoneyHeader } from "../../nav/MoneySwitch";
import { CARD_RATIO, WalletCard } from "../../ui/WalletCard";
import { OpticalGlyph } from "../../ui/OpticalGlyph";
import { tr } from "../../i18n/i18n";

const SHORTCUTS = [
  { route: "budgets", icon: "analytics", label: tr("Бюджеты") },
  { route: "plans", icon: "forecast", label: tr("Планы") },
  { route: "goals", icon: "target", label: tr("Цели") },
  { route: "debts", icon: "debt", label: tr("Долги") },
  { route: "subscriptions", icon: "recurring", label: tr("Подписки") },
] as const;

export function WalletsScreen() {
  const mobile = usePhone();
  const wallets = useData((s) => s.wallets);
  const base = useData((s) => s.settings.baseCurrency);
  const hidden = useData((s) => s.settings.hideAmounts);
  const live = wallets.filter((w) => !w.archived);
  const archived = wallets.filter((w) => w.archived);
  const [showArchive, setShowArchive] = useState(false);

  return (
    <Screen title={tr("Деньги")} className="optics-view fin-view" header={<MoneyHeader current="wallets" />} actions={<IconButton icon={Plus} label={tr("Новый кошелёк")} onClick={() => nav.sheet("wallet")} />}>

      {live.length === 0 ? (
        <EmptyState icon={WalletCards} title={tr("Нет кошельков")} text={tr("Добавьте карту, наличные или накопительный счёт.")} action={<Button size="md" icon={Plus} onClick={() => nav.sheet("wallet")}>{tr("Добавить кошелёк")}</Button>} />
      ) : (
        <CardPager wallets={live} base={base} hidden={hidden} />
      )}

      <nav aria-label={tr("Финансы")} className="account36-tools mx-4 mt-3 flex flex-wrap gap-1 rounded-[16px] border border-line p-1">
        {SHORTCUTS.map(({ route, icon, label }) => (
          <button key={route} type="button" onClick={() => { haptic(); nav.push(route); }}
            className="flex min-h-11 min-w-11 grow items-center justify-center gap-1.5 rounded-xl px-1 text-footnote font-medium hover:bg-surface-press active:bg-surface-press max-[359px]:basis-[29%]">
            <span className="hidden text-accent-ink sm:block"><OpticalGlyph name={icon} size={18} /></span>
            {label}
          </button>
        ))}
      </nav>
      {mobile && <Overview />}
      {mobile && <MoneyTitle />}
      <TotalBlock />
      {!mobile && <Overview />}
      <Cushion />

      {archived.length > 0 && (
        <div className="mt-6">
          <button type="button" onClick={() => setShowArchive((v) => !v)} className="flex w-full items-center gap-2 px-5 py-2 text-subhead font-medium text-ink-2">
            <Archive size={16} />{tr("Архив ·")}{" "}{archived.length}
            <ChevronDown size={16} className={cn("transition-transform", showArchive && "rotate-180")} />
          </button>
          {showArchive && (
            <Group>
              {archived.map((w) => (
                <Row key={w.id} iconName={walletKindInfo(w.kind).icon} title={w.name} subtitle={tr("В архиве")} chevron onClick={() => nav.push("wallet", { id: w.id })} />
              ))}
            </Group>
          )}
        </div>
      )}
    </Screen>
  );
}

/** «Всего на счетах» in large figures and how it moved in 90 days; drag the line to look back. */
function TotalBlock() {
  const nw = useNetWorth();
  const data = useAppData();
  const balances = useBalances();
  const today = useToday();
  const base = data.settings.baseCurrency;
  const [scrub, setScrub] = useState<number | null>(null);
  const series = useMemo(() => capitalSeries(data, balances, addDays(today, -89), today), [data, balances, today]);
  const startOfWindow = series[0]?.value ?? 0;
  const shown = scrub !== null ? series[scrub] : null;
  const delta = (shown?.value ?? nw.total) - startOfWindow;

  return (
    <section className="signature-panel fin-rim fin-chart-grid mx-4 mt-3 px-4 pb-2 pt-4">
      <FinanceKicker icon="accounts">{shown ? formatDate(shown.day, { year: "auto" }) : tr("Чистый капитал")}</FinanceKicker>
      <div className="mt-0.5 text-[clamp(31px,10vw,44px)] leading-[1.05]">
        {shown ? <Money value={shown.value} currency={base} variant="hero" privacy className="!whitespace-normal [overflow-wrap:anywhere]" /> : <AnimatedMoney value={nw.total} currency={base} variant="hero" privacy className="!whitespace-normal [overflow-wrap:anywhere]" />}
      </div>
      {!data.settings.hideAmounts && <><div className={cn("mt-1 text-footnote font-medium tnum", delta >= 0 ? "text-positive" : "text-negative")}>
        {delta >= 0 ? "+" : "−"}
        {formatMoney(Math.abs(delta), { currency: base })} <span className="font-normal text-ink-3">{shown ? tr("с начала периода") : tr("за 90 дней")}</span>
      </div>
      <div className="fin-chart-surface mt-1">
        <LineChart points={series.map((p) => ({ value: p.value }))} height={71} color="var(--accent-ink)" onScrub={setScrub} formatValue={(v) => formatCompact(v)} ariaLabel={tr("Капитал за 90 дней")} padY={10} />
      </div></>}
      {nw.missing.length > 0 && (
        <button type="button" onClick={() => nav.push("currencies")} className="mt-1 text-footnote text-warning">{tr("Без учёта")}{" "}{nw.missing.join(", ")}{tr(": задайте курс →")}</button>
      )}
    </section>
  );
}

/**
 * The cards one at a time, the next ones peeking out behind: swipe to go
 * through them, tap the card in front to open it. Under the cards, the
 * three things most often done with an account.
 */
function CardPager({ wallets, base, hidden }: { wallets: Wallet[]; base: string; hidden: boolean }) {
  const balances = useBalances();
  const [ref, width] = useWidth<HTMLDivElement>();
  const homeIndex = useUI(s => s.homeCardIndex);
  const i = Math.max(0,homeIndex-1);
  const mobile = usePhone();
  const [touched, setTouched] = useState(false);
  const reduce = useReducedMotion();
  const animations = useData((s) => s.settings.animations) && !reduce;
  const at = Math.min(i, wallets.length - 1);
  const w = wallets[at];
  const cardH = width / CARD_RATIO;
  const go = (n: number) => {
    const next = Math.max(0, Math.min(wallets.length - 1, n));
    if (next !== at) { haptic(); setTouched(true); }
    useUI.getState().setHomeCardIndex(wallets.length > 1 ? next+1 : 0);
  };
  const track = useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const rail = track.current;
    const target = rail?.children[at] as HTMLElement | undefined;
    if (!rail || !target || rail.scrollWidth <= rail.clientWidth) return;
    rail.scrollTo({left:target.offsetLeft + (target.offsetWidth - rail.clientWidth)/2,behavior:animations && touched ? "smooth" : "auto"});
  },[at,animations,touched,wallets.length]);
  const behind = mobile ? [] : wallets.slice(at + 1, at + 3);

  return (
    <section className="nf-card-pager mt-5">
      <div ref={ref} className="relative mx-5 lg:mx-auto lg:max-w-[520px]" style={{ height: cardH ? cardH + behind.length * 14 : undefined }}>
        {width > 0 &&
          behind
            .map((b, k) => (
              <motion.div
                key={b.id}
                aria-hidden="true"
                className="absolute inset-x-0 rounded-[22px]"
                initial={false}
                animate={{ y: 0, scale: 1 - (k + 1) * 0.06, opacity: 1 - (k + 1) * 0.25 }}
                transition={animations ? spring.smooth : { duration: 0 }}
                style={{ top: 0, height: cardH, background: materialFor(b).background, transformOrigin: "50% 0%", zIndex: 2 - k, boxShadow: "0 -1px 0 rgba(255,255,255,0.18) inset" }}
              />
            ))
            .reverse()}
        {width > 0 && (
          <AnimatePresence initial={false} mode="popLayout">
            <motion.button
              key={w.id}
              type="button"
              aria-label={w.name}
              data-fin-motion={animations && touched}
              className="absolute inset-x-0 block text-left"
              style={{ top: behind.length * 14, zIndex: 5 }}
              initial={animations ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: animations ? .28 : 0 }}
              drag={wallets.length > 1 ? "x" : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={animations ? 0.28 : 0}
              onDragEnd={(_, info) => {
                if (info.offset.x < -50 || info.velocity.x < -400) go(at + 1);
                else if (info.offset.x > 50 || info.velocity.x > 400) go(at - 1);
              }}
              whileTap={animations ? { scale: 0.985 } : undefined}
              onClick={(e) => {
                haptic();
                const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                nav.push("wallet", { id: w.id, from: { x: r.x, y: r.y, w: r.width, h: cardH } });
              }}
            >
              <WalletCard
                className="fin-wallet-surface"
                title={w.name}
                subtitle={walletKindInfo(w.kind).label}
                icon={iconByName(walletKindInfo(w.kind).icon)}
                ident={w.ident}
                amount={balances[w.id] ?? 0}
                currency={w.currency}
                material={materialFor(w)}
                hidden={hidden}
                badge={w.currency !== base ? w.currency : undefined}
              />
            </motion.button>
          </AnimatePresence>
        )}
      </div>

      {wallets.length > 1 && (
        <div ref={track} className="fin-wallet-pagination mt-3" role="group" aria-label={tr("Все счета")}>
          {wallets.map((x, k) => (
            <button type="button" key={x.id} aria-label={tr("Счёт") + ": " + x.name} aria-pressed={k === at} onClick={() => go(k)}><CardThumb look={x}/></button>
          ))}
        </div>
      )}

      <div className="flex justify-center"><EditFace id={w.id} /></div>
      <div className="fin-mini-actions mx-4 mt-2">
        {[
          { label: tr("Пополнить"), icon: "income" as const, tone: "fin-tone-income", run: () => nav.sheet("composer", { kind: "income", walletId: w.id }) },
          { label: tr("Перевод"), icon: "transfer" as const, tone: "fin-tone-transfer", run: () => nav.sheet("composer", { kind: "transfer", walletId: w.id }) },
          { label: tr("Операции"), icon: "history" as const, tone: "fin-ruby", run: () => {
            const ui=useUI.getState();
            ui.setTxFilter({walletId:w.id},true);
            ui.popToRoot("transactions");
            ui.setTab("transactions");
          } }
        ].map((a) => (
          <motion.button
            key={a.label}
            type="button"
            onClick={() => {
              haptic();
              a.run();
            }}
            className={cn("fin-control flex flex-col items-center justify-center rounded-[17px]", a.tone)}
          >
            <MoneyMark kind={a.icon} />
            <span className="text-caption font-medium">{a.label}</span>
          </motion.button>
        ))}
      </div>
    </section>
  );
}

/** Every account in one short list, then what sits in goals and debts. */
function Overview() {
  const hidden = useData(s=>s.settings.hideAmounts);
  const nw = useNetWorth();
  const wallets = useData((s) => s.wallets);
  const base = useData((s) => s.settings.baseCurrency);
  const balances = useBalances();
  const live = wallets.filter((w) => !w.archived);
  if (!live.length) return null;
  return (
    <div className="mt-7 flex flex-col gap-5">
      <Group className="fin-account-list flow-accounts" header={<span className="flex flex-wrap items-baseline justify-between gap-2 text-headline font-semibold text-ink">
        <span>{tr("Все счета")}</span><Money value={nw.wallets} currency={base} />
      </span>}>
        {[...live].sort((a,b) => Number(a.kind === "savings" || a.kind === "investment") - Number(b.kind === "savings" || b.kind === "investment")).map((w) => (
          <Row
            key={w.id}
            leading={
              <CardThumb look={w} />
            }
            title={w.name}
            subtitle={!w.includeInTotal ? tr("Вне общего баланса") : !hidden && w.ident ? `•••• ${w.ident}` : undefined}
            value={<Money value={balances[w.id] ?? 0} currency={w.currency} privacy className="font-semibold text-ink" />}
            onClick={() => nav.push("wallet", { id: w.id })}
          />
        ))}
      </Group>
      <div className="grid grid-cols-3 gap-2 px-4">
        <Stat label={tr("В целях")} value={nw.goals} currency={base} onClick={() => nav.push("goals")} />
        <Stat label={tr("Вам должны")} value={nw.receivables} currency={base} onClick={() => nav.push("debts")} />
        <Stat label={tr("Вы должны")} value={-nw.liabilities} currency={base} onClick={() => nav.push("debts")} />
      </div>
    </div>
  );
}

function Stat({ label, value, currency, onClick }: { label: string; value: number; currency: string; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick} className="fin-rim fin-quiet min-w-0 rounded-[18px] px-3 py-3 text-left active:bg-surface-press">
      <div className="truncate text-caption font-medium text-ink-2">{label}</div>
      <Money value={value} currency={currency} privacy className="fin-money-display mt-0.5 block text-subhead font-semibold" />
    </button>
  );
}

function Cushion() {
  const data = useAppData();
  const balances = useBalances();
  const { entries } = useLedger();
  const today = useToday();
  const info = useMemo(() => {
    const months = monthlyTotals(entries, today, 4).slice(0, 3).filter((m) => m.expense > 0);
    if (!months.length) return null;
    const avg = months.reduce((s, m) => s + m.expense, 0) / months.length;
    let reserve = 0;
    for (const w of data.wallets) {
      if (w.archived || !w.includeInTotal || w.kind !== "savings") continue;
      const converted = toBase(balances[w.id] ?? 0,w.currency,data.settings);
      if (converted === null) return null;
      reserve += converted;
    }
    return { avg, reserve, months: avg ? reserve / avg : 0 };
  }, [data, balances, entries, today]);
  if (!info || data.settings.hideAmounts) return null;
  const m = Math.round(info.months * 10) / 10;
  const tone = m >= 6 ? "positive" : m >= 3 ? undefined : "warning";
  const base = data.settings.baseCurrency;
  return (
    <div className="mt-7">
      <Group footer={tr("Накопительные счета против средних расходов за 3 месяца ({0} в месяц). Рекомендуемый запас — 3–6 месяцев.", formatMoney(Math.round(info.avg), { currency: base }))}>
        <Row
          icon={LifeBuoy}
          iconTone={tone}
          title={tr("Финансовая подушка")}
          subtitle={info.reserve > 0 ? tr("Хватит на {0} мес. обычной жизни", String(m).replace(".", ",")) : tr("Отметьте накопительные счета типом «Накопления»")}
          value={<Money value={Math.round(info.reserve)} currency={base} privacy />}
        />
      </Group>
    </div>
  );
}
