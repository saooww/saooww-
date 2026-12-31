import { useState } from "react";
import { cn } from "../../lib/cn";
import { haptic } from "../../lib/haptics";
import { amountToInput, CURRENCIES, parseBalance } from "../../lib/money";
import { defaultCardArt, type CardLook, materialFor, walletKindInfo, WALLET_KINDS } from "../../store/catalog";
import { useBalances } from "../../store/hooks";
import { useData } from "../../store/store";
import type { ID, WalletKind } from "../../store/types";
import { nav } from "../../store/ui";
import { iconByName } from "../../ui/icons";
import { Facet, type FacetName } from "../../ui/Facet";
import { FormRow, Group, Toggle, inputCls } from "../../ui/primitives";
import { Sheet, SheetAction, useSheet } from "../../ui/Sheet";
import { BalanceSign } from "../../ui/BalanceSign";
import { WalletCard } from "../../ui/WalletCard";
import { EditFace } from "../../ui/cardFace";
import { tr } from "../../i18n/i18n";

const kindMarks: Record<WalletKind, FacetName> = {card:"card",cash:"money",savings:"goal",bank:"home",investment:"analytics",other:"wallet"};

/** Create or edit a wallet. Editing never rewrites history: a changed balance becomes a correction entry. */
export function WalletSheet({ editId }: { editId?: ID }) {
  const { close } = useSheet();
  const existing = useData((s) => (editId ? s.wallets.find((w) => w.id === editId) : undefined));
  const base = useData((s) => s.settings.baseCurrency);
  const count = useData((s) => s.wallets.length);
  const balances = useBalances();
  const [name, setName] = useState(existing?.name ?? "");
  const [kind, setKind] = useState<WalletKind>(existing?.kind ?? "card");
  const [currency, setCurrency] = useState(existing?.currency ?? base);
  const hidden = useData(s=>s.settings.hideAmounts);
  const [look,setLook] = useState<CardLook>(()=>existing
    ? { style:existing.style, customColor:existing.customColor, pattern:existing.pattern, design:existing.design }
    : { style:"obsidian",design:{art:defaultCardArt(count)} });
  const [ident, setIdent] = useState(existing?.ident ?? "");
  const current = existing ? balances[existing.id] ?? 0 : 0;
  const [balance, setBalance] = useState(() => (current < 0 ? "-" : "") + amountToInput(current));
  const [include, setInclude] = useState(existing?.includeInTotal ?? true);
  const hasTx = useData((s) => !!editId && s.transactions.some((t) => t.walletId === editId || t.toWalletId === editId));

  const parsed = parseBalance(balance);
  const amount = parsed ?? current;
  const invalidBalance = parsed === null || !Number.isSafeInteger(amount - current) || (!!current && !balance.trim());
  const preview = materialFor(look);
  const valid = name.trim().length > 0 && !invalidBalance;

  const save = () => {
    if (!valid) return;
    const st = useData.getState();
    const patch = { name: name.trim(), kind, ...look, ident: ident.trim() || undefined, includeInTotal: include };
    if (existing) {
      st.updateWallet(existing.id, { ...patch, currency: hasTx ? existing.currency : currency });
      if (amount !== (balances[existing.id] ?? 0)) st.setWalletBalance(existing.id, amount);
      nav.toast(tr("Кошелёк сохранён"));
    } else {
      st.addWallet({ ...patch, currency, balance: amount });
      nav.toast(tr("Кошелёк создан"), { tone: "positive" });
    }
    haptic("success");
    close();
  };

  return (
    <Sheet
      tall
      title={existing ? tr("Кошелёк") : tr("Новый кошелёк")}
      left={<SheetAction onClick={close}>{tr("Отмена")}</SheetAction>}
      right={<SheetAction strong disabled={!valid} onClick={save}>{tr("Готово")}</SheetAction>}
    >
      <div className="flex flex-col gap-5 pt-1">
        <div className="px-8">
          <WalletCard
            title={name || tr("Название")}
            subtitle={walletKindInfo(kind).label}
            icon={iconByName(walletKindInfo(kind).icon)}
            ident={ident || undefined}
            amount={amount}
            currency={currency}
            material={preview} hidden={hidden}
            badge={currency !== base ? currency : undefined}
          />
        </div>

        <div className="-my-1 flex justify-center">
          <EditFace onEdit={()=>nav.sheet("cardStudio", { draft:{...look,name,kind,ident,amount,currency}, onApply:setLook })}/>
        </div>

        <Group>
          <FormRow label={tr("Название")}>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Например, Карта")} maxLength={32} className={cn(inputCls, "text-right")} />
          </FormRow>
          <FormRow label={existing ? tr("Текущий баланс") : tr("Начальный баланс")}>
            <div className="flex min-w-0 items-center">
              <BalanceSign value={balance} onChange={setBalance} label={existing ? tr("Текущий баланс") : tr("Начальный баланс")} />
              <input aria-label={existing ? tr("Текущий баланс") : tr("Начальный баланс")} aria-invalid={invalidBalance} inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="0" className={cn(inputCls, "text-right tnum")} />
            </div>
          </FormRow>
          {invalidBalance && <p role="alert" className="px-4 pb-2 text-footnote text-negative">{tr("Проверьте баланс. Пример: −1 500,50")}</p>}
          <FormRow label={tr("Последние цифры")}>
            <input inputMode="numeric" value={ident} onChange={(e) => setIdent(e.target.value.slice(0, 6))} placeholder={tr("Необязательно")} className={cn(inputCls, "text-right tnum")} />
          </FormRow>
        </Group>

        <Group header={tr("Тип")}>
          <div className="red-type-grid">
            {WALLET_KINDS.map((k) => (
              <button
                key={k.kind}
                type="button"
                aria-pressed={kind === k.kind}
                onClick={() => setKind(k.kind)}
                className="flex flex-col items-center gap-2 text-ink"
              >
                <Facet name={kindMarks[k.kind]} size={28} tone={kind===k.kind ? "red" : "silver"}/>
                <span className="text-caption font-medium">{k.label}</span>
              </button>
            ))}
          </div>
        </Group>

        <Group footer={hasTx ? tr("Валюту нельзя изменить, пока по кошельку есть операции.") : tr("Для сумм в другой валюте задайте курс в настройках — иначе они не попадут в общий баланс.")}>
          <FormRow label={tr("Валюта")}>
            <select value={currency} disabled={hasTx} onChange={(e) => setCurrency(e.target.value)} className={cn(inputCls, "appearance-none text-right disabled:text-ink-3")} dir="rtl">
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {`\u200e${c.code} · ${c.symbol}\u200e`}
                </option>
              ))}
            </select>
          </FormRow>
          <FormRow label={tr("Учитывать в общем балансе")}>
            <Toggle checked={include} onChange={setInclude} label={tr("Учитывать в общем балансе")} />
          </FormRow>
        </Group>
        {existing && amount !== (balances[existing.id] ?? 0) && balance !== "" && (
          <p className="-mt-2 px-8 text-footnote text-ink-3">{tr("Разница будет записана как корректировка баланса — история операций не изменится.")}</p>
        )}
      </div>
    </Sheet>
  );
}
