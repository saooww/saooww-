import { useMemo } from "react";
import { motion } from "framer-motion";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { spring } from "../../ui/motion";
import { Facet } from "../../ui/Facet";
import { MONTHS_SHORT_NOM, startOfMonth } from "../../lib/dates";
import { formatCompact } from "../../lib/money";
import { haptic } from "../../lib/haptics";
import { useLedger, useToday } from "../../store/hooks";
import { nav } from "../../store/ui";
import { tr } from "../../i18n/i18n";

/** Include the year even when December and January sit side by side. */
export function StoryRow() {
  const animated = useOpticalMotion();
  const { entries } = useLedger();
  const today = useToday();
  const months = useMemo(() => {
    const net = new Map<string, number>();
    for (const e of entries) {
      if (e.tx.kind !== "expense" && e.tx.kind !== "income") continue;
      const m = startOfMonth(e.day);
      net.set(m, (net.get(m) ?? 0) + (e.tx.kind === "income" ? e.base : -e.base));
    }
    return [...net.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 8);
  }, [entries]);
  if (!months.length) return null;
  const current = startOfMonth(today);

  return (
    <div className="scroll-x -mt-1 mb-4 flex gap-3 px-4 pb-1" role="list" aria-label={tr("Истории месяцев")}>
      {months.map(([m, net], i) => {
        const fresh = m === current;
        const month = Number(m.slice(5, 7)) - 1;
        return (
          <motion.button
            key={m}
            type="button"
            aria-label={tr("Итоги: {0}", `${MONTHS_SHORT_NOM[month]} ${m.slice(0, 4)}`)}
            onClick={() => {
              haptic();
              nav.story(m);
            }}
            whileTap={animated ? { scale: 0.96 } : undefined}
            initial={animated ? { opacity: 0, scale: 0.9 } : false}
            animate={{ opacity: 1, scale: 1 }}
            transition={animated ? { ...spring.snappy, delay: i * .018 } : { duration: 0 }}
            className="red-month"
            aria-current={fresh ? "date" : undefined}
          >
            <span className="red-month-label">
              <Facet name="calendar" tone={fresh?"red":"silver"} size={20}/>
              <span>{MONTHS_SHORT_NOM[month]} {m.slice(0,4)}</span>
            </span>
            <span className={net > 0 ? "num text-positive" : "num text-ink"}>
              {net > 0 ? "+" : net < 0 ? "−" : ""}
              {formatCompact(Math.abs(net))}
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}
