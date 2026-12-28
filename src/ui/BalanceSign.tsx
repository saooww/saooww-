import { tr } from "../i18n/i18n";

/** The decimal keypad on a phone does not always have a minus key. */
export function BalanceSign({value,label,onChange}:{value:string; label:string; onChange:(s:string)=>void}) {
  const clean = value.trim();
  const negative = /^[-−]/.test(clean);
  return (
    <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-headline text-ink-2 active:bg-surface-press"
      aria-label={tr("Изменить знак: {0}",label)} aria-pressed={negative}
      onMouseDown={e=>e.preventDefault()}
      onClick={e=>{
        onChange(negative ? clean.slice(1) : "-" + clean.replace(/^\+/,""));
        e.currentTarget.parentElement?.querySelector("input")?.focus();
      }}>
      ±
    </button>
  );
}
