import { useEffect } from "react";
import { listenForFeedback } from "../lib/interfaceSounds";
import { useOpticalMotion } from "./useOpticalMotion";
import { usePrivateText } from "./privateText";
import { AnimatePresence, motion } from "framer-motion";
import { CircleCheck, TriangleAlert } from "./glyphs";
import { useUI } from "../store/ui";
import { spring } from "./motion";

export function Toasts() {
  useEffect(listenForFeedback, []);
  const animate = useOpticalMotion();
  const display = usePrivateText();
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismissToast);
  const sheetsOpen = useUI((s) => s.sheets.length > 0);
  const locked = useUI((s) => s.locked);
  if (locked) return null;
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-[90] flex flex-col items-center gap-2 px-4"
      style={{ bottom: sheetsOpen ? "calc(var(--safe-bottom) + 16px)" : "calc(var(--tabbar-space) + var(--dock) + 12px)" }}
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout={animate}
            initial={animate ? { opacity: 0, y: 12, scale: 0.97 } : false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={animate ? { opacity: 0, y: 8, scale: 0.97, transition: { duration: 0.16 } } : {opacity:0,transition:{duration:0}}}
            transition={animate ? spring.snappy : {duration:0}}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => info.offset.y > 30 && dismiss(t.id)}
            className="glass pointer-events-auto flex min-h-[50px] w-full max-w-[420px] items-center gap-3 rounded-[18px] py-2 pl-4 pr-2"
          >
            {(t.tone === "positive" || (t.action && t.tone !== "warning")) && (
              <motion.span aria-hidden className="shrink-0 text-positive" initial={animate ? { scale:.65, opacity:0 } : false}
                animate={{scale:1,opacity:1}} transition={animate ? {...spring.press, delay:.055} : {duration:0}}>
                <CircleCheck size={19} />
              </motion.span>
            )}
            {t.tone === "warning" && <TriangleAlert size={18} className="shrink-0 text-warning" />}
            <span className="min-w-0 flex-1 text-callout text-ink">{display(t.text)}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action!.run();
                  dismiss(t.id);
                }}
                className="min-h-11 shrink-0 rounded-sm px-3 text-callout font-semibold text-accent-ink active:opacity-60"
              >
                {display(t.action.label)}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
