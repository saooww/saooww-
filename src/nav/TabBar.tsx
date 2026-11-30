import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  CalendarDays,
  ChartColumn,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheckBig,
  Gauge,
  HandCoins,
  House,
  LayoutGrid,
  ListChecks,
  Moon,
  NotebookPen,
  Plus,
  ReceiptText,
  Repeat,
  Search,
  Settings,
  Target,
  User,
  WalletCards,
  type LucideIcon
} from "../ui/glyphs";
import { Wordmark, LogoMark } from "../ui/Brand";
import { Avatar } from "../ui/primitives";
import { cn } from "../lib/cn";
import { haptic } from "../lib/haptics";
import { useData } from "../store/store";
import { MONEY_TABS, nav, useUI, type Tab } from "../store/ui";
import { INTRO_SHIFT, introActive } from "../ui/intro";
import { spring } from "../ui/motion";
import { tr } from "../i18n/i18n";

type Item = { id: "home" | "money" | "planner" | "more"; label: string; icon: LucideIcon; slot: number };

// Five slots: four sections and the create button in the middle (mobile bottom capsule).
const ITEMS: Item[] = [
  { id: "home", label: tr("Главная"), icon: House, slot: 0 },
  { id: "money", label: tr("Деньги"), icon: WalletCards, slot: 1 },
  { id: "planner", label: tr("Дела"), icon: CircleCheckBig, slot: 3 },
  { id: "more", label: tr("Профиль"), icon: User, slot: 4 }
];

const itemOf = (tab: Tab): Item["id"] => (MONEY_TABS.includes(tab) ? "money" : (tab as Item["id"]));

