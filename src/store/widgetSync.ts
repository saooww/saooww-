import { create } from "zustand";
import { showcase } from "./showcase";
import { useData } from "./store";
import { useUI, nav } from "./ui";
import { widgetWeek } from "../lib/widgetSummary";

type Mode = "off" | "dates" | "amounts";
type Bridge = { postMessage: (request: object) => Promise<string> };
type NativeWindow = Window & { webkit?: { messageHandlers?: { ardessaWidgets?: Bridge } } };
const channel: Bridge | undefined = !showcase && typeof window !== "undefined" && window.self === window.top
  ? (window as NativeWindow).webkit?.messageHandlers?.ardessaWidgets : undefined;

// Device choice is deliberately outside AppData and all backups.
const key = "ardessa-native-widgets-1";
function savedMode(): Mode {
  if (channel) {
    try {
      const mode = localStorage.getItem(key);
      if (mode === "dates" || mode === "amounts") return mode;
    } catch { /* No persistent consent */ }
  }
  return "off";
}
export const useWidgetSync = create<{
  native: boolean; mode: Mode; error: boolean; saved: number; pending: boolean;
}>(() => ({ native: !!channel, mode: savedMode(), error: false, saved: 0, pending: false }));

let last = "", sequence = 0, timer = 0, started = false;
type QuickRoute = "expense" | "receipt" | "weekly";
let pending: QuickRoute | undefined;
async function send(op: "sync" | "clear", payload?: string, amounts = false) {
  if (!channel) return;
  const version = ++sequence;
  useWidgetSync.setState({ pending: true });
  try {
    const reply = await channel.postMessage(payload ? { op, payload, amounts } : { op });
    if (reply !== "ok") throw Error();
    if (version === sequence) useWidgetSync.setState({ saved: op === "sync" ? Date.now() : 0, pending:false, error:false });
  } catch {
    if (version === sequence) {
      last = "";
      useWidgetSync.setState({ pending:false, error:true });
    }
  }
}

export function refreshWidgets(force = true) {
  clearTimeout(timer);
  const { mode } = useWidgetSync.getState();
  const ui = useUI.getState();
  if (!channel || !ui.booted) return;
  if (ui.onboarding && mode !== "off") return setWidgetMode("off");
  if (ui.locked) {
    if (last !== "locked" || force) {
      last = "locked";
      return send("clear");
    }
    return;
  }
  if (mode === "off" || ui.onboarding) return;
  const state = useData.getState();
  const amounts = mode === "amounts" && !state.settings.hideAmounts;
  try {
    const week = widgetWeek(state, amounts);
    const fingerprint = JSON.stringify(week, (name, value) => name === "generatedAt" ? undefined : value);
    if (!force && last === fingerprint) return;
    last = fingerprint;
    return send("sync", JSON.stringify(week), amounts);
  } catch {
    last = "";
    void send("clear").then(() => useWidgetSync.setState({error:true}));
  }
}

export async function setWidgetMode(mode: Mode) {
  if (!channel) return;
  clearTimeout(timer);
  last = "";
  try {
    if (mode === "off") localStorage.removeItem(key);
    else localStorage.setItem(key, mode);
  } catch {
    useWidgetSync.setState({ mode:"off" });
    await send("clear");
    useWidgetSync.setState({ error:true });
    return;
  }
  useWidgetSync.setState({ mode });
  if (mode === "off") await send("clear");
  else await refreshWidgets();
}

export function manualWidgets() {
  if (channel && useWidgetSync.getState().mode === "off") {
    void channel.postMessage({ op: "manual" }).catch(() => useWidgetSync.setState({error:true}));
  }
}

function openQuickRoute() {
  const ui = useUI.getState();
  if (!pending || !ui.booted || ui.locked || ui.onboarding || document.hidden) return;
  const route = pending;
  const target = route === "expense" ? "composer" : route;
  const top = ui.sheets[ui.sheets.length - 1];
  if (top) {
    // Don't overwrite work in progress or queue a second copy of this draft.
    if (top.type === target && (route !== "expense" || top.props.kind === "expense")) pending = undefined;
    return;
  }
  pending = undefined;
  if (route === "weekly") {
    const stack = ui.stacks[ui.tab];
    if (stack[stack.length - 1].name !== "weekly") nav.push("weekly");
  } else if (route === "receipt") nav.sheet("receipt");
  else nav.sheet("composer", { kind:"expense" });
}

export function startWidgetSync() {
  if (started || !channel) return;
  started = true;
  const schedule = () => {
    clearTimeout(timer);
    const status = useWidgetSync.getState();
    if (status.mode === "off" && status.error) { void send("clear"); return; }
    if (status.mode !== "off") timer = window.setTimeout(() => refreshWidgets(false), 250);
  };
  for (const route of ["expense", "receipt", "weekly"] as const) {
    window.addEventListener("ardessa-" + route, () => { pending = route; openQuickRoute(); });
  }
  void channel.postMessage({ op:"ready" }).catch(() => useWidgetSync.setState({error:true}));
  useUI.subscribe((next, prev) => {
    if (next.locked !== prev.locked || next.booted !== prev.booted || next.onboarding !== prev.onboarding || next.today !== prev.today) {
      if (next.locked || next.onboarding) void refreshWidgets(false);
      else schedule();
    }
    if (pending) openQuickRoute();
  });
  useData.subscribe((next, prev) => {
    if (next.settings.hideAmounts && !prev.settings.hideAmounts) {
      if (useWidgetSync.getState().mode === "off") void send("clear");
      else void setWidgetMode("dates");
    } else schedule();
  });
  const flush = () => { void refreshWidgets(false); };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flush();
    else { schedule(); openQuickRoute(); }
  });
  window.addEventListener("pagehide", flush);
  window.addEventListener("ardessa-resume", () => { schedule(); openQuickRoute(); });
  window.setInterval(() => {
    if (!document.hidden && useWidgetSync.getState().mode !== "off" && Date.now() - useWidgetSync.getState().saved >= 3600000) void refreshWidgets();
  }, 60000);
  const ui = useUI.getState();
  if (ui.booted && (ui.locked || ui.onboarding)) void refreshWidgets(false);
  else schedule();
}
