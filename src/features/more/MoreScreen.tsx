import { motion } from "framer-motion";
import { dur, ease, spring } from "../../ui/motion";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { LogoMark } from "../../ui/Brand";
import { showcase, exitShowcase } from "../../store/showcase";
import "./profile.css";
import { Personal } from "./Personal";
import { profileShortcuts } from "./shortcuts";
import { profileSum } from "./profileTools";
import { usePrivateText } from "../../ui/privateText";
import { isEmbedded } from "../../lib/backupFile";
import { goalPercent } from "../goals/presentation";
import { Fragment, useId, useMemo } from "react";
import { entriesBetween, sleepStats } from "../../lib/sleep";
import { BookOpen, CalendarDays, WalletCards, ChartColumn, ChevronRight, Moon, Palette, Smartphone, FlaskConical, Search, Settings } from "../../ui/glyphs";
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



/** The dial shows only the primary goal. Its minimum and cap match goalPercent. */
function GoalDial({ value }: { value: number }) {
  const animated = useOpticalMotion();
  const id = "profile-goal-" + useId().replace(/:/g, "");
  const arc = "M21.72 78.28A40 40 0 1 1 78.28 78.28";
  return (
    <svg viewBox="0 0 100 94" className="p36-dial" role="img" aria-label={goalPercent(value)} fill="none">
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1=".1" y2=".84">
          <stop stopColor="#ffe6b4"/><stop offset=".23" stopColor="#fdf9db"/>
          <stop offset=".54" stopColor="#bc8b52"/><stop offset=".87" stopColor="#ffe6a5"/><stop offset="1" stopColor="#926438"/>
        </linearGradient>
        <radialGradient id={id+"-glass"} gradientUnits="userSpaceOnUse" cx="50" cy="50" r="44">
          <stop offset=".8" stopColor="#107264"/><stop offset=".87" stopColor="#59d3ba"/>
          <stop offset=".94" stopColor="#b5ffe9"/><stop offset=".98" stopColor="#4bc5af"/><stop offset="1" stopColor="#198570"/>
        </radialGradient>
      </defs>
      <path d="M17.47 82.53A46 46 0 1 1 82.53 82.53" stroke={`url(#${id})`} strokeWidth="1.5"/>
      <path d={arc} stroke="#050b12" strokeWidth="10"/>
      <path d={arc} stroke="#2e404e" strokeWidth="8"/>
      <motion.path d={arc} stroke={`url(#${id}-glass)`} strokeWidth="8"
        initial={animated ? {pathLength:0} : false} animate={{pathLength:Math.min(1,Math.max(0,value))}}
        transition={{ duration:animated ? dur.nav : 0, ease:ease.out }}/>
      <path d="M27.37 72.63A32 32 0 1 1 72.63 72.63" pathLength="40" stroke="#ffe2b2" strokeDasharray=".26 .74" strokeWidth="3" opacity=".8"/>
      <text x="50" y="55" fontSize={goalPercent(value).length > 6 ? 12 : 14} textAnchor="middle" fill="#fafafa" fontWeight="650">{goalPercent(value)}</text>
      <path d="M48 79l2-3 2 3-2 3z" fill="#f3d9a7"/>
    </svg>
  );
}

