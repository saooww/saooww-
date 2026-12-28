import { useData } from "../../../store/store";
import { tr } from "../../../i18n/i18n";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MutableRefObject, type ReactNode } from "react";
import { useCardModels } from "../WalletCarousel";
import { MONEY_TABS, useUI } from "../../../store/ui";
import { useOpticalMotion } from "../../../ui/useOpticalMotion";
import { Wordmark } from "../../../ui/Brand";
import { accountView, flight } from "./scene.mjs";
import { mountRenderer, type Draw } from "./render";

function camera(host: HTMLElement, motion: boolean, initial: number, done: () => void, quick: boolean, palette: string | undefined) {
  let at = initial, speed = 0, target = initial;
  let previous = 0, time = 0, start = 0, raf = 0, slow = 0, idle = 0;
  let dragStart: number | undefined;
  let dragTarget = initial;
  let disposed = false, active = false, visible = false, live = false, touring = false;
  // This is the only container the renderer writes to. Moving it to the
  // dialog retains the GL context, textures, clock and real angular velocity.
  const film = document.createElement("div");
  film.className = "nf-film";
  host.append(film);
  let draw: Draw | undefined;
  let path: ReturnType<typeof flight> | undefined;

  function repaint() {
    if (idle) { window.clearTimeout(idle); idle = 0; }
    if (!disposed && !raf && draw && active && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  // Park the RAF loop between ambient light updates. A tap or pan wakes
  // it immediately, even on a 120 Hz screen. Hidden scenes stay asleep.
  function ambient(delay: number) {
    idle = window.setTimeout(repaint, delay);
  }
  function resume() {
    previous = 0;
    cancelAnimationFrame(raf);
    raf = 0;
    host.parentElement?.classList.toggle("nf-playing", motion && visible && active && !document.hidden);
    repaint();
  }
  function move(to: number, settle = false) {
    if (!path && !settle) previous = 0;
    start = time;
    const route = flight(at, to, speed, touring);
    // Finish a released pan quickly. Match the starting derivative even if a
    // second gesture interrupts a moving camera.
    if (settle || (quick && !touring)) {
      const gap = Math.abs(to - at);
      const duration = Math.min(route.duration, quick ? .36 : Infinity, .20 + .67 * Math.sqrt(gap) + .73 * gap);
      const scale = route.duration / duration;
      const tail = flight(at, to, speed / scale);
      path = { duration, sample(t) {
        const [p, v] = tail.sample(t * scale);
        return [p, v * scale];
      } };
    } else path = route;
    repaint();
  }
  function frame(t: number) {
    raf = 0;
    if (!draw || !active || !visible || document.hidden) return;
    const elapsed = previous ? t - previous : 0;
    if (previous && !path && dragStart === undefined && live && elapsed < 72) { ambient(72 - elapsed); return; }
    if (path && live && previous) {
      // Isolated hitches from opening a sheet must not permanently degrade
      // the glass detail. Downscale only under sustained frame pressure.
      slow = elapsed > 41 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 15) {
        const canvas = film.querySelector("canvas");
        if (canvas && canvas.width > 480) canvas.width = canvas.height = Math.max(480, Math.round(canvas.width * .8));
        slow = 0;
      }
    }
    previous = t;
    const dt = Math.min(80, elapsed) / 1000;
    time += dt;
    if (dragStart !== undefined) {
      // Closed-form critically damped tracking. A fast flick, including a
      // wrap to the last wallet, cannot jump several views in one frame.
      // Release continues at the actual camera speed, not the finger speed.
      const lag = Math.max(-.062, Math.min(.062, at - dragTarget));
      const rate = 38, decay = Math.exp(-rate * dt);
      const slope = speed + rate * lag;
      at += (lag + slope * dt) * decay - lag;
      speed = (speed - rate * slope * dt) * decay;
      if (Math.abs(at - dragTarget) < .00001 && Math.abs(speed) < .001) {
        at = dragTarget;
        speed = 0;
      }
    } else if (path) {
      [at, speed] = path.sample(time - start);
      if (touring) film.parentElement?.style.setProperty("--orbit", String(Math.min(1, (time - start) / path.duration)));
      if (time - start >= path.duration) {
        path = undefined;
        touring = false;
        done();
      }
    }
    draw(at, time, speed);
    if (path || (dragStart !== undefined && at !== dragTarget)) repaint();
    else if (dragStart === undefined && live && motion && !quick) ambient(68);
  }

  const watch = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; resume(); });
  watch.observe(host);
  document.addEventListener("visibilitychange", resume);
  const release = mountRenderer(film, motion, (fn, isLive) => {
    draw = fn;
    live = isLive;
    host.dataset.mode = isLive ? "webgl" : "frames";
    repaint();
  }, repaint, { palette });
  return {
    present(slot: HTMLDivElement) {
      slot.style.setProperty("--orbit", "0");
      slot.append(film);
      repaint();
      return () => { if (!disposed) { host.append(film); repaint(); } };
    },
    active(value: boolean) { active = value; resume(); },
    scrub(next: number, fraction: number) {
      if (!motion || touring || !active) return;
      if (dragStart === undefined) {
        dragStart = at;
        if (!path) previous = 0;
      }
      path = undefined;
      const delta = next - dragStart - 4 * Math.round((next - dragStart) / 4);
      dragTarget = dragStart + delta * fraction;
      repaint();
    },
    cancelPan() {
      if (dragStart !== undefined) this.choose(target);
    },
    choose(next: number, direction = 0) {
      const settle = dragStart !== undefined;
      dragStart = undefined;
      target = next;
      touring = false;
      done();
      // Retarget from the last displayed position, even on an interrupted swipe.
      const distance = ((next - at) % 4 + 4) % 4;
      if (!motion || !draw || (Math.min(distance, 4 - distance) < .00001 && Math.abs(speed) < .001)) {
        at = next;
        path = undefined;
        speed = 0;
        repaint();
      } else {
        const backwards = distance > 2 || (Math.abs(distance - 2) < 1e-6 && direction < 0);
        move(at + distance - (backwards ? 4 : 0), settle);
      }
    },
    tour() {
      if (touring) { this.choose(target); return; }
      // A tour never selects a different account or changes transaction defaults.
      dragStart = undefined;
      touring = true;
      move(at + 4 + (target - at - Math.round((target - at) / 4) * 4));
    },
    dispose() {
      disposed = true;
      window.clearTimeout(idle);
      cancelAnimationFrame(raf);
      watch.disconnect();
      document.removeEventListener("visibilitychange", resume);
      release();
      film.remove();
    }
  };
}

