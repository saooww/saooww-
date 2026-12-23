import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, Search } from "../../ui/glyphs";
import { useData } from "../../store/store";
import { nav, useUI, type PlannerView } from "../../store/ui";
import { TasksTitle } from "../../nav/NightTitle";
import { usePhone } from "../home/nightfall/City";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { useRoute } from "../../nav/Screen";
import { LifeScreen as Screen } from "./LifeScreen";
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
  const mobile = usePhone();
  const animated = useOpticalMotion();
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
      <Screen title={tr("Дела")} large wide actions={
          <>
            <IconButton icon={Search} label={tr("Поиск")} onClick={() => nav.sheet("search")} />
            <IconButton icon={Plus} label={view === "notes" ? tr("Новая заметка") : tr("Новое дело")} onClick={add} />
          </>
        }>
        {mobile && <TasksTitle />}
        <div className={mobile ? "nf-switch" : "px-4 pb-5"}>
          <Segmented value={view} onChange={setView} options={VIEWS} />
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={view} initial={animated ? { opacity: 0, y: 14 } : false} animate={{ opacity: 1, y: 0, transition: { duration: animated ? .32 : 0, ease: [0.22, 1, 0.36, 1] } }} exit={{ opacity: 0, y: -4, transition: { duration: animated ? .12 : 0 } }} className="nf-content pb-16">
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
    asked.current = true;
    const t = window.setTimeout(() => {
      const ui = useUI.getState();
      if (!ui.locked && !ui.onboarding && ui.tab === "planner") nav.sheet("plannerIntro", {});
    }, 450);
    return () => window.clearTimeout(t);
  }, [active, introSeen]);

  return null;
}
