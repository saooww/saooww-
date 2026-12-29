import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import art from "../../assets/atlas36/receipt.webp";
import { tr } from "../../i18n/i18n";
import { activeWallets } from "../../lib/finance";
import { amountToInput, parseBalance } from "../../lib/money";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav, useUI } from "../../store/ui";
import { DateField } from "../../ui/DateField";
import { ArrowRight, Camera, ChevronDown, ClipboardPaste, ShieldCheck, Upload } from "../../ui/glyphs";
import { Button } from "../../ui/primitives";
import { Sheet, SheetAction, useSheet } from "../../ui/Sheet";
import { duplicateReceipt, parseReceipt, suggestReceiptCategory, TEXT_LIMIT, validReceiptDay } from "./receipt";
import { browserOCR, scanReceipt, scanSupported } from "./scan";
import "./receipt.css";

interface Props { walletId?: string }

export function ReceiptSheet(props: Props) {
  const hidden = useData(s => s.settings.hideAmounts);
  const locked = useUI(s => s.locked);
  const { close } = useSheet();
  if (hidden || locked) return (
    <Sheet title={tr("Чек")} left={<SheetAction onClick={close}>{tr("Закрыть")}</SheetAction>}>
      <p className="p-5 text-ink-2">{tr("Чтобы разобрать чек, включите показ сумм.")}</p>
    </Sheet>
  );
  return <ReceiptEditor {...props} />;
}

