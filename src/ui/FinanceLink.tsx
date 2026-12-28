import { tr } from "../i18n/i18n";
import { nav } from "../store/ui";
import payday from "../assets/atlas36/payday.webp";
import allocation from "../assets/atlas36/allocation.webp";
import receipt from "../assets/atlas36/receipt.webp";
import weekly from "../assets/atlas36/weekly.webp";
import { ChevronRight } from "./glyphs";
import "./financeLink.css";

function destinations() {
  return {
    payday: [payday, tr("До зарплаты"), tr("Лимит на день и перенос выплаты")],
    allocation: [allocation, tr("Распределить доход"), tr("Платежи, цели и резерв")],
    weekly: [weekly, tr("Обзор недели"), tr("Что изменилось в расходах")],
    receipt: [receipt, tr("Сканировать чек"), tr("Фото или текст чека")]
  };
}

type Destination = keyof ReturnType<typeof destinations>;

export function FinanceLink({ to, onClick, tile }: { to: Destination; onClick: () => void; tile?: boolean }) {
  const [image, title, caption] = destinations()[to];
  return <button type="button" className={tile ? "finance-link finance-tile" : "finance-link"}
    aria-label={title} onClick={onClick}>
    <img alt="" src={image} loading="lazy" decoding="async" />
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
