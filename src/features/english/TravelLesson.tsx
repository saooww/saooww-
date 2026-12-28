import { useState } from "react";
import { tr } from "../../i18n/i18n";
import { formatDate } from "../../lib/dates";
import { answerPhrase, lesson, phrases, trialDays, usableCourse, weeklyRecall, type TravelEnglish } from "../../lib/travelEnglish";
import { Listen } from "./Listen";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { Goal } from "../../store/types";
import { Practice } from "./Practice";
import { Button } from "../../ui/primitives";
import { isTravel } from "../planner/travel";
import { travelGoal } from "../goals/presentation";

/** A single opt-in course. Today's planner and the goal share the same daily queue. */
export function TravelLesson({ goal }: { goal?: Goal }) {
  const saved = useData(s => s.settings.travelEnglish);
  const linked = useData(s => s.goals.find(g => g.id === saved?.goalId && !g.archived));
  const today = useToday();
  const [revealed, setRevealed] = useState("");
  const course = linked && usableCourse(saved) ? saved : undefined;
  const session = course && lesson(course, today);
  const active = course && !course.paused;
  if (goal) {
    if (goal.archived || (active && goal.id !== course.goalId)) return null;
    if (goal.id !== course?.goalId && !travelGoal(goal) && !isTravel(goal.name)) return null;
  } else if (!active) return null;

  function save(progress: TravelEnglish) {
    setRevealed("");
    useData.getState().updateSettings({ travelEnglish: progress });
  }

  const phrase = session?.phrase;
  const stats = course && weeklyRecall(course, today);
  const token = today + phrase?.[0];
  return (
    <Practice action={active && <button className="en-pause text-footnote" onClick={() => save({ ...course, paused: true })} type="button">{tr("Пауза")}</button>}>
      {session && session.seen > 0 && <div className="mt-3">
        <div className="flex items-center justify-between gap-2 text-footnote text-ink-2">
          <span>{tr("Изучено фраз")}</span>
          <span className="num font-semibold text-ink">{session.seen} / {phrases.length}</span>
        </div>
        <div className="mt-2 flex gap-[3px]" aria-hidden="true">
          {phrases.map(([id]) => <span key={id} className="h-1.5 flex-1 rounded-full" style={{background:course?.cards[id] ? "var(--positive)" : "var(--line-strong)"}}/>)}
        </div>
      </div>}
      {!active || !session || session.expired ? (
        <>
          <p className="mt-2 text-subhead text-ink-2">{session?.expired
            ? tr("Две недели позади. Изучено фраз: {0} из {1}.", session.seen, phrases.length)
            : tr("14 дней в «Делах». Одна новая фраза и до двух повторений в день.")}</p>
          <Button size="md" variant="secondary" className="mt-3" block onClick={() => save({
            goalId: goal?.id ?? course!.goalId,
            started: !course || session?.expired ? today : course.started,
            cards: course?.cards ?? {}, reviews: course?.reviews
          })}>{session?.expired ? tr("Ещё 14 дней") : course ? tr("Продолжить") : tr("Добавить в дела")}</Button>
        </>
      ) : (
        <div aria-live="polite">
          <div className="mt-2 flex flex-wrap justify-between gap-1 text-footnote text-ink-2">
            <span>{tr("День {0} из {1}", session.day, trialDays)}</span>
            {phrase && <span>{tr("Фраза {0} из {1}", session.position, session.total)}</span>}
          </div>
          {phrase ? (
            <div className="mt-3 rounded-[16px] border border-line bg-[var(--surface)] p-3.5">
              <p className="mb-1.5 text-footnote font-medium text-ink-2">{course.cards[phrase[0]] ? tr("Повторение") : tr("Новая фраза")}</p>
              <p lang="en" className="text-title-3 font-semibold">{phrase[1]}</p>
              <Listen key={token} sentence={phrase[1]}/>
              {revealed !== token
                ? <Button block className="mt-3" size="md" variant="secondary" onClick={() => setRevealed(token)}>{tr("Показать перевод")}</Button>
                : <>
                  <p lang="ru" className="mt-2 text-body text-ink-2">{phrase[2]}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button className="flex-1" size="md" variant="secondary" onClick={() => save(answerPhrase(course, today, phrase[0], false))}>{tr("Повторить")}</Button>
                    <Button className="flex-1" size="md" onClick={() => save(answerPhrase(course, today, phrase[0], true))}>{tr("Вспомнил")}</Button>
                  </div>
                </>}
            </div>
          ) : <p className="mt-2 text-subhead text-positive">{tr("Готово. Следующее занятие — {0}", formatDate(session.next, { long: true }))}</p>}
        </div>
      )}
      {stats && stats.count > 0 && <div className="mt-3 space-y-1 text-footnote text-ink-2">
        <p>{tr("За 7 дней вспомнили при повторении {0} из {1}", stats.recalled, stats.count)}</p>
        {stats.spaced > 0 && <p>{tr("После перерыва от недели — {0} из {1}", stats.remembered, stats.spaced)}</p>}
      </div>}
    </Practice>
  );
}