// A single long-lived canvas, separate from the six independently scrolling stacks.
const TourContext = createContext({ tour: false, toggle: () => {}, finish: () => {}, control: undefined as MutableRefObject<ReturnType<typeof camera> | undefined> | undefined });
export function useAccountCamera() {
  return useContext(TourContext).control;
}
const phone = matchMedia("(max-width: 1023px)");
function listen(fn: () => void) {
  phone.addEventListener("change", fn);
  return () => phone.removeEventListener("change", fn);
}
export function usePhone() {
  return useSyncExternalStore(listen, () => phone.matches);
}

export function Skyline({ children }: { children: ReactNode }) {
  const mobile = usePhone();
  const control = useRef<ReturnType<typeof camera>>();
  const [tour, setTour] = useState(false);
  const finish = useMemo(() => () => setTour(false), []);
  const api = useMemo(() => ({
    tour, finish, control, toggle() {
      if (control.current) {
        control.current.tour();
        setTour(!tour);
      }
    }
  }), [tour, finish]);
  return (
    <TourContext.Provider value={api}>
      {mobile && <City shared={control} />}
      {children}
    </TourContext.Provider>
  );
}

export function City({ shared }: { shared?: MutableRefObject<ReturnType<typeof camera> | undefined> }) {
  const host = useRef<HTMLDivElement>(null);
  const { tour, finish, control: local } = useContext(TourContext);
  const control = shared ?? local!;
  const motion = useOpticalMotion();
  const quick = useData(s => !!s.settings.quickCamera);
  const palette = useData(s => s.settings.palette);
  const tab = useUI(s => s.tab);
  const depth = useUI(s => s.stacks[s.tab].length);
  const covered = useUI(s => Boolean(s.sheets.length || s.story));
  const cards = useCardModels();
  const index = useUI(s => s.homeCardIndex);
  const section = !shared || tab === "home" ? "home" : MONEY_TABS.includes(tab) ? "money" : tab;
  const angle = accountView(Math.max(0, Math.min(index, cards.length - 1)), cards.length);
  const initial = useRef(angle);
  const [inFrame, setInFrame] = useState(true);
  useEffect(() => {
    const scene = camera(host.current!, motion, initial.current, finish, quick, palette);
    control.current = scene;
    return () => { scene.dispose(); control.current = undefined; };
  }, [motion, control, finish, quick, palette]);
  useEffect(() => {
    if (!shared) return;
    const frame = host.current!.closest<HTMLElement>(".nf-stage")!;
    // Keep the skyline attached to the scroll of the visible stack, without
    // sending scroll events through the React tree.
    const main = frame.parentElement!;
    function sync() {
      const current = main.querySelector<HTMLElement>('[aria-hidden="false"][data-root-tab] .nf-root > .scroll-y');
      const y = Math.max(0, current?.scrollTop ?? 0);
      const h = frame.clientHeight || 1;
      frame.style.transform = "translate3d(0," + (-Math.min(h, y) * .44) + "px,0)";
      frame.style.opacity = String(Math.max(0, 1 - y / (h * .66)));
      setInFrame(y < h * .66);
    }
    sync();
    main.addEventListener("scroll", sync, true);
    return () => main.removeEventListener("scroll", sync, true);
  }, [shared, tab, depth]);
  useEffect(() => {
    const active = tab === "home" && depth === 1 && !covered && inFrame;
    control.current?.active(active);
    if (tour && (!active || !motion)) control.current?.choose(initial.current);
  }, [motion, tab, depth, covered, inFrame, control, shared, tour, quick, palette]);
  useEffect(() => {
    const direction = Math.sign(angle - initial.current);
    initial.current = angle;
    control.current?.choose(angle, direction);
  }, [motion, angle, control]);
  const world = <div className="nf-world" data-quick={quick || undefined} aria-hidden="true"><div className="nf-view" ref={host} /></div>;
  return shared ? <div className="nf-stage" data-scene={section} aria-hidden="true">{world}</div> : world;
}

