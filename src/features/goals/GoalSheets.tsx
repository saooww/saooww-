import { useMemo, useRef, useState } from "react";
import { goalMoveIssue, goalPlan } from "../../lib/goals";
import { GoalMark } from "./GoalMark";
import { GoalCoverPicker } from "./GoalCoverPicker";
import { DateField } from "../../ui/DateField";
import { usePrivateText } from "../../ui/privateText";
import { cn } from "../../lib/cn";
import { addMonths, pluralN, todayKey } from "../../lib/dates";
import { activeWallets, goalInfo, goalSaved } from "../../lib/finance";
import { monthlyTotals } from "../../lib/analytics";
import { haptic } from "../../lib/haptics";
import { amountToInput, formatMoney, parseAmount, parseBalance } from "../../lib/money";
import { GOAL_COLORS, GOAL_ICON_CHOICES, walletKindInfo } from "../../store/catalog";
import { useBalances, useEnvelopes, useLedger } from "../../store/hooks";
import { useData } from "../../store/store";
import type { Goal, ID } from "../../store/types";
import { nav } from "../../store/ui";
import { undoable } from "../../store/undo";
import { NamedIcon } from "../../ui/icons";
import { Keypad, applyKey, type KeypadKey } from "../../ui/Keypad";
import { Money } from "../../ui/Money";
import { Button, Chip, FormRow, Group, Segmented, Toggle, inputCls } from "../../ui/primitives";
import { Sheet, SheetAction, useSheet } from "../../ui/Sheet";
import { AmountDisplay } from "../transactions/AmountDisplay";
import { tr } from "../../i18n/i18n";

const PRESETS = [
  { name: tr("Финансовая подушка"), icon: "LifeBuoy", cushion: true },
  { name: tr("Отпуск"), icon: "Plane", target: 250_000 },
  { name: tr("Автомобиль"), icon: "Car", target: 2_500_000 },
  { name: tr("Квартира"), icon: "House", target: 3_000_000 },
  { name: tr("Образование"), icon: "GraduationCap", target: 200_000 }
];

