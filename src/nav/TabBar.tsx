import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useData } from "../store/store";
import { OpticalGlyph } from "../ui/OpticalGlyph";
import { Search } from "../ui/glyphs";
import { FullLogo } from "../ui/Brand";
import { cn } from "../lib/cn";
import { haptic } from "../lib/haptics";
import { MONEY_TABS, nav, useUI, type Tab } from "../store/ui";
import { INTRO_SHIFT, introActive } from "../ui/intro";
import { spring } from "../ui/motion";
import { tr } from "../i18n/i18n";
import "./dock36.css";

type Item = { id: "home" | "money" | "planner" | "more"; label: string; optical: "home" | "wallet" | "tasks" | "profile"; slot: number };

const ITEMS: Item[] = [
  { id: "home", label: tr("Главная"), optical: "home", slot: 0 },
  { id: "money", label: tr("Деньги"), optical: "wallet", slot: 1 },
  { id: "planner", label: tr("Дела"), optical: "tasks", slot: 3 },
  { id: "more", label: tr("Профиль"), optical: "profile", slot: 4 }
];

const itemOf = (tab: Tab): Item["id"] => (MONEY_TABS.includes(tab) ? "money" : (tab as Item["id"]));

/** One moving indicator for four sections. The centre action is outside the tablist. */
export function TabBar() {
  const tab = useUI((s) => s.tab);
  const setTab = useUI((s) => s.setTab);
  const moneyTab = useUI((s) => s.moneyTab);
  const [intro] = useState(introActive);
  const animations = useData((s) => s.settings.animations);
  const reduced = useReducedMotion();
  const animate = animations && !reduced;
  const current = itemOf(tab);
  const slot = ITEMS.find((i) => i.id === current)?.slot ?? 0;

  return (
    <>
    {/* wide screens: a rail on the left instead of the floating capsule */}
    <aside aria-label={tr("Разделы")} className="desk-rail hidden">
      <div className="px-3 pb-6 pt-1"><FullLogo size={20} layout="row" /></div>
      <button type="button" onClick={() => { haptic("medium"); nav.sheet("create"); }} className="fill-accent mb-5 flex h-11 items-center justify-center gap-2 rounded-[14px] text-callout font-semibold text-[var(--accent-on)] shadow-[0_10px_24px_-12px_var(--accent)] transition-transform active:scale-[0.98]">
        <OpticalGlyph name="plus" size={19} />{tr("Создать")}
      </button>
      <div role="tablist" aria-orientation="vertical" className="flex flex-col gap-1.5">
        {ITEMS.map(({ id, label, optical }) => {
          const active = id === current;
          const target: Tab = id === "money" ? moneyTab : id;
          return (
            <button key={id} type="button" role="tab" aria-selected={active} aria-label={label} onClick={() => setTab(active ? tab : target)} className={cn("flex h-11 items-center gap-3 rounded-full px-3.5 text-callout font-medium transition-colors", active ? "bg-surface text-ink" : "text-ink-2 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] hover:text-ink")}>
              <OpticalGlyph name={optical} size={21} active={active} className={active ? "text-accent-ink" : undefined} />
              {label}
            </button>
          );
        })}
      </div>
      <div className="mt-auto pt-4 hairline-t">
        <button type="button" onClick={() => nav.sheet("search")} className="tile flex h-11 w-full items-center gap-2.5 rounded-full px-3.5 text-subhead text-ink-2 transition-colors hover:text-ink">
          <Search size={18} />
          <span className="flex-1 text-left">{tr("Поиск")}</span>
          <kbd className="rounded-md bg-[color-mix(in_srgb,var(--ink)_8%,transparent)] px-1.5 py-0.5 font-sans text-[11px] font-medium text-ink-3">⌘K</kbd>
        </button>
      </div>
    </aside>
    <nav aria-label={tr("Разделы")} className="desk-hide pointer-events-none fixed inset-x-0 z-40 nf-dock dock36" style={{ bottom: "var(--tabbar-bottom)" }}>
      <motion.div
        className="nf-nav pointer-events-auto relative mx-auto flex max-w-[620px]"
        style={{ height: "var(--tabbar-h)" }}
        initial={intro && animate ? { y: 16, opacity: 0 } : false}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.85 + INTRO_SHIFT }}
      >
        <div role="tablist" className="horizon-dock glass relative grid min-w-0 flex-1 grid-cols-5 p-[5px]">
        {/* One indicator that slides by transform: a shared-layout animation here would
            make the motion library re-measure every animated element in the app. */}
        <motion.span
          aria-hidden="true"
          className="horizon-glider pointer-events-none absolute left-[5px] top-0"
          style={{ width: "calc((100% - 10px) / 5)" }}
          initial={false}
          animate={{ x: `${slot * 100}%` }}
          transition={animate ? spring.smooth : { duration: 0 }}
        />
        {ITEMS.map(({ id, label, optical, slot: col }) => {
          const active = id === current;
          const target: Tab = id === "money" ? moneyTab : id;
          return (
            <motion.button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={label}
              whileTap={animate ? { scale: 0.9 } : undefined}
              transition={spring.press}
              onClick={() => {
                if (!active) haptic();
                setTab(active ? tab : target);
              }}
              style={{ gridColumn: col + 1, gridRow: 1 }}
              className={cn("relative flex flex-col items-center justify-center gap-[4px] rounded-[21px]", animate && "transition-colors duration-200", active ? "text-ink" : "text-ink-2")}
            >
              <OpticalGlyph name={optical} size={23} active={active} className={cn("relative", active && "text-accent-ink")} />
              <span className="relative max-w-full truncate text-[11px] font-semibold leading-tight max-[359px]:text-[10px]">{label}</span>
            </motion.button>
          );
        })}
        </div>
          <motion.button
            type="button"
            aria-label={tr("Создать")}
            initial={false}
            animate="rest"
            whileTap={animate ? "pressed" : undefined}
            onClick={() => {
              haptic("medium");
              nav.sheet("create");
            }}
            className="horizon-create absolute fill-accent grid h-[48px] w-[48px] place-items-center rounded-full text-[var(--accent-on)]"
          >
            {/* Keep the target and its mounting ring stationary as the cap travels. */}
            <motion.span
              aria-hidden="true"
              className="dock36-cap"
              variants={{
                rest: { scale: 1, y: 0, transition: animate ? { ...spring.press, damping: 27 } : { duration: 0 } },
                pressed: { scale: 0.927, y: 1, transition: spring.press }
              }}
            >
              <OpticalGlyph name="plus" size={25} active />
            </motion.span>
          </motion.button>
      </motion.div>
    </nav>
    </>
  );
}