export function MoreScreen() {
  const animated = useOpticalMotion();
  const press = animated ? {scale:.98} : undefined;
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

  const projection = useMemo(() => !data.settings.hideAmounts ? capitalForecast(data, balances, entries, today) : undefined, [data, balances, entries, today]);
  const partial = !!skipped || !!projection?.missingRates.length || !!projection?.cashMissingRates.length;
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
      <motion.button type="button" whileTap={press} transition={spring.press}
        className={cn("profile-identity", mobile && "nf-banner personal-profile")}
        aria-label={tr("Настройки и профиль")} onClick={() => nav.push("settings")}>
        <span className="profile-portrait">
          <Avatar name={display(name) || tr("Я")} size={50} />
          <span><LogoMark size={14}/></span>
        </span>
        <span className="p36-person">
          <span className="profile-identity-name font-display">{display(name) || tr("Ваш профиль")}</span>
          <span className="text-footnote">{demo ? tr("Демонстрационные данные") : since ? tr("В Ardessa с {0}", since) : tr("Имя, оформление, данные")}</span>
        </span>
        <span className="profile-change"><Settings size={19} /></span>
      </motion.button>
      <div className="nf-content profile-space">
      <nav className="profile-quick" aria-label={tr("Быстрые действия")}>
        {shortcuts.map(({key, title, icon: Icon, go}) =>
          <motion.button key={key} type="button" onClick={go} whileTap={press} transition={spring.press}>
            <Icon size={20} /><span>{title}</span>
          </motion.button>
        )}
      </nav>
      <div className="flex flex-col gap-5">
        <div className="af-life-deck p36-deck">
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
          ].sort((a,b) => order.indexOf(a.glyph) - order.indexOf(b.glyph)).map(t => t.glyph === "target" ? (
            <Fragment key={t.glyph}>
              <section className="p36-summary on-dark">
                <motion.button type="button" data-module="target" className="p36-goal" onClick={t.go} whileTap={press} transition={spring.press}>
                  <span className="p36-goal-copy">
                    <span className="p36-kicker"><OpticalGlyph name="target" size={17}/><span>{t.title}</span><ChevronRight size={13}/></span>
                    {focus && focusInfo && !data.settings.hideAmounts ? <>
                      <span className="p36-goal-name">{display(focus.name)}</span>
                      <span className="p36-amounts">
                        <Money value={focusInfo.saved} currency={focus.currency} variant="hero" privacy />
                        <span>{tr("из")} <Money value={focus.target} currency={focus.currency} privacy /></span>
                      </span>
                    </> : <span className="p36-goal-name">{t.sub}</span>}
                  </span>
                  {focusInfo && !data.settings.hideAmounts ? <GoalDial value={focusInfo.progress}/> : <OpticalGlyph name="target" size={38}/>}
                </motion.button>
                <nav aria-label={tr("Финансы")} className="p36-tools">
                  {([
                    {to:"payday", title:tr("До зарплаты"), icon:CalendarDays},
                    {to:"allocation", title:tr("Распределить доход"), icon:WalletCards},
                    {to:"weekly", title:tr("Обзор недели"), icon:ChartColumn}
                  ] as const).map(({to,title,icon:Icon}) =>
                    <motion.button key={to} type="button" aria-label={title} onClick={()=>nav.push(to)} whileTap={press} transition={spring.press}>
                      <Icon size={19}/><span>{title}</span>
                    </motion.button>)}
                </nav>
              </section>
              <Personal data={data} today={today} balances={balances} env={env} />
              <h2 className="p36-finance-title text-headline font-semibold">{tr("Финансы")}</h2>
              {incomplete && !data.settings.hideAmounts && <button type="button" className="min-h-11 text-left text-footnote text-warning" onClick={()=>nav.push("currencies")}>
                {tr("Часть сумм не учтена")} {tr("— нет курса валюты →")}
              </button>}
            </Fragment>
          ) : (
            <motion.button key={t.glyph} type="button" data-module={t.glyph} onClick={t.go} data-life-hue={t.hue}
              className="p36-module" whileTap={press} transition={spring.press}>
              <span className="p36-glyph"><OpticalGlyph name={t.glyph as OpticalGlyphName} size={21}/></span>
              <span className="p36-label">
                <span>
                  <span className="block text-callout font-semibold">{t.title}</span>
                  <span className={cn("block text-footnote", t.tone || "text-ink-2")}>{t.glyph === "forecast" && projection && !partial ? tr("Прогноз на конец месяца") : t.glyph === "analytics" && !data.settings.hideAmounts && s.tight && budgetName ? [display(budgetName), t.sub].join(" · ") : t.sub}</span>
                </span>
                {t.glyph === "forecast" && projection && !partial && <Money value={projection.cashEnd} currency={data.settings.baseCurrency} className={cn("text-callout font-semibold", projection.cashEnd < 0 ? "text-negative" : "text-positive")} />}
                {t.glyph === "analytics" && s.tight && !skipped && !data.settings.hideAmounts && <b className={cn("text-subhead", t.tone)}>{Math.round(s.tight.progress * 100)}%</b>}
              </span>
              <ChevronRight className="text-ink-3" size={16} aria-hidden />
            </motion.button>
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
