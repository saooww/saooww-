import { useState, type ReactNode } from "react";
import { tr } from "../../i18n/i18n";
import { Screen } from "../../nav/Screen";
import { GoalMark } from "../goals/GoalMark";
import { Facet } from "../../ui/Facet";
import { Check, ChevronLeft, ChevronRight, Pause, Play, X } from "../../ui/glyphs";
import { Button, Segmented } from "../../ui/primitives";
import { conversations, listeningRound } from "./dialogues";
import { Playback, ReadingSpeed, useReader } from "./Listen";
import "./practice.css";

function Dialogue() {
  const reader = useReader();
  const deck = conversations();
  const [index, setIndex] = useState(0);
  const [translation, setTranslation] = useState(false);
  const scene = deck[index];
  const audio = scene.lines.map(([sentence]) => sentence);
  const move = (delta: number) => {
    reader.stop();
    setIndex(i => (i + delta + deck.length) % deck.length);
  };

  return <div>
    <div className="en-switch">
      <button type="button" aria-label={tr("Предыдущий диалог")} onClick={() => move(-1)}><ChevronLeft size={18}/></button>
      <div aria-live="polite">
        <p className="text-caption text-ink-2 num">{index + 1} / {deck.length}</p>
        <h3 className="text-headline font-semibold">{scene.title}</h3>
      </div>
      <button type="button" aria-label={tr("Следующий диалог")} onClick={() => move(1)}><ChevronRight size={18}/></button>
    </div>
    <Playback reader={reader} lines={audio} label={tr("Весь диалог")} />
    <ol className="en-lines">
      {scene.lines.map(([sentence, translationText], i) => {
        const playing = reader.playing === i;
        const content = <>
          <span>
            <span lang="en" className="block text-body font-medium">{sentence}</span>
            {translation && <span lang="ru" className="mt-1 block text-subhead text-ink-2">{translationText}</span>}
          </span>
          {reader.available && (playing ? <Pause size={15}/> : <Play size={15}/>)}
        </>;
        return <li key={i}>
          <div className="mb-1 text-caption text-ink-2">{i % 2 ? tr("Собеседник") : tr("Вы")}</div>
          {reader.available
            ? <button type="button" aria-pressed={playing} className="en-line"
                onClick={() => playing ? reader.stop() : reader.read(audio, i)}>{content}</button>
            : <div className="en-line">{content}</div>}
        </li>;
      })}
    </ol>
    <Button size="md" variant="secondary" block onClick={() => setTranslation(value => !value)}>
      {translation ? tr("Скрыть перевод") : tr("Показать перевод")}
    </Button>
  </div>;
}

function Listening() {
  const reader = useReader();
  const [round, setRound] = useState(() => listeningRound(conversations()));
  const [answers, setAnswers] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [hint, setHint] = useState(false);
  const exercise = round[index];
  const answered = answers[index] !== undefined;
  const mistakes = round.filter((item, i) => item.correct !== answers[i]);
  function restart(retry: boolean) {
    reader.stop();
    setRound(retry ? mistakes : listeningRound(conversations()));
    setHint(false);
    setAnswers([]);
    setIndex(0);
  }
  if (!exercise) return <div className="pt-4 text-center">
    <div role="status">
      <h3 className="red-sky-heading justify-center text-headline font-semibold"><Facet name="check" size={26} tone="mint"/>{tr("Тренировка завершена")}</h3>
      <p className="my-3 text-title-1 font-display num">{tr("Верно {0} из {1}", round.length - mistakes.length, round.length)}</p>
    </div>
    {mistakes.length > 0 && <Button className="mb-2" block size="md" onClick={() => restart(true)}>{tr("Повторить ошибки")}</Button>}
    <Button variant="secondary" block size="md" onClick={() => restart(false)}>{tr("Новая тренировка")}</Button>
  </div>;

  const [english, russian] = exercise.prompt;
  return <div className="pt-4">
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-headline font-semibold">{exercise.title}</h3>
      <span className="num shrink-0 text-footnote text-ink-2">{index + 1} / {round.length}</span>
    </div>
    <div className="en-steps" aria-hidden>
      {round.map(({correct}, i) => <span key={i} style={{background: answers[i] === undefined
        ? i === index ? "var(--ink-2)" : "var(--line-strong)"
        : answers[i] === correct ? "var(--positive)" : "var(--warning)"}}/>)}
    </div>
    <Playback reader={reader} lines={[english]}/>
    {reader.available && !answered && !hint &&
      <button type="button" className="min-h-11 text-subhead font-medium text-ink-2" onClick={() => setHint(true)}>{tr("Показать текст")}</button>}
    {(!reader.available || answered || hint) && <p className="en-transcript text-body" lang="en">{english}</p>}
    <p className="mb-3 mt-4 text-body font-semibold" lang="ru">{exercise.question}</p>
    <div className="grid gap-2" lang="ru">
      {exercise.options.map(option => {
        const result = !answered ? undefined : option === exercise.correct ? "correct" : option === answers[index] ? "wrong" : undefined;
        return <button key={option} type="button" disabled={answered} data-result={result}
            className="en-answer text-subhead" onClick={() => {
              reader.stop();
              setAnswers(old => old.length === index ? [...old, option] : old);
            }}>
          {option}
          {result === "correct" && <Check size={18}/>}
          {result === "wrong" && <X size={18}/>}
        </button>;
      })}
    </div>
    {answered && <>
      <div role="status" className="mt-3">
        <p className="text-subhead font-semibold">{answers[index] === exercise.correct ? tr("Верно") : tr("Верный ответ — {0}", exercise.correct)}</p>
        <p lang="ru" className="mt-1 text-subhead text-ink-2">{russian}</p>
      </div>
      <Button block className="mt-3" size="md" onClick={() => {
        reader.stop();
        setHint(false);
        setIndex(i => i + 1);
      }}>{index + 1 === round.length ? tr("Результат") : tr("Дальше")}</Button>
    </>}
  </div>;
}

type Mode = "lesson" | "dialogue" | "listening";

export function Practice({ children, action }: { children?: ReactNode; action?: ReactNode }) {
  const [mode, setMode] = useState<Mode>(children ? "lesson" : "dialogue");
  const speed = useState(1);
  const title = tr("Английский к поездке");
  return <section aria-label={title} className="en-practice panel mx-4 rounded-[22px] border border-line">
    <div className="en-art">
      <div className="flex items-center justify-between gap-2">
        <GoalMark name="Plane" size={34} />
        {action}
      </div>
      <h2 className="mt-3 text-title-2 font-semibold">{title}</h2>
    </div>
    <div className="en-practice-body">
      <Segmented<Mode> className="en-tabs" value={mode} onChange={setMode} options={[
        ...(children ? [{ value:"lesson" as const, label:tr("Фраза") }] : []),
        { value:"dialogue", label:tr("Диалог") },
        { value:"listening", label:tr("На слух") }
      ]}/>
      <ReadingSpeed.Provider value={speed}>
        {mode === "lesson" ? children : mode === "dialogue" ? <Dialogue/> : <Listening/>}
      </ReadingSpeed.Provider>
    </div>
  </section>;
}

/** Free practice is available without an active travel goal and never marks daily cards. */
export function EnglishPracticeScreen() {
  return <Screen title={tr("Английский")}>
    <Practice/>
  </Screen>;
}
