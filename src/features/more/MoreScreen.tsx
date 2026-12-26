import { goalPercent, travelGoal } from "../goals/presentation";
import { Fragment, useMemo } from "react";
import { entriesBetween, sleepStats } from "../../lib/sleep";
import { ChevronRight, Moon, Palette, FlaskConical, Search, Settings } from "../../ui/glyphs";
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
import { FoilMark } from "../planner/LifeScreen";
import { Money } from "../../ui/Money";
import { LogoWord } from "../../ui/Brand";


export function MoreScreen() {
  const mobile = usePhone();
  const data = useAppData();
  const { entries, skipped } = useLedger();
  const balances = useBalances();
  const env = useEnvelopes();
  const today = useToday();
  const demo = useData((s) => s.meta.demo);
  const sleep = useData((s) => s.sleep);
  const name = useData((s) => s.settings.name);
  const createdAt = useData((s) => s.meta.createdAt);
  const since = !createdAt ? "" : getLang() === "ru" ? `${MONTHS_GEN[parseDay(createdAt.slice(0, 10)).getMonth()]} ${createdAt.slice(0, 4)}` : new Intl.DateTimeFormat(locale(), { month: "long", year: "numeric" }).format(parseDay(createdAt.slice(0, 10)));

  const s = useMemo(() => {
    const goals = data.goals.filter((g) => !g.archived);
    const goalProgress = goals.length ? goals.reduce((acc, g) => acc + goalInfo(g, goalSaved(g, env, balances), today).progress, 0) / goals.length : 0;
    const budgets = budgetStates(data, entries, today);
    const over = budgets.filter((b) => b.level === "over").length;
    const tight = budgets.sort((a,b) => b.progress - a.progress)[0];
    const near = budgets.filter((b) => b.level === "near").length;
    const subs = data.recurring.filter((r) => r.active && r.kind === "expense");
    const base = data.settings.baseCurrency;
    const monthly = subs.reduce((acc, r) => {
      const cur = data.wallets.find((w) => w.id === r.walletId)?.currency ?? base;
      return acc + (toBase(monthlyEquivalent(r), cur, data.settings) ?? 0);
    }, 0);
    const people = debtPeople(data.debts, data.transactions, today).filter((p) => !p.closed);
    const debts = people;
    const owedToMe = people.reduce((a, p) => a + (toBase(p.toMe, p.currency, data.settings) ?? 0), 0);
    const iOwe = people.reduce((a, p) => a + (toBase(p.fromMe, p.currency, data.settings) ?? 0), 0);
    const plans = data.plans.filter((p) => p.status === "planned" && p.date >= today).length;
    return { tight, goals: goals.length, goalProgress, budgets: budgets.length, over, near, monthly, subs: subs.length, owedToMe, iOwe, debtCount: debts.length, plans };
  }, [data, entries, balances, env, today]);

  const projection = useMemo(() => mobile && !data.settings.hideAmounts ? capitalForecast(data, balances, entries, today) : undefined, [mobile, data, balances, entries, today]);
  const partial = !!skipped || !!projection?.missingRates.length;
  const budgetName = s.tight?.categoryId ? data.categories.find(c => c.id === s.tight.categoryId)?.name : tr("Общий бюджет");
  const order = ["target", "forecast", "analytics", "debt", "recurring", null, "categories"];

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
      {mobile ? (
        <button type="button" className="nf-banner personal-profile block w-full text-left" aria-label={tr("Настройки и профиль")} onClick={() => nav.push("settings")}>
          <div className="flex items-center gap-2 text-footnote"><Settings size={16} />{demo ? tr("Демонстрационные данные") : since ? tr("В Ardessa с {0}", since) : tr("Имя, оформление, данные")}</div>
          <div className="nf-title mt-2 font-display [overflow-wrap:anywhere]">{name || tr("Ваш профиль")}</div>
        </button>
      ) : (
      <button type="button" className="af-life-pass" onClick={() => nav.push("settings")} aria-label={tr("Настройки и профиль")}>
        <FoilMark />
        <div className="relative flex min-h-[180px] flex-col p-5">
          <div className="flex items-center justify-between">
            <LogoWord size={11} color="currentColor" />
            <span className="af-life-pass-setting"><OpticalGlyph name="settings" size={18} /></span>
          </div>
          <div className="mt-auto flex items-center gap-3.5">
            <Avatar name={name || tr("Я")} size={52} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-title-2 font-semibold">{name || tr("Ваш профиль")}</span>
              <span className="block text-footnote" style={{ color: "#d8d6df" }}>{since ? tr("В Ardessa с {0}", since) : tr("Имя, оформление, данные")}</span>
            </span>
          </div>
        </div>
      </button>

      )}
      <div className="nf-content">
      <div className="mt-5 flex flex-col gap-5">
        <div className="af-life-deck grid grid-cols-2 gap-2.5 px-4">
          {[
            { glyph: "target", hue: "mint", title: tr("Цели"), sub: s.goals ? tr("{0} · {1}%", s.goals, Math.round(s.goalProgress * 100)) : tr("Квартира, отпуск"), tone: "", go: () => nav.push("goals") },
            {
              glyph: "debt", hue: "amber",
              title: tr("Долги"),
              sub: s.debtCount ? data.settings.hideAmounts ? "••••" : [s.owedToMe ? tr("вам {0}", formatMoney(s.owedToMe, { currency: data.settings.baseCurrency })) : "", s.iOwe ? tr("вы {0}", formatMoney(s.iOwe, { currency: data.settings.baseCurrency })) : ""].filter(Boolean).join(" · ") : tr("Кто кому и сколько"),
              tone: "",
              go: () => nav.push("debts")
            },
            {
              glyph: "analytics", hue: "indigo",
              title: tr("Бюджеты"),
              sub: s.budgets && skipped ? tr("Неполные данные") : s.budgets ? (s.over ? tr("{0} превышен{1}", s.over, s.over > 1 ? "о" : "") : s.near ? tr("{0} близко к лимиту", s.near) : tr("всё в норме")) : tr("Лимиты"),
              tone: s.over ? "text-negative" : s.near ? "text-warning" : "",
              go: () => nav.push("budgets")
            },
            { glyph: null, hue: "violet", title: tr("Сон"), sub: sleepSub, tone: "", go: () => nav.push("sleep") },
            { glyph: "recurring", hue: "violet", title: tr("Подписки"), sub: s.subs ? data.settings.hideAmounts ? "••••" : tr("{0} в месяц", formatMoney(s.monthly, { currency: data.settings.baseCurrency })) : tr("Регулярные списания"), tone: "", go: () => nav.push("subscriptions") },
            { glyph: "forecast", hue: "indigo", title: tr("Планы"), sub: s.plans ? pluralN(s.plans, ["операция", "операции", "операций"]) : tr("Покупки и прогноз"), tone: "", go: () => nav.push("plans") },
            { glyph: "categories", hue: "amber", title: tr("Категории"), sub: tr("{0} штук", data.categories.filter((c) => !c.archived).length), tone: "", go: () => nav.push("categories") }
          ].sort((a,b) => mobile ? order.indexOf(a.glyph) - order.indexOf(b.glyph) : 0).map((t) => (
            <Fragment key={t.title}>
            {mobile && t.glyph === "forecast" && <>
              <h2 className="mb-1 mt-2 text-headline font-semibold">{tr("Финансы")}</h2>
              {partial && <button type="button" className="min-h-11 text-left text-footnote text-warning" onClick={()=>nav.push("currencies")}>
                {tr("Часть сумм не учтена")} {tr("— нет курса валюты →")}
              </button>}
            </>}
            <button type="button" data-module={t.glyph ?? "sleep"} data-travel={t.glyph === "target" && focus && travelGoal(focus) || undefined} onClick={t.go} data-life-hue={t.hue} className="af-life-module panel relative flex min-h-[116px] flex-col justify-between rounded-[22px] p-3.5 text-left active:opacity-80">
              <span className="af-life-module-icon grid h-10 w-10 place-items-center rounded-[14px] text-ink">
                {t.glyph ? <OpticalGlyph name={t.glyph as OpticalGlyphName} size={23} /> : <Moon size={21} />}
              </span>
              {mobile && t.glyph === "target" && focus && focusInfo ? (
                <span className="block min-w-0">
                  <span className="block text-caption text-ink-2">{t.title}</span>
                  <span className="mt-1 block text-headline font-semibold [overflow-wrap:anywhere]">{focus.name}</span>
                  <span className="mt-2 flex flex-wrap items-center justify-between gap-1 text-footnote">
                    <span><Money value={focusInfo.saved} currency={focus.currency} privacy /> {tr("из")} <Money value={focus.target} currency={focus.currency} privacy /></span>
                    {!data.settings.hideAmounts && <b>{goalPercent(focusInfo.progress)}</b>}
                  </span>
                  {!data.settings.hideAmounts && <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/20"><span className="block h-full rounded-full bg-accent" style={{width: Math.max(0, Math.min(100, focusInfo.progress * 100)) + "%"}} /></span>}
                </span>
              ) : <span className="nf-profile-label">
                <span className="min-w-0">
                  <span className="block text-callout font-bold">{t.title}</span>
                  <span className={`block break-words text-caption ${t.tone || "text-ink-2"}`}>{t.glyph === "forecast" && projection && !partial ? tr("Прогноз на конец месяца") : t.glyph === "analytics" && mobile && s.tight && budgetName ? [budgetName, t.sub].join(" · ") : t.sub}</span>
                </span>
                {t.glyph === "forecast" && projection && !partial && <Money value={projection.cashEnd} currency={data.settings.baseCurrency} className={cn("text-subhead font-semibold", projection.cashEnd < 0 ? "text-negative" : "text-[var(--transfer)]")} />}
                {t.glyph === "analytics" && mobile && s.tight && !skipped && !data.settings.hideAmounts && <b className={cn("text-subhead", t.tone)}>{Math.round(s.tight.progress * 100)}%</b>}
              </span>}
              {mobile && t.glyph !== "target" && <ChevronRight className="text-ink-3" size={16} aria-hidden />}
            </button>
            </Fragment>
          ))}
        </div>

        <Group>
          <Row icon={Palette} title={tr("Оформление")} subtitle={tr("Темы, свой цвет, шрифт цифр")} chevron onClick={() => nav.push("settings", {section:"palette"})} />
          <Row icon={Settings} title={tr("Настройки")} chevron onClick={() => nav.push("settings")} />
        </Group>
      </div>
      <ProgressPanel />

      {demo && (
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
