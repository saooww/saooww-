import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, Search } from "../../ui/glyphs";
import { useData } from "../../store/store";
import { nav, useUI, type PlannerView } from "../../store/ui";
import { Screen, useRoute } from "../../nav/Screen";
import { IconButton, Segmented } from "../../ui/primitives";
import { NotesView, createNote } from "../notes/Notes";
import { ListsView } from "./ListsView";
import { TodayView } from "./TodayView";
import { WeekView } from "./WeekView";
import { useToday } from "../../store/hooks";
import { tr } from "../../i18n/i18n";

const VIEWS: Array<{ value: PlannerView; label: string }> = [
  { value: "today", label: tr("Сегодня") },
  { value: "week", label: tr("Неделя") },
  { value: "lists", label: tr("Списки") },
  { value: "notes", label: tr("Заметки") }
];

/** «Дела»: today, the week, lists and notes — everything that is not money. */
export function PlannerScreen() {
  const view = useUI((s) => s.plannerView);
  const setView = useUI((s) => s.setPlannerView);
  const today = useToday();

  const add = () => {
    if (view === "notes") createNote();
    else nav.sheet("quickAdd", view === "today" ? { due: today } : {});
  };

  return (
    <div className="absolute inset-0">
      <IntroOnFirstVisit />
      <Screen
        title={tr("Дела")}
        large
        wide
        noDesktopHeader
        actions={
          <>
            <IconButton icon={Search} label={tr("Поиск")} onClick={() => nav.sheet("search")} />
            <IconButton icon={Plus} label={view === "notes" ? tr("Новая заметка") : tr("Новое дело")} onClick={add} />
          </>
        }
      >
        {/* Desktop Workspace Header (>= 1024px) */}
        <header className="mb-5 hidden items-end justify-between gap-4 px-6 pt-6 lg:flex">
          <div>
            <div className="text-[12px] font-medium text-ink-3">
              {tr("Рабочий стол")} <span className="mx-1 opacity-50">/</span> {VIEWS.find((v) => v.value === view)?.label ?? tr("Дела")}
            </div>
            <h1 className="mt-1 font-display text-[28px] font-bold leading-tight tracking-[-0.03em] text-ink">
              {tr("Дела")}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="tile flex h-9 items-center rounded-[10px] p-0.5" role="tablist" aria-label={tr("Разделы дел")}>
              {VIEWS.map((v) => (
                <button
                  key={v.value}
                  type="button"
                  role="tab"
                  aria-selected={view === v.value}
                  onClick={() => setView(v.value)}
                  className={`h-8 rounded-[8px] px-3 text-[12.5px] font-medium transition-colors ${
                    view === v.value ? "bg-surface-press text-ink shadow-sm" : "text-ink-3 hover:text-ink"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => nav.sheet("search")}
              aria-label={tr("Поиск")}
              className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-surface-2 text-ink-2 transition-colors hover:bg-surface-press hover:text-ink"
            >
              <Search size={15} />
            </button>

            <button
              type="button"
              onClick={add}
              className="flex h-9 items-center gap-1.5 rounded-[10px] bg-[var(--ink)] px-3.5 text-[13px] font-semibold text-[var(--bg)] transition-opacity hover:opacity-90 active:scale-[0.98]"
            >
              <Plus size={15} strokeWidth={2.4} />
              <span>{view === "notes" ? tr("Новая заметка") : tr("Новое дело")}</span>
            </button>
          </div>
        </header>

        {/* Mobile Segmented Bar (< 1024px) */}
        <div className="px-4 pb-5 lg:hidden">
          <Segmented value={view} onChange={setView} options={VIEWS} />
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={view}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="pb-16 lg:px-2"
          >
            {view === "today" ? <TodayView /> : view === "week" ? <WeekView /> : view === "lists" ? <ListsView /> : <NotesView />}
          </motion.div>
        </AnimatePresence>
      </Screen>
    </div>
  );
}

/**
 * Opens the introduction the first time the tab is shown. Kept apart from
 * the screen: it re-renders whenever the tab is switched, the lists don't.
 */
function IntroOnFirstVisit() {
  const { active } = useRoute();
  const introSeen = useData((s) => s.settings.plannerIntroSeen);
  const asked = useRef(false);

  useEffect(() => {
    if (!active || introSeen || asked.current) return;
    const t = window.setTimeout(() => {
      const ui = useUI.getState();
      if (!ui.locked && !ui.onboarding && ui.tab === "planner") {
        asked.current = true;
        nav.sheet("plannerIntro", {});
      }
    }, 450);
    return () => window.clearTimeout(t);
  }, [active, introSeen]);

  return null;
}
