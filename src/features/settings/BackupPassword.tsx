import { useEffect, useRef, useState } from "react";
import { tr } from "../../i18n/i18n";
import { passwordLength } from "../../lib/protectedBackup";
import { Button } from "../../ui/primitives";

export function BackupPassword({creating,busy,cancel,submit}:{
  creating:boolean;
  busy:boolean;
  cancel:()=>void;
  submit:(password:string)=>void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [password,setPassword] = useState("");
  const [confirmation,setConfirmation] = useState("");
  useEffect(()=>{
    panel.current?.scrollIntoView({block:"nearest"});
    const clear = ()=>{
      if (document.visibilityState !== "visible") {
        setPassword("");
        setConfirmation("");
      }
    };
    document.addEventListener("visibilitychange",clear);
    return ()=>document.removeEventListener("visibilitychange",clear);
  },[]);
  const long = Array.from(password.trim()).length >= passwordLength;
  const matching = password === confirmation;
  const valid = creating ? long && matching : password.length > 0;
  const field = "block w-full rounded-xl border border-line bg-surface px-3 py-3 text-body text-ink";
  const send = ()=>{
    if (!valid || busy) return;
    submit(password);
    setPassword("");
    setConfirmation("");
  };
  return <div ref={panel} className="space-y-3 px-4 py-4">
    <h3 className="text-headline font-semibold">{creating ? tr("Пароль для новой копии") : tr("Открыть защищённую копию")}</h3>
    <p className="text-footnote text-ink-2">{creating
      ? tr("Не менее {0} символов. Сохраните пароль отдельно. Без него восстановить копию нельзя.",passwordLength)
      : tr("Введите пароль от файла. Перед заменой вы увидите состав копии.")}</p>
    <input className={field} type="password" aria-label={tr("Пароль от файла")} placeholder={tr("Пароль от файла")} autoComplete="off" disabled={busy}
      value={password} onChange={e=>setPassword(e.currentTarget.value)} onKeyDown={e=>{if(!creating && e.key==="Enter")send();}} />
    {creating && <input className={field} type="password" aria-label={tr("Повторите пароль")} placeholder={tr("Повторите пароль")} autoComplete="off"
      disabled={busy} value={confirmation} onChange={e=>setConfirmation(e.currentTarget.value)} onKeyDown={e=>{if(e.key==="Enter")send();}} />}
    {creating && confirmation && !matching && <p role="alert" className="text-footnote text-warning">{tr("Пароли не совпадают")}</p>}
    <Button size="md" block disabled={!valid || busy} onClick={send}>{creating ? tr("Зашифровать и сохранить") : tr("Открыть копию")}</Button>
    <Button size="md" variant="ghost" block disabled={busy} onClick={cancel}>{tr("Отмена")}</Button>
  </div>;
}
