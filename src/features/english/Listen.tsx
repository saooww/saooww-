import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { tr } from "../../i18n/i18n";
import { useRoute } from "../../nav/Screen";
import { useUI } from "../../store/ui";
import { Pause, Play } from "../../ui/glyphs";
import { localEnglish } from "./dialogues";

// Keep the chosen speed while switching exercises, including daily cards.
export const ReadingSpeed = createContext<[number, (rate: number) => void]>([1, () => undefined]);

function voices() {
  try {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return [];
    return localEnglish(window.speechSynthesis.getVoices());
  } catch { return []; }
}

/** A single playback owner for a lesson, including both parts of a conversation.
 * Never send phrases to the system's default voice, which may be remote. */
export function useReader() {
  const [available, setAvailable] = useState(false);
  const [rate, setRate] = useContext(ReadingSpeed);
  const [playing, setPlaying] = useState<number>();
  const current = useRef<SpeechSynthesisUtterance>();
  const { active, tab } = useRoute();
  const blocked = useUI(s => s.locked || s.sheets.length > 0 || (tab === "planner" && s.plannerView !== "today"));

  const stop = useCallback(() => {
    const phrase = current.current;
    if (!phrase) return;
    current.current = undefined;
    phrase.onend = phrase.onerror = null;
    setPlaying(undefined);
    try { window.speechSynthesis.cancel(); } catch { /* The voice was removed. */ }
  }, []);

  useEffect(() => {
    if (!active || blocked) stop();
  }, [active, blocked, stop]);
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const refresh = () => setAvailable(voices().length > 0);
    const hide = () => { if (document.hidden) stop(); };
    refresh();
    synth.addEventListener("voiceschanged", refresh);
    document.addEventListener("visibilitychange", hide);
    return () => {
      synth.removeEventListener("voiceschanged", refresh);
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, [stop]);

  function read(lines: readonly string[], start = 0, whole = false) {
    stop();
    if (!active || blocked || document.hidden) return;
    const local = voices();
    if (!local.length) return setAvailable(false);
    function speak(index: number) {
      try {
        const voice = local[index % Math.min(2, local.length)];
        const phrase = new SpeechSynthesisUtterance(lines[index]);
        phrase.voice = voice;
        phrase.lang = voice.lang;
        phrase.rate = rate;
        phrase.onend = () => {
          if (current.current !== phrase) return;
          current.current = undefined;
          if (whole && !document.hidden && index + 1 < lines.length) speak(index + 1);
          else setPlaying(undefined);
        };
        phrase.onerror = () => {
          if (current.current !== phrase) return;
          current.current = undefined;
          setPlaying(undefined);
          setAvailable(false);
        };
        current.current = phrase;
        setPlaying(index);
        window.speechSynthesis.speak(phrase);
      } catch {
        current.current = undefined;
        setAvailable(false);
        setPlaying(undefined);
      }
    }
    speak(start);
  }

  return { available, playing, stop, read, rate, speed: (n: number) => { stop(); setRate(n); } };
}

export type Reader = ReturnType<typeof useReader>;

export function Playback({ reader, lines, label }: { reader: Reader; lines: readonly string[]; label?: string }) {
  const busy = reader.playing !== undefined;
  if (!reader.available) return (
    <p className="mt-2 text-footnote text-ink-2">
      {tr("Для озвучки нужен английский голос на устройстве. Пока можно читать реплики.")}
    </p>
  );
  return <div className="en-controls">
    <button type="button" className="en-play text-subhead font-semibold"
      onClick={() => busy ? reader.stop() : reader.read(lines, 0, true)}>
      {busy ? <Pause size={16}/> : <Play size={16}/>}
      {busy ? tr("Остановить") : label ?? tr("Прослушать")}
    </button>
    <div role="group" aria-label={tr("Скорость речи")} className="en-speed text-footnote">
      {[0.7, 1, 1.2].map(speed => <button key={speed} type="button" aria-pressed={reader.rate === speed}
        onClick={() => reader.speed(speed)}>{speed}×</button>)}
    </div>
  </div>;
}

export function Listen({ sentence }: { sentence: string }) {
  const reader = useReader();
  return <Playback reader={reader} lines={[sentence]} />;
}
