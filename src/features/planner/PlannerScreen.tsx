import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Moon, Plus, Search } from "../../ui/glyphs";
import { useData } from "../../store/store";
import { nav, useUI, type PlannerView } from "../../store/ui";
import { usePhone } from "../home/nightfall/City";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { useRoute } from "../../nav/Screen";
import { LifeScreen as Screen } from "./LifeScreen";
import { IconButton, Segmented } from "../../ui/primitives";
import { NotesView, createNote, type Filter } from "../notes/Notes";
import { ListsView } from "./ListsView";
import { TodayView } from "./TodayView";
import { WeekView } from "./WeekView";
import { useToday } from "../../store/hooks";
import { tr } from "../../i18n/i18n";
import "./planner36.css";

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
  const noteFilter = useRef<{q:string;filter:Filter}>({q:"",filter:{kind:"all"}});
  const [offset,setOffset] = useState(0);
  const positions = useRef<Partial<Record<PlannerView, number>>>({});
  const scroll = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = scroll.current;
    if (!mobile || !element) return;
    element.scrollTop = positions.current[view] ?? 0;
    const save = () => {positions.current[view] = element.scrollTop;};
    element.addEventListener("scroll", save, {passive: true});
    return () => element.removeEventListener("scroll", save);
  }, [mobile, view]);
  const today = useToday();

  const add = () => {
    if (view === "notes") createNote();
    else nav.sheet("quickAdd", view === "today" ? { due: today } : {});
  };

  return (
    <div className="planner36 absolute inset-0" data-page={view} data-animate={animated}>
      <IntroOnFirstVisit />
      <Screen title={tr("Дела")} large wide scrollRef={scroll} pinned={<>
          <div aria-hidden className="personal-office" />
          <div className="nf-switch"><Segmented value={view} onChange={setView} options={VIEWS} /></div>
        </>} actions={
          <>
            <IconButton icon={Moon} label={tr("Сон")} onClick={() => nav.push("sleep")} />
            <IconButton icon={Search} label={tr("Поиск")} onClick={() => nav.sheet("search")} />
            <IconButton icon={Plus} label={view === "notes" ? tr("Новая заметка") : tr("Новое дело")} onClick={add} />
          </>
        }>
        {!mobile && <div className="planner36-tabs px-4 pb-5">
          <Segmented value={view} onChange={setView} options={VIEWS} />
        </div>}

          <motion.div key={view} initial={animated ? { opacity: 0 } : false} animate={{ opacity: 1, transition: { duration: animated ? .32 : 0, ease: [0.22, 1, 0.36, 1] } }} className="nf-planner-page pb-16">
            {view === "today" ? <TodayView /> : view === "week" ? <WeekView offset={offset} setOffset={setOffset} /> : view === "lists" ? <ListsView /> : <NotesView memory={noteFilter} />}
          </motion.div>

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
      if (!ui.locked && !ui.onboarding && !ui.sheets.length && ui.tab === "planner") {
        asked.current = true;
        nav.sheet("plannerIntro", {});
      }
    }, 450);
    return () => window.clearTimeout(t);
  }, [active, introSeen]);

  return null;
}
