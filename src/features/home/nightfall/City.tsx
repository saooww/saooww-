import { useEffect, useRef, useState } from "react";
import { useRoute } from "../../../nav/Screen";
import { useUI } from "../../../store/ui";
import { useOpticalMotion } from "../../../ui/useOpticalMotion";
import { flight } from "./scene.mjs";
import { mountRenderer, type Draw } from "./render";

function camera(host: HTMLElement, motion: boolean, initial: number, done: () => void) {
  let at = initial, goal = initial, speed = 0, target = initial;
  let previous = 0, time = 0, start = 0, raf = 0, slow = 0;
  let disposed = false, active = false, visible = false, live = false, legs = 0;
  let draw: Draw | undefined;
  let path: ReturnType<typeof flight> | undefined;

  function repaint() {
    if (!disposed && !raf && draw && active && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function resume() {
    previous = 0;
    cancelAnimationFrame(raf);
    raf = 0;
    host.parentElement?.classList.toggle("nf-playing", motion && visible && active && !document.hidden);
    repaint();
  }
  function move(to: number) {
    goal = to;
    start = time;
    path = flight(at, to, speed);
    repaint();
  }
  function frame(t: number) {
    raf = 0;
    if (!draw || !active || !visible || document.hidden) return;
    const elapsed = previous ? t - previous : 0;
    if (previous && !path && live && elapsed < 80) { repaint(); return; }
    if (path && live && elapsed > 41 && ++slow > 15) {
      const canvas = host.querySelector("canvas");
      if (canvas && canvas.width > 480) canvas.width = canvas.height = Math.round(canvas.width * 0.8);
      slow = 0;
    }
    previous = t;
    time += Math.min(80, elapsed) / 1000;
    if (path) {
      [at, speed] = path.sample(time - start);
      if (time - start >= path.duration) {
        path = undefined;
        if (legs && --legs) move(goal + 1);
        else done();
      }
    }
    draw(at, time, speed);
    if (path || (live && motion)) repaint();
  }

  const watch = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; resume(); });
  watch.observe(host);
  document.addEventListener("visibilitychange", resume);
  const release = mountRenderer(host, motion, (fn, isLive) => {
    draw = fn;
    live = isLive;
    repaint();
  }, repaint);
  return {
    active(value: boolean) { active = value; resume(); },
    choose(next: number, direction = 0) {
      target = next;
      legs = 0;
      done();
      // Retarget from the last displayed position, even on an interrupted swipe.
      const distance = ((next - at) % 4 + 4) % 4;
      if (!motion || !draw) {
        at = goal = next;
        path = undefined;
        speed = 0;
        repaint();
      } else {
        const backwards = distance > 2 || (Math.abs(distance - 2) < 1e-6 && direction < 0);
        move(at + distance - (backwards ? 4 : 0));
      }
    },
    tour() {
      if (legs) { this.choose(target); return; }
      // A tour never selects a different account or changes transaction defaults.
      legs = 4;
      move(at + 1 + (target - at - Math.round((target - at) / 4) * 4));
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      watch.disconnect();
      document.removeEventListener("visibilitychange", resume);
      release();
    }
  };
}

export function City({ index, count, direction }: { index: number; count: number; direction: number }) {
  const host = useRef<HTMLDivElement>(null);
  const control = useRef<ReturnType<typeof camera>>();
  const motion = useOpticalMotion();
  const { active } = useRoute();
  const covered = useUI((s) => Boolean(s.sheets.length || s.story));
  const [tour, setTour] = useState(false);
  const angle = 4 * index / Math.max(1, count);
  const initial = useRef(angle);
  useEffect(() => {
    const scene = camera(host.current!, motion, initial.current, () => setTour(false));
    control.current = scene;
    return () => scene.dispose();
  }, [motion]);
  useEffect(() => { control.current?.active(active && !covered); }, [motion, active, covered]);
  useEffect(() => {
    initial.current = angle;
    control.current?.choose(angle, direction);
  }, [motion, angle, direction]);
  return (
    <>
      <div className="nf-world" aria-hidden="true"><div className="nf-view" ref={host} /></div>
      {motion && (
        <button type="button" className="nf-tour" aria-label="Ardessa Industries · 360°" aria-pressed={tour}
          onClick={() => { control.current?.tour(); setTour(!tour); }}>
          <span>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d={tour ? "M4 3h3v10H4zm5 0h3v10H9z" : "M4.6 2.6 Q4 2.3 4 3v10q0 .7.6.4l8.4-5q.7-.4 0-.8z"} />
            </svg>360°
          </span>
        </button>
      )}
    </>
  );
}
