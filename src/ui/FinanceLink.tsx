import { tr } from "../i18n/i18n";
import { nav } from "../store/ui";
import { CalendarDays, ChartColumn, ChevronRight, ReceiptText, WalletCards } from "./glyphs";
import "./financeLink.css";

function destinations() {
  return {
    payday: [CalendarDays, tr("До зарплаты"), tr("Лимит на день и перенос выплаты")],
    allocation: [WalletCards, tr("Распределить доход"), tr("Платежи, цели и резерв")],
    weekly: [ChartColumn, tr("Обзор недели"), tr("Что изменилось в расходах")],
    receipt: [ReceiptText, tr("Сканировать чек"), tr("Фото или текст чека")]
  } as const;
}

type Destination = keyof ReturnType<typeof destinations>;

export function FinanceLink({ to, onClick, tile }: { to: Destination; onClick: () => void; tile?: boolean }) {
  const [Icon, title, caption] = destinations()[to];
  return <button type="button" className={tile ? "finance-link finance-tile" : "finance-link"}
    aria-label={title} onClick={onClick}>
    <Icon size={20} aria-hidden />
    <span><strong>{title}</strong>{!tile && <small>{caption}</small>}</span>
    {!tile && <ChevronRight size={16} aria-hidden />}
  </button>;
}

export function FinanceLinks() {
  return <nav className="finance-links" aria-label={tr("Финансы")}>
    {(["payday","allocation","weekly"] as const).map(to =>
      <FinanceLink key={to} to={to} tile onClick={() => nav.push(to)} />
    )}
  </nav>;
}
