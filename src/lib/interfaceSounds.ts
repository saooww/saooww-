import { create } from "zustand";
import { showcase } from "../store/showcase";
import { useData } from "../store/store";
import { useUI, type Toast } from "../store/ui";

// This device choice is deliberately outside financial data and imported backups.
const key = "ardessa-interface-sounds-v1";
function saved() {
  try { return !showcase && localStorage.getItem(key) === "1"; }
  catch { return false; }
}
export const useSounds = create(() => ({ enabled: saved() }));
type ContextHost = Window & { webkitAudioContext?: typeof AudioContext; AudioContext?: typeof AudioContext };
const audioClass = () => {
  if (typeof window === "undefined") return;
  const host = window as ContextHost;
  return host.AudioContext ?? host.webkitAudioContext;
};
export const soundSupported = () => !!audioClass();

// Short, overlapping sine transients. The glassy overtone for a goal decays
// faster than the body. The timbre never encodes an amount or a counterparty.
type Cue = "ready" | "save" | "goal";
const layer = (start:number, end:number, delay:number, decay:number, gain:number) => ({
  source:{type:"sine" as const, frequency:{start,end}}, delay, envelope:{attack:0.005,decay}, gain
});
export const effects = {
  ready: {layers:[layer(448,642,0,.105,.068), layer(970,1030,.024,.075,.016)]},
  save: {layers:[layer(592,746,0,.092,.084), layer(1215,1180,.009,.047,.015)]},
  goal: {layers:[layer(536,728,0,.17,.078), layer(885,1080,.037,.13,.039), layer(2020,2110,.038,.076,.011)]}
};

export function confirmationCue(sheet:string | undefined, toast:Toast): Cue | undefined {
  if (toast.tone === "warning") return;
  if (sheet === "goal" && toast.tone === "positive") return "goal";
  if (!toast.action) return;
  if (sheet === "goalMoney") return "goal";
  if (sheet === "composer" || sheet === "receive" || sheet === "debtPay") return "save";
}

let audio: AudioContext | undefined;
let idle: number | undefined;
let greeted = false;

function release() {
  if (idle !== undefined) window.clearTimeout(idle);
  idle = undefined;
  const ctx=audio;
  audio=undefined;
  try { void ctx?.close().catch(()=>{}); } catch { /* detached WebView */ }
}

function audible() {
  const ui=useUI.getState();
  return useSounds.getState().enabled && ui.booted && !ui.locked && !ui.onboarding &&
    !useData.getState().settings.hideAmounts && !document.hidden;
}

function play(cue:Cue) {
  if (!audible()) return;
  const Audio = audioClass();
  if (!Audio) return;
  try {
    const ctx = audio ??= new Audio();
    if (ctx.state !== "running") void ctx.resume().catch(()=>{});
    const now = ctx.currentTime;
    for (const {source, gain, delay, envelope} of effects[cue].layers) {
      const start = now + delay, peak = start + envelope.attack, end = peak + envelope.decay;
      const osc = ctx.createOscillator(), amp = ctx.createGain();
      osc.type=source.type;
      osc.frequency.setValueAtTime(source.frequency.start,start);
      osc.frequency.exponentialRampToValueAtTime(source.frequency.end,peak + envelope.decay*.44);
      amp.gain.setValueAtTime(0,start);
      amp.gain.linearRampToValueAtTime(gain,peak);
      amp.gain.exponentialRampToValueAtTime(.0001,end);
      amp.gain.linearRampToValueAtTime(0,end+.004);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.onended=()=>{osc.disconnect();amp.disconnect();};
      osc.start(start);
      osc.stop(end+.005);
    }
    // A denied or interrupted audio session must never replay a stale cue.
    window.clearTimeout(idle);
    idle=window.setTimeout(release,420);
  } catch { release(); }
}

export function setSounds(enabled:boolean) {
  try {
    if (!showcase) {
      if (enabled) localStorage.setItem(key,"1");
      else localStorage.removeItem(key);
    }
  } catch { /* Session-only when storage is not available */ }
  useSounds.setState({enabled});
  if (!enabled) return release();
  greeted = true;
  play("ready");
}

export function listenForFeedback() {
  const activate = (event:Event) => {
    if (greeted || !event.isTrusted || !audible()) return;
    if (event.target instanceof Element && event.target.closest("input,textarea,[role=switch],[data-silent]")) return;
    greeted = true;
    play("ready");
  };
  const visibility = () => { if (document.hidden) release(); };
  const storage = (event:StorageEvent) => {
    if (!showcase && (event.key === key || event.key === null)) {
      const enabled = saved();
      useSounds.setState({enabled});
      if (!enabled) release();
    }
  };
  // Subscribe before the sheet closes. Toast removal and React rerenders
  // cannot retrigger a cue. Rejected ledger mutations never enqueue a toast.
  const unUI = useUI.subscribe((ui, prev)=>{
    if (ui.locked || ui.onboarding) { if(audio) release(); return; }
    if (!useSounds.getState().enabled || ui.toasts===prev.toasts) return;
    const toast=ui.toasts[ui.toasts.length-1];
    if (!toast || prev.toasts.some(t=>t.id===toast.id)) return;
    const cue=confirmationCue(ui.sheets[ui.sheets.length-1]?.type,toast);
    if (cue) play(cue);
  });
  const unData = useData.subscribe(state=>{if (audio && state.settings.hideAmounts) release();});
  document.addEventListener("click",activate,true);
  document.addEventListener("visibilitychange",visibility);
  window.addEventListener("pagehide",release);
  window.addEventListener("storage",storage);
  return ()=>{
    unUI(); unData(); release();
    document.removeEventListener("click",activate,true);
    document.removeEventListener("visibilitychange",visibility);
    window.removeEventListener("pagehide",release);
    window.removeEventListener("storage",storage);
  };
}
