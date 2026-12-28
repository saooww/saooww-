import { FinanceLinks } from "../../ui/FinanceLink";
import { showcase, exitShowcase } from "../../store/showcase";
import "./profile.css";
import { Personal } from "./Personal";
import { profileShortcuts } from "./shortcuts";
import { profileSum } from "./profileTools";
import { usePrivateText } from "../../ui/privateText";
import { isEmbedded } from "../../lib/backupFile";
import { goalPercent, coverImage, goalCover } from "../goals/presentation";
import { Fragment, useMemo } from "react";
import { entriesBetween, sleepStats } from "../../lib/sleep";
import { BookOpen, ChartColumn, ChevronRight, Moon, Palette, Smartphone, FlaskConical, Search, Settings } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { capitalForecast } from "../../lib/analytics";
import { budgetStates } from "../../lib/insights";
import { goalInfo, goalSaved, toBase } from "../../lib/finance";
import { debtPeople } from "../../lib/debts";
import { formatMoney } from "../../lib/money";
import { monthlyEquivalent } from "../../lib/recurrence";
import { MONTHS_GEN, addDays, parseDay, pluralN } from "../../lib/dates";
import { useAppData, useBalances, useEnvelopes, useLedger, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { LifeScreen as Screen } from "../planner/LifeScreen";
import { Avatar, Button, Group, IconButton, Row } from "../../ui/primitives";
import { getLang, locale, tr } from "../../i18n/i18n";
import { usePhone } from "../home/nightfall/City";
import { ProgressPanel } from "./ProgressPanel";
import { OpticalGlyph, type OpticalGlyphName } from "../../ui/OpticalGlyph";
import { Money } from "../../ui/Money";



export function MoreScreen() {
  const mobile = usePhone();
  const display = usePrivateText();
  const data = useAppData();
  const { entries, skipped } = useLedger();
  const balances = useBalances();
  const env = useEnvelopes();
  const today = useToday();
  const demo = useData((s) => s.meta.demo);
  const sleep = useData((s) => s.sleep);
  const name = useData((s) => s.settings.name);
  const choices = profileShortcuts();
  const quick = choices.find(c => c.key === data.settings.profileShortcut) ?? choices[0];
  const shortcuts = [
    {key:"palette", title:tr("Оформление"), icon:Palette, go:()=>nav.push("settings",{ section:"palette" })},
    ...(!isEmbedded() ? [{key:"widgets", title:tr("Виджеты"), icon:Smartphone, go:()=>nav.push("settings",{section:"widgets"})}] : []),
    quick
  ];
  const createdAt = useData((s) => s.meta.createdAt);
  const since = !createdAt ? "" : getLang() === "ru" ? `${MONTHS_GEN[parseDay(createdAt.slice(0, 10)).getMonth()]} ${createdAt.slice(0, 4)}` : new Intl.DateTimeFormat(locale(), { month: "long", year: "numeric" }).format(parseDay(createdAt.slice(0, 10)));

  const s = useMemo(() => {
    const goals = data.goals.filter((g) => !g.archived);
    const goalProgress = goals.length ? goals.reduce((acc, g) => acc + goalInfo(g, goalSaved(g, env, balances), today).progress, 0) / goals.length : 0;
    const budgets = budgetStates(data, entries, today);
    const over = budgets.filter((b) => b.level === "over").length;
    const sorted = budgets.sort((a,b) => b.progress - a.progress);
    const tight = sorted.find(b => b.level === "over") ?? sorted.find(b => b.risk) ?? sorted[0];
    const near = budgets.filter((b) => b.level === "near").length;
    const subs = data.recurring.filter((r) => r.active && r.kind === "expense");
    const monthly = profileSum(subs.map(r => {
      const cur = data.wallets.find(w => w.id === r.walletId)?.currency;
      return cur ? toBase(monthlyEquivalent(r), cur, data.settings) : null;
    }));
    const debts = debtPeople(data.debts, data.transactions, today).filter(p => !p.closed);
    const owedToMe = profileSum(debts.map(p => toBase(p.toMe, p.currency, data.settings)));
    const iOwe = profileSum(debts.map(p => toBase(p.fromMe, p.currency, data.settings)));
    const plans = data.plans.filter((p) => p.status === "planned" && p.date >= today).length;
    return { tight, goals: goals.length, goalProgress, budgets: budgets.length, over, near, monthly, subs: subs.length, owedToMe, iOwe, debtCount: debts.length, plans };
  }, [data, entries, balances, env, today]);

  const projection = useMemo(() => mobile && !data.settings.hideAmounts ? capitalForecast(data, balances, entries, today) : undefined, [mobile, data, balances, entries, today]);
  const partial = !!skipped || !!projection?.missingRates.length;
  const debtIncomplete = s.owedToMe === null || s.iOwe === null;
  const incomplete = partial || debtIncomplete || s.monthly === null;
  const budgetName = s.tight?.categoryId ? data.categories.find(c => c.id === s.tight.categoryId)?.name : tr("Общий бюджет");
  const order = ["target", "forecast", "analytics", "debt", "recurring", "categories"];

  const focus = data.goals.find(g => !g.archived && g.primary) ?? data.goals.find(g => !g.archived);
  const focusInfo = focus && goalInfo(focus, goalSaved(focus, env, balances), today);

  const sleepSub = useMemo(() => {
    const week = entriesBetween(sleep, addDays(today, -6), today);
    if (!week.length) return tr("Режим и самочувствие");
    const m = Math.round(sleepStats(week).avgMin);
    return tr("{0} ч {1} мин в среднем", Math.floor(m / 60), m % 60);
  }, [sleep, today]);

  return (
    <Screen title={tr("Профиль")} large actions={<IconButton icon={Search} label={tr("Поиск")} onClick={() => nav.sheet("search")} />}>
      <button type="button" className={cn("profile-identity", mobile ? "nf-banner personal-profile w-full" : "af-life-pass")} aria-label={tr("Настройки и профиль")} onClick={() => nav.push("settings")}>
        <span className="profile-portrait"><Avatar name={display(name) || tr("Я")} size={50} /></span>
        <span className="profile-identity-name font-display">{display(name) || tr("Ваш профиль")}</span>
        <span className="text-footnote text-white/85">{demo ? tr("Демонстрационные данные") : since ? tr("В Ardessa с {0}", since) : tr("Имя, оформление, данные")}</span>
        <span className="profile-change"><Settings size={19} /></span>
      </button>
      <div className="nf-content profile-space">
      <nav className="profile-quick" aria-label={tr("Быстрые действия")}>
        {shortcuts.map(({key, title, icon: Icon, go}) => <button key={key} type="button" onClick={go}>
          <Icon size={20} /><span>{title}</span>
        </button>)}
      </nav>
      <FinanceLinks />
      <Personal data={data} today={today} balances={balances} env={env} />
      <div className="mt-5 flex flex-col gap-5">
        <div className="af-life-deck grid grid-cols-2 gap-2.5 px-4">
          {[
            { glyph: "target", hue: "mint", title: tr("Цели"), sub: s.goals ? data.settings.hideAmounts ? "••••" : tr("{0} · {1}%", s.goals, Math.round(s.goalProgress * 100)) : tr("Квартира, отпуск"), tone: "", go: () => nav.push("goals") },
            {
              glyph: "debt", hue: "amber",
              title: tr("Долги"),
              sub: s.debtCount ? data.settings.hideAmounts ? "••••" : debtIncomplete ? tr("Неполные данные") : [s.owedToMe ? tr("вам {0}", formatMoney(s.owedToMe, { currency: data.settings.baseCurrency })) : "", s.iOwe ? tr("вы {0}", formatMoney(s.iOwe, { currency: data.settings.baseCurrency })) : ""].filter(Boolean).join(" · ") : tr("Кто кому и сколько"),
              tone: "",
              go: () => nav.push("debts")
            },
            {
              glyph: "analytics", hue: "indigo",
              title: tr("Бюджеты"),
              sub: s.budgets && data.settings.hideAmounts ? "••••" : s.budgets && skipped ? tr("Неполные данные") : s.budgets ? (s.over ? tr("{0} превышен{1}", s.over, s.over > 1 ? "о" : "") : s.tight?.risk ? tr("риск превысить лимит") : s.near ? tr("{0} близко к лимиту", s.near) : tr("всё в норме")) : tr("Лимиты"),
              tone: skipped || data.settings.hideAmounts ? "" : s.over ? "text-negative" : s.near || s.tight?.risk ? "text-warning" : "",
              go: () => nav.push("budgets")
            },
            { glyph: "recurring", hue: "violet", title: tr("Подписки"), sub: s.subs ? data.settings.hideAmounts ? "••••" : s.monthly === null ? tr("Неполные данные") : tr("{0} в месяц", formatMoney(s.monthly, { currency: data.settings.baseCurrency })) : tr("Регулярные списания"), tone: "", go: () => nav.push("subscriptions") },
            { glyph: "forecast", hue: "indigo", title: tr("Планы"), sub: s.plans ? pluralN(s.plans, ["операция", "операции", "операций"]) : tr("Покупки и прогноз"), tone: "", go: () => nav.push("plans") },
            { glyph: "categories", hue: "amber", title: tr("Категории"), sub: tr("{0} штук", data.categories.filter((c) => !c.archived).length), tone: "", go: () => nav.push("categories") }
          ].sort((a,b) => mobile ? order.indexOf(a.glyph) - order.indexOf(b.glyph) : 0).map((t) => (
            <Fragment key={t.title}>
            {mobile && t.glyph === "forecast" && <>
              <h2 className="mb-1 mt-2 text-headline font-semibold">{tr("Финансы")}</h2>
              {incomplete && <button type="button" className="min-h-11 text-left text-footnote text-warning" onClick={()=>nav.push("currencies")}>
                {tr("Часть сумм не учтена")} {tr("— нет курса валюты →")}
              </button>}
            </>}
            <button type="button" data-module={t.glyph} style={t.glyph === "target" && focus ? {backgroundImage:"linear-gradient(90deg,#030710df,#05071130),linear-gradient(0deg,#02050acc,transparent 65%),"+coverImage(goalCover(focus),focus.color ?? "#543e6d"), backgroundSize:"cover", backgroundPosition:"65% center",color:"white"} : undefined} onClick={t.go} data-life-hue={t.hue} className="af-life-module panel relative flex min-h-[116px] flex-col justify-between rounded-[22px] p-3.5 text-left active:opacity-80">
              <span className="af-life-module-icon grid h-10 w-10 place-items-center rounded-[14px] text-ink">
                <OpticalGlyph name={t.glyph as OpticalGlyphName} size={23} />
              </span>
              {t.glyph === "target" && focus && focusInfo ? (
                <span className="block min-w-0">
                  <span className="block text-caption text-ink-2">{t.title}</span>
                  <span className="mt-1 block text-headline font-semibold [overflow-wrap:anywhere]">{display(focus.name)}</span>
                  <span className="mt-2 flex flex-wrap items-center justify-between gap-1 text-footnote">
                    <span><Money value={focusInfo.saved} currency={focus.currency} privacy /> {tr("из")} <Money value={focus.target} currency={focus.currency} privacy /></span>
                    {!data.settings.hideAmounts && <b>{goalPercent(focusInfo.progress)}</b>}
                  </span>
                  {!data.settings.hideAmounts && <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/20"><span className="block h-full rounded-full bg-accent" style={{width: Math.max(0, Math.min(100, focusInfo.progress * 100)) + "%"}} /></span>}
                </span>
              ) : <span className="nf-profile-label">
                <span className="min-w-0">
                  <span className="block text-callout font-bold">{t.title}</span>
                  <span className={`block break-words text-caption ${t.tone || "text-ink-2"}`}>{t.glyph === "forecast" && projection && !partial ? tr("Прогноз на конец месяца") : t.glyph === "analytics" && mobile && !data.settings.hideAmounts && s.tight && budgetName ? [display(budgetName), t.sub].join(" · ") : t.sub}</span>
                </span>
                {t.glyph === "forecast" && projection && !partial && <Money value={projection.cashEnd} currency={data.settings.baseCurrency} className={cn("text-subhead font-semibold", projection.cashEnd < 0 ? "text-negative" : "text-[var(--transfer)]")} />}
                {t.glyph === "analytics" && mobile && s.tight && !skipped && !data.settings.hideAmounts && <b className={cn("text-subhead", t.tone)}>{Math.round(s.tight.progress * 100)}%</b>}
              </span>}
              {mobile && t.glyph !== "target" && <ChevronRight className="text-ink-3" size={16} aria-hidden />}
            </button>
            </Fragment>
          ))}
        </div>

        <Group header={tr("Личное")}>
          <Row icon={ChartColumn} title={tr("Отчёты")} ariaLabel={tr("Отчёты")} subtitle={tr("Неделя, месяц и год · PDF и Excel")} chevron onClick={() => nav.push("reports")} />
          <Row icon={BookOpen} title={tr("Английский")} ariaLabel={tr("Английский")} subtitle={tr("Диалоги и понимание на слух")} chevron onClick={() => nav.push("practice")} />
          <Row icon={Moon} title={tr("Сон")} subtitle={sleepSub} chevron onClick={() => nav.push("sleep")} />
          <Row icon={Settings} title={tr("Настройки")} ariaLabel={tr("Настройки")} subtitle={tr("Счета, защита и быстрые действия")} chevron onClick={() => nav.push("settings")} />
        </Group>
      </div>
      <ProgressPanel />

      {showcase && <div className="mx-4 mt-4"><Button block onClick={exitShowcase}>{tr("Выйти из демо")}</Button></div>}
      {demo && !showcase && (
        <div className="mx-4 mt-5 rounded-lg border border-line-strong px-4 py-3.5">
          <div className="flex items-center gap-2 text-subhead font-semibold">
            <FlaskConical size={16} className="text-accent-ink" />{tr("Демонстрационные данные")}</div>
          <p className="mt-1 text-footnote text-ink-2">{tr("Всё уже работает — попробуйте. Когда будете готовы, начните с чистого листа.")}</p>
          <Button size="sm" variant="secondary" className="mt-3" onClick={() => nav.push("data")}>{tr("Начать со своих данных")}</Button>
        </div>
      )}

      </div>
    </Screen>
  );
}