export function GoalSheet({ editId }: { editId?: ID }) {
  const { close } = useSheet();
  const existing = useData((s) => (editId ? s.goals.find((g) => g.id === editId) : undefined));
  const wallets = useData((s) => s.wallets);
  const base = useData((s) => s.settings.baseCurrency);
  const { entries } = useLedger();
  const [name, setName] = useState(existing?.name ?? "");
  const [icon, setIcon] = useState(existing?.icon ?? "Target");
  const [target, setTarget] = useState(existing ? amountToInput(existing.target).replace(",", ".") : "");
  const [hasDeadline, setHasDeadline] = useState(!!existing?.deadline || !existing);
  const [deadline, setDeadline] = useState(existing?.deadline ?? addMonths(todayKey(), 12));
  const [mode, setMode] = useState<"envelope" | "wallet">(existing?.walletId ? "wallet" : "envelope");
  const display = usePrivateText();
  const [cover, setCover] = useState<Goal["cover"]>(existing?.cover);
  const links = useData(s=>s.goals);
  const live = activeWallets(wallets).filter(w=>w.id === existing?.walletId || !links.some(g=>!g.archived && g.walletId===w.id));
  const history = useData(s=>!!editId && s.transactions.some(tx=>tx.goalId===editId));
  const balances = useBalances();
  const env = useEnvelopes();
  const today = todayKey();
  const submitting = useRef(false);
  const [walletId, setWalletId] = useState<ID | undefined>(existing?.walletId ?? live.find((w) => w.kind === "savings")?.id ?? live[0]?.id);
  const [primary, setPrimary] = useState(existing?.primary ?? false);
  const [color, setColor] = useState(existing?.color ?? GOAL_COLORS[0]);
  const allProjects = useData((s) => s.projects);
  const projects = useMemo(() => allProjects.filter((p) => !p.archived), [allProjects]);
  // the goal's task list: an existing one, none, or a new one named after the goal
  const [projectId, setProjectId] = useState<ID | "new" | undefined>(existing ? existing.projectId : undefined);

  const hidden = useData((s) => s.settings.hideAmounts);
  const avgExpense = useMemo(() => {
    const m = monthlyTotals(entries, todayKey(), 4).slice(0, 3).filter((x) => x.expense > 0);
    return m.length ? m.reduce((s, x) => s + x.expense, 0) / m.length : 0;
  }, [entries]);

  const amount = parseBalance(target) ?? 0;
  const validDate = !hasDeadline || (deadline.length === 10 && (deadline >= today || deadline === existing?.deadline));
  const valid = validDate && name.trim().length > 0 && amount > 0 && (mode === "envelope" || !!walletId && (history || live.some(w=>w.id===walletId)));
  const currency = mode === "wallet" ? wallets.find((w) => w.id === walletId)?.currency ?? base : existing?.currency ?? base;

  const progress = mode === "wallet" && walletId ? balances[walletId] ?? 0 : existing ? env[existing.id] ?? 0 : 0;
  const plan = goalPlan(amount - Math.max(0, progress), today, hasDeadline ? deadline : undefined);
  const save = () => {
    if (!valid || submitting.current) return;
    submitting.current = true;
    const st = useData.getState();
    const fields = {
      name: name.trim(),
      icon,
      cover,
      target: amount,
      currency,
      deadline: hasDeadline ? deadline : undefined,
      walletId: mode === "wallet" ? walletId : undefined,
      color,
      projectId: projectId === "new" ? undefined : projectId
    };
    if (projectId === "new") fields.projectId = st.addProject({ name: name.trim(), icon, color });
    if (existing) {
      st.updateGoal(existing.id, fields);
      if (!!existing.primary !== primary) st.setPrimaryGoal(existing.id);
    } else {
      st.addGoal({ ...fields, primary });
    }
    haptic("success");
    nav.toast(existing ? tr("Цель сохранена") : tr("Цель создана"), { tone: "positive" });
    close();
  };

  return (
    <Sheet tall title={existing ? tr("Цель") : tr("Новая цель")} left={<SheetAction onClick={close}>{tr("Отмена")}</SheetAction>} right={<SheetAction strong disabled={!valid} onClick={save}>{tr("Готово")}</SheetAction>}>
      <div className="goal-editor flex flex-col gap-5 pt-1">
        {!existing && (
          <div className="scroll-x flex gap-2 px-4">
            {PRESETS.map((p) => (
              <Chip
                key={p.name}
                selected={name === p.name}
                onClick={() => {
                  setName(p.name);
                  setIcon(p.icon);
                  if (!hidden && p.cushion && currency === base && avgExpense > 0) setTarget(String(Math.ceil((avgExpense * 6) / 100 / 10_000) * 10_000));
                  else setTarget(p.target && currency === "RUB" ? String(p.target) : "");
                }}
              >
                <span className="goal-preset"><GoalMark name={p.icon} size={20}/>{p.name}</span>
              </Chip>
            ))}
          </div>
        )}

        <Group>
          <FormRow label={tr("Название")}>
            <input aria-label={tr("Название")} value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("На что копим")} maxLength={40} className={cn(inputCls, "text-right")} />
          </FormRow>
          <FormRow label={tr("Сумма цели") + " · " + currency}>
            <input aria-label={tr("Сумма цели")} inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} aria-invalid={!!target && amount<=0} placeholder="0" className={cn(inputCls, "text-right tnum")} />
          </FormRow>
        </Group>
        {!!target && amount<=0 && <p role="alert" className="-mt-3 px-6 text-footnote text-warning">{tr("Введите сумму больше нуля")}</p>}
        {!hidden && currency === base && name === tr("Финансовая подушка") && avgExpense > 0 && (
          <p className="-mt-3 px-8 text-footnote text-ink-3">{tr("Рекомендация: 6 месяцев ваших обычных расходов ≈")}{" "}{formatMoney(Math.round(avgExpense * 6), { currency: base })}.</p>
        )}

        <Group>
          <FormRow label={tr("Срок")}>
            <Toggle checked={hasDeadline} onChange={setHasDeadline} label={tr("Есть срок")} />
          </FormRow>
          {hasDeadline && <>
            <FormRow label={tr("Дата")}>
              <DateField label={tr("Дата")} value={deadline} min={today} onChange={setDeadline} />
            </FormRow>
            <div className="scroll-x flex gap-2 px-4 py-3">
              {[3,6,12,24].map(n=><Chip key={n} selected={deadline===addMonths(today,n)} onClick={()=>setDeadline(addMonths(today,n))}>
                {pluralN(n,["месяц","месяца","месяцев"])}
              </Chip>)}
            </div>
            {deadline < today && <p className="px-4 py-3 text-footnote text-warning">{tr("Срок прошёл")}</p>}
            {!hidden && plan.monthly && <div className="flex flex-wrap justify-between gap-1 px-4 py-3 text-footnote" aria-live="polite">
              <span>{tr("{0} в неделю",formatMoney(plan.weekly!,{currency}))}</span>
              <strong>{tr("{0} в месяц",formatMoney(plan.monthly,{currency}))}</strong>
            </div>}
          </>}
        </Group>
        <Group header={tr("Оформление")}>
          <GoalCoverPicker goal={{name,icon,color,cover}} onSelect={setCover}/>
          <div className="goal-colors grid grid-cols-4 justify-items-center gap-3 px-4 py-4" role="radiogroup" aria-label={tr("Цвет цели")}>
            {GOAL_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={c}
                onClick={() => {
                  haptic();
                  setColor(c);
                }}
                className="h-8 w-8 rounded-full transition-[outline-color] duration-200"
                style={{ background: c, outline: `2px solid ${color === c ? "var(--ink)" : "transparent"}`, outlineOffset: 3 }}
              />
            ))}
          </div>
        </Group>

        <Group header={tr("Дела к цели")} footer={tr("Список дел появится на карточке цели: билеты, отели, маршрут — всё, что нужно сделать, рядом с деньгами.")}>
          <div className="scroll-x flex gap-2 px-4 py-3">
            <Chip selected={!projectId} onClick={() => setProjectId(undefined)}>{tr("Без списка")}</Chip>
            <Chip selected={projectId === "new"} onClick={() => setProjectId("new")}>{tr("+ Новый список")}</Chip>
            {projects.map((p) => (
              <Chip key={p.id} selected={projectId === p.id} onClick={() => setProjectId(p.id)}>
                {display(p.name)}
              </Chip>
            ))}
          </div>
        </Group>

        <Group header={tr("Значок")}>
          <div className="goal-marks grid gap-2 p-3">
            {GOAL_ICON_CHOICES.map((ic) => (
              <button key={ic} type="button" aria-label={ic} aria-pressed={icon === ic} onClick={() => setIcon(ic)} className={cn("grid aspect-square place-items-center rounded-full", icon === ic ? "bg-ink text-ink-inverse" : "active:bg-surface-3")}>
                <GoalMark name={ic} active={icon===ic} size={26} />
              </button>
            ))}
          </div>
        </Group>

        <Group header={tr("Где хранятся деньги")} footer={history ? tr("Способ хранения зафиксирован, чтобы сохранить историю операций.") : mode === "wallet" ? tr("Прогресс будет равен балансу выбранного кошелька — удобно для накопительного счёта.") : tr("У цели будет свой баланс: вы переносите в неё деньги из любого кошелька.")}>
          {history ? <div className="p-4 text-callout">{existing?.walletId ? display(wallets.find(w=>w.id===existing.walletId)?.name ?? tr("Кошелёк")) : tr("Свой баланс")}</div> : <>
          <div className="p-3">
            <Segmented value={mode} onChange={setMode} options={[{ value: "envelope", label: tr("Свой баланс") }, { value: "wallet", label: tr("Кошелёк") }]} />
          </div>
          {mode === "wallet" && (!live.length ? <p className="p-4 text-footnote text-warning">{tr("Нет свободного счёта")}</p> : (
            <FormRow label={tr("Кошелёк")}>
              <select value={walletId} onChange={(e) => setWalletId(e.target.value)} className={cn(inputCls, "appearance-none text-right")} dir="rtl">
                {live.map((w) => (
                  <option key={w.id} value={w.id}>
                    {display(w.name)}
                  </option>
                ))}
              </select>
            </FormRow>
          ))}</>}
        </Group>

        <Group>
          <FormRow label={tr("На главном экране")}>
            <Toggle checked={primary} onChange={setPrimary} label={tr("Показывать на главном экране")} />
          </FormRow>
        </Group>
      </div>
    </Sheet>
  );
}