function ReceiptEditor({ walletId }: Props) {
  const { close, id } = useSheet();
  const today = useToday();
  const wallets = activeWallets(useData(s => s.wallets));
  const preferred = useData(s => s.settings.defaultWalletId);
  const categories = useData(s => s.categories).filter(c => !c.archived && c.kind === "expense");
  const transactions = useData(s => s.transactions);
  const [account, setAccount] = useState(wallets.find(w => w.id === walletId)?.id ||
    wallets.find(w => w.id === preferred)?.id || wallets[0]?.id || "");
  const wallet = wallets.find(w => w.id === account);
  const [merchant, setMerchant] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [category, setCategory] = useState("");
  const [currency, setCurrency] = useState("");
  const [message, setMessage] = useState("");
  const [source, setSource] = useState("");
  const [textOpen, setTextOpen] = useState(false);
  const [photo, setPhoto] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [acknowledged, setAcknowledged] = useState("");
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; }, []);

  const available = scanSupported();
  const minor = parseBalance(amount);
  const duplicate = useMemo(() => duplicateReceipt(transactions, account, date, minor), [transactions, account, date, minor]);
  const mismatch = !!currency && !!wallet && currency !== wallet.currency;
  const valid = wallet && minor && minor > 0 && validReceiptDay(date) && date <= today
    && categories.some(c => c.id === category) && (!duplicate || acknowledged === duplicate.id) && !mismatch && !busy;
  function active() {
    const ui = useUI.getState();
    return ui.sheets[ui.sheets.length - 1]?.id === id && !ui.locked && !useData.getState().settings.hideAmounts;
  }

  function applyText(text: string) {
    const parsed = parseReceipt(text);
    setMerchant(parsed.merchant);
    setCategory(suggestReceiptCategory(parsed.merchant, categories, transactions));
    setAmount(amountToInput(parsed.amount || 0));
    setCurrency(parsed.amount ? parsed.currency : "");
    setDate(parsed.day && parsed.day <= today ? parsed.day : "");
    setAcknowledged("");
    setSource(text);
    setTextOpen(false);
    setMessage(parsed.isReturn ? tr("Похоже на возврат. Для него создайте доход.")
      : !parsed.amount ? tr("Не удалось определить итог. Введите сумму вручную.")
      : !parsed.day || parsed.day > today ? tr("Уточните дату покупки.")
      : tr("Сверьте сумму, дату и категорию с чеком."));
  }

  async function choosePhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file || !active()) return;
    const token = ++generation.current;
    const current = () => token === generation.current && active();
    setBusy(true);
    setPhoto("");
    setExpanded(false);
    setMessage("");
    setTextOpen(false);
    setSource("");
    setAcknowledged("");
    setAmount("");
    setCurrency("");
    setMerchant("");
    setCategory("");
    setDate("");
    let decoded = false;
    try {
      const text = await scanReceipt(file, current, jpeg => { decoded = true; setPhoto(jpeg); });
      if (!current()) return;
      if (text) applyText(text);
      else setMessage(available ? tr("Текст не найден. Попробуйте снять чек ближе или заполните поля.")
        : tr("В этом браузере сверяйте поля по фото или вставьте текст чека."));
    } catch {
      if (current()) setMessage(decoded ? tr("Не удалось прочитать чек. Заполните поля по фото.")
        : tr("Не удалось открыть фото. Выберите JPEG или PNG до 24 МБ."));
    } finally {
      if (generation.current === token) setBusy(false);
    }
  }

  function review() {
    if (!valid || !active()) return;
    close();
    nav.sheet("composer", { kind: "expense", walletId: account, categoryId: category, day: date, amount: minor, note: merchant.trim() });
  }
  return (
    <Sheet title={tr("Чек")} tone="ruby" left={<SheetAction onClick={close}>{tr("Отмена")}</SheetAction>}
      contentClassName="px-4 pb-3" footer={
        <Button block disabled={!valid} onClick={review}>{tr("Проверить расход")} <ArrowRight size={18} /></Button>
      }>
      <div className="receipt36">
        {photo ? (
          <button type="button" className="receipt36-photo" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <img src={photo} alt={tr("Фото чека")} />
            <span>{expanded ? tr("Свернуть") : tr("Увеличить")}</span>
          </button>
        ) : (
          <div className="receipt36-hero" style={{ backgroundImage: "linear-gradient(90deg, #03050be0, #03050b80 44%, transparent 76%),url(" + art + ")" }}>
            <h2>{tr("Расход по чеку")}</h2>
            <p>{available ? tr("Снимите чек целиком, включая итог и дату.") : tr("Вставьте текст чека или заполните поля по фото.")}</p>
          </div>
        )}
        <input hidden ref={camera} type="file" accept="image/*" capture="environment" onChange={choosePhoto} />
        <input hidden ref={gallery} type="file" accept="image/*" onChange={choosePhoto} />
        <div className="grid grid-cols-2 gap-2">
          <Button size="md" icon={Camera} variant="tinted" onClick={() => camera.current?.click()}>{tr("Камера")}</Button>
          <Button size="md" icon={Upload} variant="secondary" onClick={() => gallery.current?.click()}>{tr("Фото")}</Button>
        </div>
        {browserOCR() && !photo && <p className="mt-2 text-center text-caption text-ink-2">
          {tr("Чек остаётся на устройстве. Для первого сканирования понадобится интернет, около 9 МБ.")}
        </p>}
        <div aria-live="polite">
          {busy ? <div className="receipt36-status">{tr("Читаем чек…")}
            <button type="button" onClick={() => { generation.current++; setBusy(false); }}>{tr("Остановить")}</button>
          </div> : message && <p className="receipt36-status">{message}</p>}
        </div>
        <fieldset disabled={busy} className="min-w-0">
          <button type="button" className="receipt36-toggle" onClick={() => setTextOpen(!textOpen)} aria-expanded={textOpen}>
            <ClipboardPaste size={18} /> {source ? tr("Текст чека") : tr("Вставить текст чека")} <ChevronDown size={16} />
          </button>
          {textOpen && <div className="receipt36-source">
            <textarea autoComplete="off" spellCheck={false} aria-label={tr("Текст чека")} rows={5} value={source}
              placeholder={tr("Магазин, дата, итоговая сумма")} maxLength={TEXT_LIMIT} onChange={e => setSource(e.target.value)} />
            <Button size="md" variant="secondary" block disabled={!source.trim()} onClick={() => applyText(source)}>{tr("Заполнить по тексту")}</Button>
          </div>}
          <div className="receipt36-form tile">
            <label className="receipt36-total"><span>{tr("Сумма")}</span>
              <span><input type="text" inputMode="decimal" autoComplete="off" placeholder="0,00" maxLength={24} value={amount}
                onChange={e => { setAmount(e.target.value); setCurrency(""); setAcknowledged(""); }} />
                {wallet?.currency}</span>
            </label>
            <label><span>{tr("Магазин")}</span>
              <input autoComplete="off" value={merchant} maxLength={90} placeholder={tr("Название")} onChange={e => setMerchant(e.target.value)} />
            </label>
            <div className="receipt36-row"><span>{tr("Дата")}</span>
              <DateField label={tr("Дата покупки")} max={today} value={date} onChange={day => { setDate(day); setAcknowledged(""); }} />
            </div>
            <label><span>{tr("Счёт")}</span>
              <select value={account} onChange={e => { setAccount(e.target.value); setAcknowledged(""); }}>
                {wallets.map(w => <option key={w.id} value={w.id}>{w.name} · {w.currency}</option>)}
              </select>
            </label>
            <label><span>{tr("Категория")}</span>
              <select value={category} onChange={e => setCategory(e.target.value)}>
                <option value="">{tr("Выберите")}</option>
                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          </div>
        </fieldset>
        {!wallet ? <p className="receipt36-alert">{tr("Сначала добавьте кошелёк")}</p>
          : mismatch ? <p className="receipt36-alert">{tr("Валюта чека")} · {currency}. {tr("Смените счёт или введите сумму списания в валюте счёта.")}</p>
          : amount && (!minor || minor < 0) ? <p className="receipt36-alert">{tr("Проверьте сумму")}</p>
          : duplicate && <div className="receipt36-alert">
            <p>{tr("На этом счёте уже есть расход на такую сумму в тот же день.")}</p>
            <label><input type="checkbox" checked={acknowledged === duplicate.id}
              onChange={e => setAcknowledged(e.target.checked ? duplicate.id : "")} /> {tr("Это другая покупка")}</label>
          </div>}
        <p className="receipt36-local"><ShieldCheck size={17} /> {tr("Фото остаётся на устройстве. Расход сохранится после подтверждения.")}</p>
      </div>
    </Sheet>
  );
}