export function TourButton() {
  const motion = useOpticalMotion();
  const { tour, toggle, control } = useContext(TourContext);
  const dialog = useRef<HTMLDialogElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const homeFit = useRef("");
  const [leaving, setLeaving] = useState(false);
  const shown = motion && (tour || leaving);
  useLayoutEffect(() => {
    if (tour) { setLeaving(true); return; }
    const modal = dialog.current;
    if (!leaving || !modal || !motion || !modal.animate) { setLeaving(false); return; }
    const film = slot.current?.firstElementChild;
    const bar = modal.querySelector(".nf-cinema-bar");
    const timing = { duration: 560, easing: "cubic-bezier(.36,.02,.16,1)", fill: "forwards" } as const;
    // Do not dissolve two different views of the sign into each other.
    // Even an early cancel starts from the exact current transition frame.
    const shrink = film && homeFit.current ? film.animate(
      [{ transform: getComputedStyle(film).transform }, { transform: homeFit.current }], timing
    ) : null;
    const chrome = bar?.animate([{opacity: 1}, {opacity: 0}], { duration: 160, fill: "forwards" });
    const exit = modal.animate([
      { backgroundColor: getComputedStyle(modal).backgroundColor, opacity: 1 },
      { backgroundColor: "transparent", opacity: shrink ? 1 : 0 }
    ], timing);
    exit.onfinish = () => setLeaving(false);
    return () => {
      exit.onfinish = null;
      exit.cancel();
      chrome?.cancel();
      shrink?.cancel();
    };
  }, [tour, leaving, motion]);
  useLayoutEffect(() => {
    const modal = dialog.current;
    const screen = slot.current;
    const camera = control?.current;
    if (!shown || !modal || !screen || !camera) return;
    const restoreFocus = button.current;
    const frame = modal.closest(".app-main")?.querySelector(".nf-view .nf-film");
    const start = frame?.getBoundingClientRect();
    homeFit.current = "";
    modal.showModal();
    const restore = camera.present(screen);
    const film = screen.firstElementChild as HTMLElement;
    const end = film.getBoundingClientRect();
    if (start?.width && end.width && film.animate) {
      // Match the exact lens position in the header on the first frame.
      const offset = "translate3d(" + (start.left - end.left) + "px," + (start.top - end.top) + "px,0)";
      homeFit.current = offset + " scale(" + start.width / end.width + ")";
      film.animate([{ transform: homeFit.current }, { transform: "none" }],
        { duration: 720, easing: "cubic-bezier(.22,.82,.22,1)" });
    }
    return () => {
      film.getAnimations().forEach(a => a.cancel());
      restore();
      modal.close();
      restoreFocus?.focus({ preventScroll: true });
    };
  }, [shown, control]);
  if (!motion) return null;
  return (
    <>
      <button ref={button} type="button" className="nf-tour" aria-label={tr("Облёт") + " · Ardessa Industries · 360°"} aria-haspopup="dialog"
        aria-pressed={tour} aria-hidden={shown || undefined} onClick={toggle}>
        <span>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M4.6 2.6 Q4 2.3 4 3v10q0 .7.6.4l8.4-5q.7-.4 0-.8z" />
          </svg>{tr("Облёт")}
        </span>
      </button>
      <dialog ref={dialog} className="nf-cinema" data-returning={shown && !tour || undefined} aria-label="Ardessa Industries"
        onCancel={e => { e.preventDefault(); if (tour) toggle(); }}>
        <div ref={slot} className="nf-projection" aria-hidden="true" />
        <div className="nf-cinema-bar">
          <Wordmark />
          <button type="button" onClick={() => { if (tour) toggle(); }} aria-pressed={tour} aria-label={tr("Закрыть") + " · 360°"}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M5 5l14 14m-14 0L19 5" />
            </svg>
          </button>
        </div>
      </dialog>
    </>
  );
}
