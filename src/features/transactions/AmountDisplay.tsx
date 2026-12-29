import { motion } from "framer-motion";
import { cn } from "../../lib/cn";
import { currencySymbol, formatInputBuffer } from "../../lib/money";
import { spring } from "../../ui/motion";
import { tr } from "../../i18n/i18n";
import { useOpticalMotion } from "../../ui/useOpticalMotion";

function sizeFor(len: number, compact?: boolean): number {
  const base = compact ? 34 : 58;
  if (len <= 6) return base;
  if (len <= 9) return Math.round(base * 0.84);
  if (len <= 12) return Math.round(base * 0.7);
  return Math.round(base * 0.6);
}

/** The big amount being typed. New digits rise into place; a caret shows where input goes. */
export function AmountDisplay({
  buffer,
  currency,
  active = true,
  compact,
  sign,
  onClick,
  label,
  glow
}: {
  buffer: string;
  currency: string;
  active?: boolean;
  compact?: boolean;
  sign?: "+" | "−";
  onClick?: () => void;
  label?: string;
  /** Soft light behind the figure, tinted by the kind of operation */
  glow?: string;
}) {
  const animated = useOpticalMotion();
  const { int, frac } = formatInputBuffer(buffer);
  const empty = !buffer;
  const text = int + frac;
  const size = Math.min(sizeFor(text.length, compact), Math.floor(400 / (text.length + 2)));
  const chars = text.split("");

  const content = (
    <div className={cn("relative flex flex-col items-center", !active && "opacity-45")}>
      {glow && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-24 -inset-y-12"
          animate={{ opacity: empty ? 0.35 : 1, scale: empty ? 0.85 : 1 }}
          transition={{ duration: animated ? 0.26 : 0, ease: [0.22, 1, 0.36, 1] }}
          style={{ background: `radial-gradient(50% 50% at 50% 55%, ${glow}, transparent 100%)` }}
        />
      )}
      {label && <div className="section-label relative mb-1.5">{label}</div>}
      <div
        className="num-display relative flex items-baseline justify-center whitespace-nowrap leading-none"
        style={{ fontSize: `min(${size}px,${130 / (text.length + 3)}vw)`, minHeight: "1.12em" }}
        aria-live="polite"
        aria-label={tr("Сумма: {0} {1}", text, currencySymbol(currency))}
      >
        {sign && !empty && <span className={cn("mr-[0.06em]", sign === "+" ? "text-positive" : "text-ink-2")}>{sign}</span>}
        {chars.map((ch, i) =>
          ch === "\u202F" ? (
            // a fixed gap — a plain space would collapse inside the flex row
            <span key={i} className="inline-block w-[0.22em]" />
          ) : (
            <motion.span
              key={i}
              className={empty ? "text-ink-3" : "text-ink"}
              initial={empty || !animated ? false : { y: size * 0.14, opacity: .84 }}
              animate={{ y: 0, opacity: 1 }}
              transition={animated ? spring.snappy : { duration: 0 }}
            >
              {ch}
            </motion.span>
          )
        )}
        {active && (
          <span aria-hidden="true" className="ml-[3px] inline-block w-[2.5px] self-center rounded-full" style={{ height: size * 0.78, background: "var(--optic, var(--accent))", animation: animated ? "caret 1.1s steps(1) infinite" : undefined }} />
        )}
        <span className="ml-[0.18em] text-[0.5em] font-medium tracking-normal text-ink-2" style={{ fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif" }}>
          {currencySymbol(currency)}
        </span>
      </div>
    </div>
  );

  if (!onClick) return content;
  return (
    <button type="button" onClick={onClick} className="block">
      {content}
    </button>
  );
}
