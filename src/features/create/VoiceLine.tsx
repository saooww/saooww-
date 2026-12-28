import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { tr } from "../../i18n/i18n";
import { useData } from "../../store/store";
import { nav, useUI } from "../../store/ui";
import { ArrowRight, Pencil, ShieldCheck, X } from "../../ui/glyphs";
import { Button } from "../../ui/primitives";
import { Money } from "../../ui/Money";
import { useSheet } from "../../ui/Sheet";
import { useToday } from "../../store/hooks";
import { localVoice, type Listen } from "./localVoice";
import { voiceDraft } from "./voiceDraft";

function Wave() {
  return <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
    <path d="M3 11v4m5-9v14m5-18v22m5-16v10m5-8v6" stroke="currentColor" fill="none" strokeLinecap="round" strokeWidth="2.7"/>
  </svg>;
}

export function VoiceLine({walletId}:{walletId?:string}) {
  const hidden=useData(s=>s.settings.hideAmounts);
  const locked=useUI(s=>s.locked);
  return hidden || locked
    ? <p className="px-5 py-5 text-subhead text-ink-2">{tr("Покажите суммы, чтобы открыть голосовой ввод.")}</p>
    : <VoiceEditor walletId={walletId}/>;
}

function VoiceEditor({walletId}:{walletId?:string}) {
  const {id,close}=useSheet();
  const top=useUI(s=>s.sheets[s.sheets.length-1]?.id===id);
  const [text,setText]=useState("");
  const [failure,setFailure]=useState(false);
  const [listen,setListen]=useState<Listen|null>();
  const [active,setActive]=useState(false);
  const capture=useRef<ReturnType<Listen>>();
  const input=useRef<HTMLTextAreaElement>(null);
  const opening=useRef(false);
  const today=useToday();
  const wallets=useData(s=>s.wallets);
  const categories=useData(s=>s.categories);
  const transactions=useData(s=>s.transactions);
  const goals=useData(s=>s.goals);
  const projects=useData(s=>s.projects);
  const draft=useMemo(()=>text.trim()?voiceDraft(text,{walletId,today,wallets,categories,goals,projects,
    history:transactions.slice(0,400).reverse()}):null,[text,walletId,today,wallets,categories,goals,projects,transactions]);
  const stop=useCallback(()=>{
    const mic=capture.current;
    capture.current=undefined;
    setActive(false);
    mic?.cancel();
  },[]);
  useEffect(()=>{
    let live=true;
    void localVoice(window,"ru-RU").then(v=>{if(live)setListen(()=>v);},()=>{if(live)setListen(null);});
    const hide=()=>{stop();setText("");setFailure(false);};
    const visibility=()=>{if(document.hidden)hide();};
    document.addEventListener("visibilitychange",visibility);
    window.addEventListener("pagehide",hide);
    return ()=>{
      live=false;
      stop();
      document.removeEventListener("visibilitychange",visibility);
      window.removeEventListener("pagehide",hide);
    };
  },[stop]);
  useEffect(()=>{if(!top)stop();},[top,stop]);

  const speak=async()=>{
    if(capture.current) {stop();return;}
    if(!listen || failure) {input.current?.focus();return;}
    if(!top || document.hidden)return;
    let mic: ReturnType<Listen>;
    try {mic=listen();} catch {setFailure(true);return;}
    capture.current=mic;
    setActive(true);
    const timeout=window.setTimeout(()=>{if(capture.current===mic){stop();setFailure(true);}},26000);
    try {
      const phrase=(await mic.result).replace(/\s+/g," ").trim();
      if(capture.current!==mic || document.hidden)return;
      if(!phrase || phrase.length>240) setFailure(true);
      else setText(phrase);
    } catch { if(capture.current===mic)setFailure(true); }
    finally {
      clearTimeout(timeout);
      if(capture.current===mic){capture.current=undefined;setActive(false);}
    }
  };
  const submit=()=>{
    if(!draft || "error" in draft || !top || opening.current || capture.current || useUI.getState().locked || useData.getState().settings.hideAmounts)return;
    opening.current=true;
    close();
    nav.sheet(draft.sheet,draft.props);
  };
  const fallback=listen===null || failure;
  return <div className="voice-editor">
    <button className="voice-banner" type="button" onClick={()=>void speak()} aria-pressed={active} disabled={listen===undefined}>
      <span className="voice-mark">{active?<X size={21}/>:fallback?<Pencil size={21}/>:<Wave/>}</span>
      <span>
        <span className="block text-caption text-white/80">{active?tr("Слушаю…"):fallback?tr("Диктовка с клавиатуры"):tr("Распознавание на устройстве")}</span>
        <strong className="block text-headline">{active?tr("Отменить запись"):fallback?tr("Ввести фразу"):listen?tr("Сказать по-русски"):tr("Проверяю доступность…")}</strong>
      </span>
    </button>
    <p role="status" className="flex items-start gap-2 text-footnote text-ink-2 leading-snug">
      <ShieldCheck className="shrink-0" size={16}/>
      {active?tr("Одна фраза. После паузы появится черновик."):
       failure?tr("Не удалось распознать речь. Введите текст или проверьте доступ к микрофону."):
       fallback?tr("Локальная запись недоступна. Введите текст или используйте микрофон клавиатуры с её настройками приватности."):
       tr("Аудио не сохраняется. Перед добавлением вы проверите запись.")}
    </p>
    {failure && <button className="self-start min-h-11 text-subhead text-accent-ink" type="button" onClick={()=>setFailure(false)}>{tr("Вернуться к записи")}</button>}
    <div className="voice-field tile">
      <textarea className="w-full bg-transparent resize-none" ref={input} rows={2} maxLength={240} value={text} readOnly={active}
        autoComplete="off" autoCorrect="off" spellCheck={false} aria-label={tr("Фраза для проверки")}
        placeholder={tr("Например, такси 850 вчера")} onChange={e=>setText(e.target.value.replace(/[\r\n]/g," "))}/>
      {text && !active && <button className="grid shrink-0 place-items-center w-11 h-11 text-ink-2" type="button" aria-label={tr("Очистить фразу")} onClick={()=>{setText("");input.current?.focus();}}><X size={18}/></button>}
    </div>
    {!draft && !active && <div>
      <h3 className="mb-1 text-subhead font-semibold">{tr("Попробуйте пример")}</h3>
      {[tr("Потратил 850 на такси"),tr("Мне Андрей должен 15 тысяч до пятницы"),tr("Ожидаемая зарплата 120 тысяч на 25 число"),tr("Завтра напомни оплатить интернет")].map(s=>
        <button type="button" key={s} onClick={()=>setText(s)} className="voice-example text-subhead">{s}<ArrowRight size={16} className="shrink-0 text-ink-2"/></button>)}
    </div>}
    {draft && !active && ("error" in draft ?
      <p className="text-warning text-footnote" role="status">{draft.error}</p> :
      <>
        <div className="voice-preview tile" aria-live="polite">
          <div className="flex flex-wrap justify-between items-center gap-1">
            <span className="text-footnote text-ink-2">{draft.label}</span>
            {draft.amount && <strong className="text-headline"><Money value={draft.amount} currency={draft.wallet?.currency}/></strong>}
          </div>
          <strong className="text-body">{draft.title}</strong>
          <p className="text-footnote text-ink-2">{[draft.date,draft.sheet==="debt"?tr("Без изменения баланса"):draft.wallet?.name].filter(Boolean).join(" · ")}</p>
        </div>
        <Button block icon={ArrowRight} onClick={submit}>{tr("Проверить запись")}</Button>
      </>
    )}
  </div>;
}