/** Move money into a goal or take it back. */
export function GoalMoneySheet({ goalId, direction: d0, amount: preset, walletId: source }: { goalId: ID; walletId?: ID; direction: "deposit" | "withdraw"; /** Suggested amount, e.g. from «Спросить Ardessa» */ amount?: number }) {
  const { close } = useSheet();
  const goal = useData((s) => s.goals.find((g) => g.id === goalId));
  const wallets = useData((s) => s.wallets);
  const defaultWalletId = useData((s) => s.settings.defaultWalletId);
  const balances = useBalances();
  const env = useEnvelopes();
  const [direction, setDirection] = useState(d0);
  const hidden = useData(s => s.settings.hideAmounts);
  const display = usePrivateText();
  const busy = useRef(false);
  const [buf, setBuf] = useState(!hidden && preset ? amountToInput(preset) : "");
  const live = activeWallets(wallets).filter((w) => w.id !== goal?.walletId && (!goal || w.currency === goal.currency));
  const [walletId, setWalletId] = useState<ID | undefined>(live.find(w=>w.id===source)?.id ?? live.find(w=>w.id===defaultWalletId && (balances[w.id] ?? 0)>0)?.id ?? live.find(w=>(balances[w.id] ?? 0)>0)?.id ?? live[0]?.id);
  if (!goal) return null;
  const saved = goalSaved(goal, env, balances);
  const amount = parseAmount(buf);
  const issue = goalMoveIssue(goal,wallets,balances,saved,walletId,direction,amount);
  const message = issue === "funds" ? tr("Недостаточно денег на счёте") : issue === "goal" ? tr("Больше, чем накоплено") :
    issue === "wallet" ? tr("Нужен доступный счёт в валюте цели") : issue && amount ? tr("Проверьте сумму") : null;
  const delta = direction === "deposit" ? amount : -amount;
  const inGoal = goal.walletId ? balances[goal.walletId] ?? 0 : env[goal.id] ?? 0;
  const preview = Math.max(0, inGoal + delta);

  const info = goalInfo(goal, saved, todayKey());
  const {weekly,monthly} = goalPlan(info.remaining,todayKey(),goal.deadline);
  const fmt = (v: number) => formatMoney(v, { currency: goal.currency });
  const quick: Array<{ label: string; amount: number }> =
    direction === "deposit"
      ? [
          ...(weekly && weekly !== monthly ? [{ label: tr("В неделю · {0}",fmt(weekly)),amount:weekly }] : []),
          ...(info.monthly ? [{ label: tr("В месяц · {0}", fmt(info.monthly)), amount: info.monthly }] : []),
          ...(info.remaining > 0 && info.remaining !== info.monthly ? [{ label: tr("Остаток · {0}", fmt(info.remaining)), amount: info.remaining }] : []),
          ...[100_000, 500_000, 1_000_000].map((v) => ({ label: fmt(v), amount: v }))
        ]
      : saved > 0
        ? [{ label: tr("Всё · {0}", fmt(saved)), amount: saved }, ...(saved >= 200_000 ? [{ label: tr("Половину · {0}", fmt(Math.round(saved / 2))), amount: Math.round(saved / 2) }] : [])]
        : [];

  const save = () => {
    if (busy.current || !walletId || issue) {
      haptic("warning");
      return;
    }
    busy.current = true;
    undoable(direction === "deposit" ? tr("Цель пополнена") : tr("Деньги возвращены в кошелёк"), () => useData.getState().moveGoalMoney(goal.id, walletId, amount, direction));
    haptic("success");
    close();
  };

  return (
    <Sheet title={display(goal.name)} left={<SheetAction onClick={close}>{tr("Отмена")}</SheetAction>}>
      <div className="goal-pay flex flex-col gap-4">
        <div className="px-4">
          <Segmented value={direction} onChange={value=>{if(value!==direction)setBuf("");setDirection(value);}} options={[{ value: "deposit", label: tr("Пополнить") }, { value: "withdraw", label: tr("Снять") }]} />
        </div>
        <div className="flex flex-col items-center gap-1 py-2">
          <AmountDisplay buffer={buf} currency={goal.currency} />
          <div className={cn("text-footnote", message ? "text-negative" : "text-ink-3")}>
            {message ? message : <>{tr("В цели")}{" "}<Money value={saved} currency={goal.currency} /></>}
          </div>
        </div>
        {/* ready-made amounts: the monthly instalment, what's left, round sums */}
        <div className="scroll-x flex gap-2 px-4">
          {(hidden ? [] : quick).map((q) => (
            <Chip key={q.label} selected={amount === q.amount} onClick={() => setBuf(amountToInput(q.amount).replace(/\s/g, ""))}>
              {q.label}
            </Chip>
          ))}
        </div>
        {live.length === 0 ? (
          <div className="px-6 text-center text-callout text-ink-2">{tr("Нужен ещё один кошелёк в")}{" "}{goal.currency}{tr(", чтобы переводить деньги в цель.")}</div>
        ) : (
          <div>
            <div className="section-label px-5 pb-2">{direction === "deposit" ? tr("С кошелька") : tr("В кошелёк")}</div>
            <div className="scroll-x flex gap-2 px-4">
            {live.map((w) => (
              <Chip key={w.id} selected={walletId === w.id} onClick={() => setWalletId(w.id)}>
                <NamedIcon name={walletKindInfo(w.kind).icon} size={14} className="mr-1 inline" />
                {display(w.name)} {!hidden && <Money value={balances[w.id] ?? 0} currency={w.currency} className="ml-1 text-caption"/>}
              </Chip>
            ))}
            </div>
          </div>
        )}
        {walletId && amount > 0 && !issue && !hidden && (
          <div className="nf-goal-preview" aria-live="polite">
            <div>{tr("Будет в цели")} <Money value={preview} currency={goal.currency} className="font-semibold" /></div>
            <div>{tr("До цели останется")} <Money value={Math.max(0, goal.target - preview)} currency={goal.currency} /></div>
            <div>{tr("На счёте после операции")} <Money value={(balances[walletId] ?? 0) - delta} currency={goal.currency} /></div>
          </div>
        )}
        <Keypad compact onKey={(k: KeypadKey) => setBuf((b) => applyKey(b, k))} />
        <div className="px-4 pb-2">
          <Button block disabled={!!issue} onClick={save}>
            {direction === "deposit" ? tr("Пополнить цель") : tr("Вернуть в кошелёк")}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