/** Mobile floating glass capsule + dedicated Desktop Personal Life OS App Shell sidebar. */
export function TabBar() {
  const tab = useUI((s) => s.tab);
  const stacks = useUI((s) => s.stacks);
  const setTab = useUI((s) => s.setTab);
  const moneyTab = useUI((s) => s.moneyTab);
  const plannerView = useUI((s) => s.plannerView);
  const projects = useData((s) => s.projects);
  const userName = useData((s) => s.settings.name);
  const [intro] = useState(introActive);
  const [collapsed, setCollapsed] = useState(false);
  const [finOpen, setFinOpen] = useState(true);
  const current = itemOf(tab);
  const slot = ITEMS.find((i) => i.id === current)?.slot ?? 0;
  const topRoute = stacks[tab]?.[stacks[tab].length - 1];
  const activeRoute = topRoute?.name ?? "root";

  useEffect(() => {
    document.documentElement.dataset.rail = collapsed ? "collapsed" : "expanded";
    return () => {
      delete document.documentElement.dataset.rail;
    };
  }, [collapsed]);

  // Global Cmd+K / Ctrl+K shortcut for quick search on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        nav.sheet("search");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const liveProjects = projects.filter((p) => !p.archived).slice(0, 6);

  const railBtn = (
    active: boolean,
    label: string,
    Icon: LucideIcon,
    onClick: () => void,
    opts?: { role?: "tab"; ariaLabel?: string }
  ) => (
    <button
      key={label}
      type="button"
      role={opts?.role}
      aria-selected={opts?.role === "tab" ? active : undefined}
      aria-label={opts?.ariaLabel ?? label}
      title={collapsed ? label : undefined}
      onClick={onClick}
      className={cn(
        "flex h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-[13.5px] font-medium transition-colors",
        collapsed && "justify-center px-0",
        active
          ? "bg-[color-mix(in_srgb,var(--ink)_9%,transparent)] text-ink"
          : "text-ink-2 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] hover:text-ink"
      )}
    >
      <Icon size={17} weight={active ? "fill" : "regular"} className={cn("shrink-0", active ? "text-accent-ink" : "text-ink-3")} />
      {!collapsed && <span className="truncate">{label}</span>}
    </button>
  );

  return (
    <>
    {/* Desktop App Shell sidebar (MacBook / Windows >= 1024px) */}
    <aside aria-label={tr("Разделы")} className="desk-rail hidden">
      {/* Compact brand header + collapse toggle */}
      <div className={cn("mb-3 flex items-center justify-between px-1.5", collapsed && "justify-center px-0")}>
        {collapsed ? <LogoMark size={22} /> : <Wordmark />}
        <button
          type="button"
          aria-label={collapsed ? tr("Развернуть") : tr("Свернуть")}
          onClick={() => setCollapsed((v) => !v)}
          className={cn(
            "grid h-7 w-7 place-items-center rounded-[8px] text-ink-3 transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_7%,transparent)] hover:text-ink",
            collapsed && "hidden"
          )}
        >
          <ChevronLeft size={15} />
        </button>
      </div>

      {/* Compact search bar (Cmd+K) + quick create */}
      <div className={cn("mb-4 flex items-center gap-1.5", collapsed && "flex-col")}>
        <button
          type="button"
          aria-label={tr("Поиск")}
          onClick={() => nav.sheet("search")}
          className={cn(
            "tile flex h-9 flex-1 items-center gap-2 rounded-[10px] px-2.5 text-[13px] text-ink-3 transition-colors hover:text-ink",
            collapsed && "w-10 flex-none justify-center px-0"
          )}
        >
          <Search size={15} className="shrink-0" />
          {!collapsed && (
            <>
              <span className="flex-1 truncate text-left">{tr("Поиск")}</span>
              <kbd className="rounded bg-[color-mix(in_srgb,var(--ink)_7%,transparent)] px-1.5 py-0.5 font-sans text-[10px] font-medium text-ink-3">⌘K</kbd>
            </>
          )}
        </button>
        <button
          type="button"
          aria-label={tr("Создать")}
          title={tr("Создать")}
          onClick={() => {
            haptic("medium");
            nav.sheet("create");
          }}
          className={cn(
            "grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--ink)] text-[var(--bg)] transition-opacity hover:opacity-90 active:scale-95",
            collapsed && "w-10"
          )}
        >
          <Plus size={16} strokeWidth={2.5} />
        </button>
        {collapsed && (
          <button
            type="button"
            aria-label={tr("Развернуть")}
            onClick={() => setCollapsed(false)}
            className="grid h-8 w-10 place-items-center rounded-[8px] text-ink-3 hover:bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] hover:text-ink"
          >
            <ChevronRight size={15} />
          </button>
        )}
      </div>

      {/* Scrollable navigation groups */}
      <div className="scroll-y -mx-1 flex flex-1 flex-col gap-4 px-1">
        {/* РАБОЧИЙ СТОЛ */}
        <div role="tablist" aria-orientation="vertical" className="flex flex-col gap-0.5">
          {!collapsed && <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">{tr("Рабочий стол")}</div>}
          {railBtn(tab === "home" && activeRoute === "root", tr("Обзор"), LayoutGrid, () => setTab("home"), { role: "tab", ariaLabel: tr("Главная") })}
          {railBtn(tab === "planner" && plannerView === "week" && activeRoute === "root", tr("Календарь"), CalendarDays, () => nav.planner("week"))}
          {railBtn(tab === "planner" && plannerView !== "week" && plannerView !== "notes" && activeRoute === "root", tr("Задачи"), ListChecks, () => { setTab("planner"); useUI.getState().setPlannerView("today"); }, { role: "tab", ariaLabel: tr("Дела") })}
        </div>

        {/* ФИНАНСЫ */}
        <div className="flex flex-col gap-0.5">
          {!collapsed && (
            <button
              type="button"
              onClick={() => setFinOpen((v) => !v)}
              className="flex items-center justify-between px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-3 hover:text-ink-2"
            >
              <span>{tr("Финансы")}</span>
              <ChevronDown size={12} className={cn("transition-transform", !finOpen && "-rotate-90")} />
            </button>
          )}
          {(finOpen || collapsed) && (
            <>
              {railBtn(tab === "wallets" && activeRoute === "root", tr("Счета"), WalletCards, () => setTab("wallets"), { role: "tab", ariaLabel: tr("Деньги") })}
              {railBtn(tab === "transactions" && activeRoute === "root", tr("Операции"), ReceiptText, () => setTab("transactions"))}
              {railBtn(tab === "analytics" && activeRoute === "root", tr("Аналитика"), ChartColumn, () => setTab("analytics"))}
              {!collapsed && (
                <>
                  {railBtn(activeRoute === "budgets", tr("Бюджеты"), Gauge, () => nav.push("budgets"))}
                  {railBtn(activeRoute === "goals" || activeRoute === "goal", tr("Цели"), Target, () => nav.push("goals"))}
                  {railBtn(activeRoute === "debts" || activeRoute === "debt", tr("Долги"), HandCoins, () => nav.push("debts"))}
                  {railBtn(activeRoute === "subscriptions", tr("Подписки"), Repeat, () => nav.push("subscriptions"))}
                </>
              )}
            </>
          )}
        </div>

        {/* ПРОСТРАНСТВА */}
        {!collapsed && (
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between px-2.5 pb-1">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">{tr("Пространства")}</span>
              <button
                type="button"
                aria-label={tr("Новый список")}
                onClick={() => nav.sheet("project")}
                className="grid h-5 w-5 place-items-center rounded text-ink-3 hover:bg-[color-mix(in_srgb,var(--ink)_8%,transparent)] hover:text-ink"
              >
                <Plus size={12} />
              </button>
            </div>
            {liveProjects.map((p) => {
              const active = activeRoute === "project" && topRoute?.params?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => nav.push("project", { id: p.id }, "planner")}
                  className={cn(
                    "flex h-8 w-full items-center gap-2.5 rounded-[9px] px-2.5 text-[13px] font-medium transition-colors",
                    active ? "bg-[color-mix(in_srgb,var(--ink)_9%,transparent)] text-ink" : "text-ink-2 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] hover:text-ink"
                  )}
                >
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />
                  <span className="truncate">{p.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* ЗНАНИЯ */}
        <div className="flex flex-col gap-0.5">
          {!collapsed && <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">{tr("Знания")}</div>}
          {railBtn(tab === "planner" && plannerView === "notes" && activeRoute === "root", tr("Заметки"), NotebookPen, () => nav.planner("notes"))}
          {railBtn(activeRoute === "sleep", tr("Сон"), Moon, () => nav.push("sleep"))}
        </div>
      </div>

      {/* НИЖНЯЯ ЧАСТЬ: Настройки и Профиль */}
      <div className="mt-3 flex flex-col gap-0.5 pt-3 hairline-t">
        {railBtn(activeRoute === "settings", tr("Настройки"), Settings, () => nav.push("settings"))}
        <button
          type="button"
          role="tab"
          aria-selected={tab === "more" && activeRoute === "root"}
          aria-label={tr("Профиль")}
          title={collapsed ? tr("Профиль") : undefined}
          onClick={() => setTab("more")}
          className={cn(
            "flex h-10 w-full items-center gap-2.5 rounded-[10px] px-2 text-[13.5px] font-medium transition-colors",
            collapsed && "justify-center px-0",
            tab === "more" && activeRoute === "root"
              ? "bg-[color-mix(in_srgb,var(--ink)_9%,transparent)] text-ink"
              : "text-ink-2 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] hover:text-ink"
          )}
        >
          <Avatar name={userName || tr("Я")} size={24} />
          {!collapsed && <span className="truncate">{userName || tr("Профиль")}</span>}
        </button>
      </div>
    </aside>
    <nav aria-label={tr("Разделы")} className="desk-hide pointer-events-none fixed inset-x-0 z-40 px-3 max-[389px]:px-2" style={{ bottom: "var(--tabbar-bottom)" }}>
      <motion.div
        role="tablist"
        className="glass pointer-events-auto relative mx-auto grid max-w-[480px] grid-cols-5 rounded-[26px] p-[5px]"
        style={{ height: "var(--tabbar-h)" }}
        initial={intro ? { y: 16, opacity: 0 } : false}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.85 + INTRO_SHIFT }}
      >
        {/* One pill that slides by transform: a shared-layout animation here would
            make the motion library re-measure every animated element in the app. */}
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-[5px] left-[5px] rounded-[21px]"
          style={{ width: "calc((100% - 10px) / 5)", background: "color-mix(in srgb, var(--ink) 7%, transparent)" }}
          initial={false}
          animate={{ x: `${slot * 100}%` }}
          transition={spring.snappy}
        />
        {ITEMS.map(({ id, label, icon: Icon, slot: col }) => {
          const active = id === current;
          const target: Tab = id === "money" ? moneyTab : id;
          return (
            <motion.button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={label}
              whileTap={{ scale: 0.9 }}
              transition={spring.press}
              onClick={() => {
                if (!active) haptic();
                setTab(active ? tab : target);
              }}
              style={{ gridColumn: col + 1, gridRow: 1 }}
              className={cn("relative flex flex-col items-center justify-center gap-[4px] rounded-[21px] transition-colors duration-200", active ? "text-ink" : "text-ink-3")}
            >
              <Icon size={23} weight={active ? "fill" : "regular"} className={cn("relative transition-colors duration-200", active && "text-accent-ink")} />
              <span className="relative max-w-full truncate text-[10px] font-semibold leading-none tracking-[0.02em] max-[389px]:text-[9.5px] max-[389px]:tracking-normal">{label}</span>
            </motion.button>
          );
        })}
        <div className="relative grid place-items-center" style={{ gridColumn: 3, gridRow: 1 }}>
          <motion.button
            type="button"
            aria-label={tr("Создать")}
            whileTap={{ scale: 0.88 }}
            transition={spring.press}
            onClick={() => {
              haptic("medium");
              nav.sheet("create");
            }}
            className="fill-accent grid h-[48px] w-[48px] place-items-center rounded-[17px] text-[var(--accent-on)]"
          >
            <Plus size={24} />
          </motion.button>
        </div>
      </motion.div>
    </nav>
    </>
  );
}
