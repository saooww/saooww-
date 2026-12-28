import { createContext, useContext, useEffect, useRef, type ReactNode, type RefObject } from "react";
import { motion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { ChevronLeft } from "../ui/glyphs";
import { cn } from "../lib/cn";
import { usePhone } from "../features/home/nightfall/City";
import { NightTools } from "./NightTitle";
import { MONEY_TABS, useUI, type Route, type Tab } from "../store/ui";
import { IconButton } from "../ui/primitives";
import { tr } from "../i18n/i18n";

export interface RouteCtx {
  tab: Tab;
  route: Route;
  isRoot: boolean;
  active: boolean;
}

export const RouteContext = createContext<RouteCtx>({ tab: "home", route: { key: "root", name: "root" }, isRoot: true, active: true });

export function useRoute() {
  return useContext(RouteContext);
}

export interface ScreenProps {
  title?: string;
  /** Large title at the top of the content that collapses into the bar */
  large?: boolean;
  /** The screen draws its own large title; the bar title fades in on scroll */
  ownTitle?: boolean;
  actions?: ReactNode;
  /** Replaces the whole bar content (home screen) */
  header?: ReactNode;
  pinned?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Extra content pinned under the bar (search, filters) */
  subheader?: ReactNode;
  scrollRef?: RefObject<HTMLDivElement>;
  onBack?: () => void;
  /** No canvas background (the screen draws its own) */
  bare?: boolean;
  /** Wider column on big screens (lists that flow into two columns) */
  wide?: boolean;
  /** Fades the top bar together with custom transitions */
  chromeOpacity?: MotionValue<number>;
}

export const BAR_H = 52;

/**
 * A screen: scroll container + top bar. With `large`, the title lives in the
 * content and fades into the bar as you scroll, the way iOS does it.
 */
export function Screen({ title, large, ownTitle, actions, header, pinned, children, className, subheader, scrollRef, onBack, bare, wide, chromeOpacity }: ScreenProps) {
  const { tab, isRoot } = useRoute();
  const mobile = usePhone();
  const night = isRoot && mobile;
  const money = night && MONEY_TABS.includes(tab);
  const fixed = money || (night && !!pinned);
  const top = `calc(var(--safe-top) + ${BAR_H}px)`;
  const ownRef = useRef<HTMLDivElement>(null);
  const ref = scrollRef ?? ownRef;
  const { scrollY } = useScroll({ container: ref });
  const barBg = useTransform(scrollY, [0, 12], [0, 1]);
  const collapsing = large || ownTitle;
  const titleOpacity = useTransform(scrollY, [0, 29], [1, 0]);
  const compactTitle = useTransform(scrollY, collapsing ? [ownTitle ? 90 : 30, ownTitle ? 120 : 52] : [0, 1], [collapsing ? 0 : 1, 1]);
  const retap = useUI((s) => s.retap[tab]);
  const pop = useUI((s) => s.pop);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (isRoot) ref.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [retap, isRoot, ref]);

  return (
    <div className={cn("absolute inset-0 overflow-hidden", night ? "nf-root" : !bare && "app-canvas", fixed && "nf-fixed")} style={fixed ? {paddingTop: top} : undefined}>
      {fixed && <div className="nf-pinned">{money ? <div className="nf-switch">{header}</div> : pinned}</div>}
      <div ref={ref} className={cn("scroll-y absolute inset-0 nf-scroll", className)} style={{ paddingTop: fixed ? 0 : top, paddingBottom: "calc(var(--tabbar-space) + var(--dock) + 32px)" }}>
        <div className={cn("desk-col", wide && "desk-wide")}>
          {large && title && !night && <motion.h1 className="px-5 pb-4 pt-1 text-title-1 font-display" style={{ opacity: titleOpacity }}>{title}</motion.h1>}
          {subheader}
          {money ? <div className="nf-content">{children}</div> : children}
        </div>
      </div>

      {/* Top bar */}
      <motion.div className="absolute inset-x-0 top-0 z-20" style={{ height: `calc(var(--safe-top) + ${BAR_H}px)`, opacity: chromeOpacity }}>
        <motion.div className="blur-bar absolute inset-0 hairline-b" style={{ opacity: fixed ? 0 : barBg, background: "var(--header-bg)" }} />
        <div className={cn("desk-col absolute inset-x-0 bottom-0 flex items-center gap-2 px-4", wide && "desk-wide")} style={{ height: BAR_H }}>
          {night && tab !== "home" ? <NightTools title={money ? tr("Деньги") : tab === "more" ? tr("Профиль") : tr("Дела")} actions={actions} search={money && tab !== "transactions"} /> : header ? <>{header}{isRoot && MONEY_TABS.includes(tab) && actions}</> : (
            <>
              <div className="flex min-w-[40px] items-center">
                {!isRoot && <IconButton icon={ChevronLeft} label={tr("Назад")} iconSize={22} onClick={onBack ?? pop} />}
              </div>
              <motion.div className={cn("pointer-events-none absolute truncate text-center text-headline font-semibold", actions ? "inset-x-24" : "inset-x-16")} style={{ opacity: compactTitle }}>
                {title}
              </motion.div>
              <div className="ml-auto flex items-center gap-2">{actions}</div>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
