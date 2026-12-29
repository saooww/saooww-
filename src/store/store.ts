import { create } from "zustand";
import { applyAllocation, type AllocationDraft } from "../lib/allocation36";
import { showcase } from "./showcase";
import { persist } from "zustand/middleware";
import { useCallback, useContext, useRef, useSyncExternalStore } from "react";
import { hasIDB, idb, kvDel, kvGet, kvSet, persistStorage, PHOTOS } from "./storage";
import { FreezeContext } from "./freeze";
import { MONTHS_GEN, addDays, addMonths, nowISO, parseDay, startOfMonth, todayKey, type DayKey } from "../lib/dates";
import { computeBalances, crossAmount, debtInfo, goalEnvelopes, neededGoalDeposit } from "../lib/finance";
import { uid } from "../lib/id";
import { portableSettings, validateBackupData, validateV1 } from "../lib/backupArchive";
import type { Minor } from "../lib/money";
import { monthlySource, nextMonthPlan, planReceived } from "../lib/plans";
import { nextAfter } from "../lib/recurrence";
import { nextOccurrence } from "../lib/tasks";
import { CHART_COLORS } from "./catalog";
import { migrateFromV1, V1_KEY } from "./migrate";
import { clearPhotos } from "./photos";
import { createDemoData, createEmptyData, defaultSettings } from "./seed";
import {
  DATA_KEYS,
  type AppData,
  type Budget,
  type Category,
  type Debt,
  type Favorite,
  type Goal,
  type ID,
  type Note,
  type SleepEntry,
  type Plan,
  type Project,
  type Recurring,
  type Settings,
  type Task,
  type Transaction,
  type Wallet
} from "./types";
import { tr } from "../i18n/i18n";

export const STORAGE_KEY = showcase ? "ardessa-showcase" : "kapital-v2";

export type TxInput = Omit<Transaction, "id" | "createdAt" | "tags"> & { tags?: string[] };

export interface DataActions {
  // ledger
  allocateIncome(draft: AllocationDraft): boolean;
  addTransaction(input: TxInput): ID;
  updateTransaction(id: ID, patch: Partial<Transaction>): void;
  deleteTransaction(id: ID): void;
  // wallets
  addWallet(input: Omit<Wallet, "id" | "createdAt" | "openingBalance"> & { balance: Minor }): ID;
  updateWallet(id: ID, patch: Partial<Wallet>): void;
  setWalletBalance(id: ID, balance: Minor): void;
  deleteWallet(id: ID): void;
  moveWallet(id: ID, dir: -1 | 1): void;
  // categories
  addCategory(input: Omit<Category, "id" | "color"> & { color?: string }): ID;
  updateCategory(id: ID, patch: Partial<Category>): void;
  removeCategory(id: ID): "deleted" | "archived";
  // budgets
  saveBudget(input: { id?: ID; categoryId: ID | null; limit: Minor }): void;
  deleteBudget(id: ID): void;
  // goals
  addGoal(input: Omit<Goal, "id" | "createdAt">): ID;
  updateGoal(id: ID, patch: Partial<Goal>): void;
  deleteGoal(id: ID): void;
  setPrimaryGoal(id: ID): void;
  moveGoalMoney(goalId: ID, walletId: ID, amount: Minor, direction: "deposit" | "withdraw", date?: string): void;
  // debts
  addDebt(input: Omit<Debt, "id" | "createdAt">, openingWalletId?: ID): ID;
  updateDebt(id: ID, patch: Partial<Debt>): void;
  deleteDebt(id: ID): void;
  payDebt(debtId: ID, amount: Minor, walletId?: ID, date?: string, note?: string): void;
  setDebtClosed(id: ID, closed: boolean): void;
  // recurring
  addRecurring(input: Omit<Recurring, "id" | "createdAt">): ID;
  updateRecurring(id: ID, patch: Partial<Recurring>): void;
  deleteRecurring(id: ID): void;
  processRecurring(today: DayKey): ID[];
  postRecurringNow(id: ID): void;
  skipRecurring(id: ID): void;
  // plans
  addPlan(input: Omit<Plan, "id" | "createdAt" | "status">): ID;
  updatePlan(id: ID, patch: Partial<Plan>): void;
  deletePlan(id: ID): void;
  completePlan(id: ID, opts?: { walletId?: ID; amount?: Minor }): ID | undefined;
  /** Re-reads the plan from the money received against it: closed when the whole sum is in, open again otherwise */
  syncPlan(id: ID): void;
  /** Money that came in (or went out) against a plan, one part at a time: the plan closes when the whole sum is in */
  receivePlan(id: ID, amount: Minor, opts?: { walletId?: ID; date?: string; partId?: ID; additional?: Array<{ walletId: ID; amount: Minor }> }): ID | undefined;
  /** Keeps every monthly expected income one month ahead: creates the copies that are due, once */
  rollPlans(today: DayKey): ID[];
  /** Removes a plan; for a monthly one, `series: true` also stops the repeat (otherwise only this month is skipped) */
  removePlan(id: ID, series: boolean): void;
  setPlanStatus(id: ID, status: Plan["status"]): void;
  // tasks
  addTask(input: Omit<Task, "id" | "createdAt" | "done">): ID;
  updateTask(id: ID, patch: Partial<Task>): void;
  toggleTask(id: ID): void;
  deleteTask(id: ID): void;
  /** Moves tasks to a day (or takes the date away) */
  scheduleTasks(ids: ID[], due: DayKey | undefined): void;
  /** Marks a task as one of the main things of a day */
  setFocus(id: ID, day: DayKey | undefined): void;
  toggleSubtask(taskId: ID, subId: ID): void;
  // lists
  addProject(input: Omit<Project, "id" | "createdAt">): ID;
  updateProject(id: ID, patch: Partial<Project>): void;
  /** Removes the list together with its tasks */
  deleteProject(id: ID): void;
  // notes
  addNote(input?: Partial<Note>): ID;
  updateNote(id: ID, patch: Partial<Note>): void;
  deleteNote(id: ID): void;
  /** The diary entry of a day, created when missing */
  journalNote(day: DayKey): ID;
  // sleep
  saveSleep(day: DayKey, patch: Partial<Omit<SleepEntry, "id" | "day" | "updatedAt">>): void;
  deleteSleep(day: DayKey): void;
  // favorites
  addFavorite(input: Omit<Favorite, "id">): ID;
  deleteFavorite(id: ID): void;
  // settings & data
  updateSettings(patch: Partial<Settings>): void;
  replaceAll(data: AppData): void;
}

export type DataState = AppData & DataActions;

/**
 * Until saved data is read from IndexedDB (asynchronously), the store holds
 * an empty placeholder; boot.ts decides what a first launch looks like.
 */
function initialData(): AppData {
  return createEmptyData();
}

/** What the destination of a transfer is credited with when the two wallets differ in currency. */
function crossAmountOf(s: DataState, amount: Minor, fromId: ID, toId?: ID): Minor | undefined {
  const from = s.wallets.find((w) => w.id === fromId)?.currency;
  const to = toId ? s.wallets.find((w) => w.id === toId)?.currency : undefined;
  return from && to && from !== to ? crossAmount(amount, from, to, s.settings) ?? undefined : undefined;
}

/** Whole months between the months of two days. */
function monthsApart(a: DayKey, b: DayKey): number {
  return (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
}

export function pickData(s: AppData): AppData {
  const out = {} as Record<string, unknown>;
  for (const k of DATA_KEYS) out[k] = s[k];
  return out as unknown as AppData;
}

const mapById = <T extends { id: ID }>(arr: T[], id: ID, patch: Partial<T>): T[] => arr.map((x) => (x.id === id ? { ...x, ...patch } : x));

const useDataStore = create<DataState>()(
  persist(
    (set, get) => ({
      ...initialData(),

      /* ---------------- ledger ---------------- */

      allocateIncome(draft) {
        const transactions = applyAllocation(get(), draft, nowISO());
        if (!transactions) return false;
        set({ transactions });
        return true;
      },

      addTransaction(input) {
        const now = nowISO();
        const tx: Transaction = { tags: [], ...input, id: uid("t-"), createdAt: now };
        set((s) => ({ transactions: [tx, ...s.transactions], meta: { ...s.meta } }));
        return tx.id;
      },

      updateTransaction(id, patch) {
        const prevPlanId = get().transactions.find((t) => t.id === id)?.planId;
        set((s) => ({ transactions: mapById(s.transactions, id, { ...patch, updatedAt: nowISO() }) }));
        // a part of an expected income was edited: the plan is done only while the parts add up to the whole
        const nextPlanId = get().transactions.find((t) => t.id === id)?.planId;
        if (prevPlanId) get().syncPlan(prevPlanId);
        if (nextPlanId && nextPlanId !== prevPlanId) get().syncPlan(nextPlanId);
      },

      deleteTransaction(id) {
        const { transactions } = get();
        const tx = transactions.find(t => t.id === id);
        if (!tx || (tx.kind === "goal" && neededGoalDeposit(tx, goalEnvelopes(transactions)))) return;
        const { planId } = tx;
        set({ transactions: transactions.filter(t => t.id !== id) });
        if (planId) get().syncPlan(planId);
      },

      /* ---------------- wallets ---------------- */

      addWallet({ balance, ...input }) {
        const id = uid("w-");
        const w: Wallet = { ...input, id, openingBalance: balance, createdAt: nowISO() };
        set((s) => ({
          wallets: [...s.wallets, w],
          settings: s.settings.defaultWalletId && s.wallets.some((x) => x.id === s.settings.defaultWalletId) ? s.settings : { ...s.settings, defaultWalletId: id }
        }));
        return id;
      },

      updateWallet(id, patch) {
        set((s) => ({ wallets: mapById(s.wallets, id, patch) }));
      },

      setWalletBalance(id, balance) {
        const s = get();
        if (!s.wallets.some((w) => w.id === id) || !Number.isFinite(balance)) return;
        const current = computeBalances(s.wallets, s.transactions)[id] ?? 0;
        const delta = Math.round(balance) - current;
        if (!delta) return;
        get().addTransaction({
          kind: "adjustment",
          amount: Math.abs(delta),
          flow: delta > 0 ? "in" : "out",
          walletId: id,
          note: tr("Корректировка баланса"),
          date: nowISO()
        });
      },

      deleteWallet(id) {
        const affectedPlans = new Set<ID>();
        set((s) => {
          const name = s.wallets.find((w) => w.id === id)?.name ?? tr("кошелёк");
          const transactions: Transaction[] = [];
          for (const t of s.transactions) {
            const touches = t.walletId === id || t.toWalletId === id;
            if (!touches) {
              transactions.push(t);
              continue;
            }
            if (t.kind === "transfer") {
              // Keep the other side's balance intact.
              if (t.walletId === id && t.toWalletId && t.toWalletId !== id) {
                transactions.push({ id: t.id, kind: "adjustment", flow: "in", amount: t.toAmount ?? t.amount, walletId: t.toWalletId, note: tr("Перевод из «{0}»", name), tags: t.tags, date: t.date, createdAt: t.createdAt });
              } else if (t.toWalletId === id && t.walletId && t.walletId !== id) {
                transactions.push({ id: t.id, kind: "adjustment", flow: "out", amount: t.amount, walletId: t.walletId, note: tr("Перевод в «{0}»", name), tags: t.tags, date: t.date, createdAt: t.createdAt });
              }
              continue;
            }
            if (t.kind === "debt" || t.kind === "goal") {
              transactions.push({ ...t, walletId: undefined });
              continue;
            }
            // income / expense / adjustment of this wallet go with it
            if (t.planId) affectedPlans.add(t.planId);
          }
          const wallets = s.wallets.filter((w) => w.id !== id);
          return {
            wallets,
            transactions,
            recurring: s.recurring.filter((r) => r.walletId !== id && r.toWalletId !== id),
            plans: s.plans.map((p) => (p.walletId === id ? { ...p, walletId: undefined } : p)),
            goals: s.goals.map((g) => (g.walletId === id ? { ...g, walletId: undefined } : g)),
            favorites: s.favorites.map((f) => (f.walletId === id ? { ...f, walletId: undefined } : f)),
            settings: s.settings.defaultWalletId === id ? { ...s.settings, defaultWalletId: wallets.find((w) => !w.archived)?.id } : s.settings
          };
        });
        for (const pid of affectedPlans) get().syncPlan(pid);
      },

      moveWallet(id, dir) {
        set((s) => {
          const arr = [...s.wallets];
          const i = arr.findIndex((w) => w.id === id);
          const j = i + dir;
          if (i < 0 || j < 0 || j >= arr.length) return {};
          [arr[i], arr[j]] = [arr[j], arr[i]];
          return { wallets: arr };
        });
      },

      /* ---------------- categories ---------------- */

      addCategory(input) {
        const id = uid("c-");
        set((s) => ({ categories: [...s.categories, { ...input, id, color: input.color ?? CHART_COLORS[s.categories.length % CHART_COLORS.length] }] }));
        return id;
      },

      updateCategory(id, patch) {
        set((s) => ({ categories: mapById(s.categories, id, patch) }));
      },

      removeCategory(id) {
        const used = get().transactions.some((t) => t.categoryId === id) || get().recurring.some((r) => r.categoryId === id);
        if (used) {
          set((s) => ({ categories: mapById(s.categories, id, { archived: true }), budgets: s.budgets.filter((b) => b.categoryId !== id) }));
          return "archived";
        }
        set((s) => ({
          categories: s.categories.filter((c) => c.id !== id),
          budgets: s.budgets.filter((b) => b.categoryId !== id),
          favorites: s.favorites.map((f) => (f.categoryId === id ? { ...f, categoryId: undefined } : f))
        }));
        return "deleted";
      },

      /* ---------------- budgets ---------------- */

      saveBudget({ id, categoryId, limit }) {
        set((s) => {
          const existing = id ? s.budgets.find((b) => b.id === id) : s.budgets.find((b) => b.categoryId === categoryId);
          if (existing) return { budgets: mapById(s.budgets, existing.id, { categoryId, limit }) };
          const b: Budget = { id: uid("b-"), categoryId, limit, createdAt: nowISO() };
          return { budgets: categoryId === null ? [b, ...s.budgets] : [...s.budgets, b] };
        });
      },

      deleteBudget(id) {
        set((s) => ({ budgets: s.budgets.filter((b) => b.id !== id) }));
      },

      /* ---------------- goals ---------------- */

      addGoal(input) {
        const id = uid("g-");
        set((s) => ({ goals: [...s.goals.map((g) => (input.primary ? { ...g, primary: false } : g)), { ...input, id, createdAt: nowISO() }] }));
        return id;
      },

      updateGoal(id, patch) {
        set((s) => ({ goals: mapById(s.goals, id, patch) }));
      },

      deleteGoal(id) {
        // Removing its records returns any set-aside money to the wallets it came from.
        set((s) => ({
          goals: s.goals.filter((g) => g.id !== id),
          transactions: s.transactions.filter((t) => !(t.kind === "goal" && t.goalId === id)),
          notes: s.notes.map((n) => ({ ...n, links: n.links.filter((l) => !(l.type === "goal" && l.id === id)) }))
        }));
      },

      setPrimaryGoal(id) {
        set((s) => ({ goals: s.goals.map((g) => ({ ...g, primary: g.id === id ? !g.primary : false })) }));
      },

      moveGoalMoney(goalId, walletId, amount, direction, date) {
        const s = get();
        const goal = s.goals.find((g) => g.id === goalId);
        if (!goal || !Number.isFinite(amount) || amount <= 0) return;
        const intAmount = Math.round(amount);
        if (intAmount <= 0) return;
        if (goal.walletId) {
          // Linked goal: money moves between wallets.
          if (walletId === goal.walletId) return;
          const fromId = direction === "deposit" ? walletId : goal.walletId;
          const toId = direction === "deposit" ? goal.walletId : walletId;
          const fromW = s.wallets.find((w) => w.id === fromId);
          const toW = s.wallets.find((w) => w.id === toId);
          if (!fromW || !toW) return;
          let toAmount: Minor | undefined;
          if (fromW.currency !== toW.currency) {
            const converted = crossAmount(intAmount, fromW.currency, toW.currency, s.settings);
            if (converted === null) return;
            toAmount = converted;
          }
          get().addTransaction({
            kind: "transfer",
            amount: intAmount,
            toAmount,
            walletId: fromId,
            toWalletId: toId,
            goalId,
            note: goal.name,
            date: date ?? nowISO()
          });
          return;
        }
        get().addTransaction({
          kind: "goal",
          amount: intAmount,
          walletId,
          goalId,
          flow: direction === "deposit" ? "out" : "in",
          note: goal.name,
          date: date ?? nowISO()
        });
      },

      /* ---------------- debts ---------------- */

      addDebt(input, openingWalletId) {
        const id = uid("d-");
        set((s) => ({ debts: [{ ...input, id, createdAt: nowISO() }, ...s.debts] }));
        if (openingWalletId) {
          get().addTransaction({
            kind: "debt",
            debtId: id,
            debtRole: "open",
            amount: input.amount,
            walletId: openingWalletId,
            flow: input.direction === "i_owe" ? "in" : "out",
            note: input.counterparty,
            date: `${input.date}T${nowISO().slice(11, 16)}`
          });
        }
        return id;
      },

      updateDebt(id, patch) {
        set((s) => ({ debts: mapById(s.debts, id, patch) }));
      },

      deleteDebt(id) {
        set((s) => ({
          debts: s.debts.filter((d) => d.id !== id),
          transactions: s.transactions.filter((t) => t.debtId !== id),
          notes: s.notes.map((n) => ({ ...n, links: n.links.filter((l) => !(l.type === "debt" && l.id === id)) }))
        }));
      },

      payDebt(debtId, amount, walletId, date, note) {
        const s = get();
        const debt = s.debts.find((d) => d.id === debtId);
        if (!debt || debt.closedAt || !Number.isSafeInteger(amount) || amount <= 0) return;
        const day = date?.slice(0, 10) ?? todayKey();
        if (day < debt.date || !/^\d{4}-\d{2}-\d{2}$/.test(day) || addDays(day, 0) !== day) return;
        if (walletId !== undefined && !s.wallets.some(w => w.id === walletId && !w.archived && w.currency === debt.currency)) return;
        // never more than is still owed, whatever the caller passes
        const left = debtInfo(debt, s.transactions, todayKey()).remaining;
        if (left <= 0) return;
        s.addTransaction({
          kind: "debt",
          debtId,
          debtRole: "payment",
          amount: Math.min(amount, left),
          walletId,
          flow: debt.direction === "i_owe" ? "out" : "in",
          note: note || debt.counterparty,
          date: date ?? nowISO()
        });
        const info = debtInfo(debt, get().transactions, todayKey());
        if (info.remaining === 0 && !debt.closedAt) get().updateDebt(debtId, { closedAt: nowISO() });
      },

      setDebtClosed(id, closed) {
        set((s) => ({ debts: mapById(s.debts, id, { closedAt: closed ? nowISO() : undefined }) }));
      },

      /* ---------------- recurring ---------------- */

      addRecurring(input) {
        const id = uid("r-");
        set((s) => ({ recurring: [...s.recurring, { ...input, id, createdAt: nowISO() }] }));
        return id;
      },

      updateRecurring(id, patch) {
        set((s) => ({ recurring: mapById(s.recurring, id, patch) }));
      },

      deleteRecurring(id) {
        set((s) => ({ recurring: s.recurring.filter((r) => r.id !== id) }));
      },

      processRecurring(today) {
        const created: Transaction[] = [];
        const s = get();
        const walletIds = new Set(s.wallets.map((w) => w.id));
        const cur = new Map(s.wallets.map((w) => [w.id, w.currency]));
        const credited = (r: { amount: Minor; walletId: ID; toWalletId?: ID }) => {
          const from = cur.get(r.walletId);
          const to = r.toWalletId ? cur.get(r.toWalletId) : undefined;
          return from && to && from !== to ? crossAmount(r.amount, from, to, s.settings) ?? undefined : undefined;
        };
        const recurring = s.recurring.map((r) => {
          if (!r.active || !r.autoPost || r.nextDate > today || !walletIds.has(r.walletId)) return r;
          let d = r.nextDate;
          let guard = 0;
          while (d <= today && guard++ < 36) {
            const date = `${d}T09:00`;
            created.push(
              r.kind === "transfer"
                ? { id: uid("t-"), kind: "transfer", amount: r.amount, walletId: r.walletId, toWalletId: r.toWalletId, toAmount: credited(r), note: r.title, recurringId: r.id, tags: [], date, createdAt: nowISO() }
                : { id: uid("t-"), kind: r.kind, amount: r.amount, walletId: r.walletId, categoryId: r.categoryId, note: r.title, recurringId: r.id, tags: [], date, createdAt: nowISO() }
            );
            d = nextAfter(d, r.freq, r.interval, r.anchorDay);
          }
          return { ...r, nextDate: d };
        });
        if (created.length) set({ recurring, transactions: [...created.reverse(), ...s.transactions] });
        return created.map((t) => t.id);
      },

      postRecurringNow(id) {
        const r = get().recurring.find((x) => x.id === id);
        if (!r) return;
        get().addTransaction(
          r.kind === "transfer"
            ? { kind: "transfer", amount: r.amount, walletId: r.walletId, toWalletId: r.toWalletId, toAmount: crossAmountOf(get(), r.amount, r.walletId, r.toWalletId), note: r.title, recurringId: r.id, date: nowISO() }
            : { kind: r.kind, amount: r.amount, walletId: r.walletId, categoryId: r.categoryId, note: r.title, recurringId: r.id, date: nowISO() }
        );
        get().updateRecurring(id, { nextDate: nextAfter(r.nextDate, r.freq, r.interval, r.anchorDay) });
      },

      skipRecurring(id) {
        const r = get().recurring.find((x) => x.id === id);
        if (!r) return;
        get().updateRecurring(id, { nextDate: nextAfter(r.nextDate, r.freq, r.interval, r.anchorDay) });
      },

      /* ---------------- plans ---------------- */

      addPlan(input) {
        const id = uid("p-");
        set((s) => ({ plans: [...s.plans, { ...input, id, status: "planned", createdAt: nowISO() }] }));
        return id;
      },

      updatePlan(id, patch) {
        set((s) => ({ plans: mapById(s.plans, id, patch) }));
      },

      deletePlan(id) {
        get().removePlan(id, false);
      },

      completePlan(id, opts) {
        const s = get();
        const plan = s.plans.find((p) => p.id === id);
        if (plan?.status !== "planned") return undefined;
        // what is still left of the plan: parts already received don't count twice
        const left = Math.max(0, plan.amount - planReceived(plan, s.transactions));
        return get().receivePlan(id, opts?.amount ?? left, { walletId: opts?.walletId });
      },

      receivePlan(id, amount, opts) {
        const s = get();
        const plan = s.plans.find((p) => p.id === id);
        const walletId = opts?.walletId ?? plan?.walletId ?? s.settings.defaultWalletId;
        if (plan?.status !== "planned" || !walletId) return undefined;
        // A single confirmation can split a receipt across accounts. Validate
        // all legs before updating the plan and the ledger in one store write.
        const lines = [{ walletId, amount }, ...(opts?.additional ?? [])];
        const currency = s.wallets.find(w => w.id === plan.walletId)?.currency ?? s.settings.baseCurrency;
        const before = planReceived(plan, s.transactions);
        const after = lines.reduce((sum, line) => sum + line.amount, before);
        if (before >= plan.amount || !Number.isSafeInteger(after) || lines.some(line =>
          !Number.isSafeInteger(line.amount) || line.amount <= 0 ||
          !s.wallets.some(w => w.id === line.walletId && !w.archived && w.currency === currency))) return undefined;
        const now = nowISO();
        const txs: Transaction[] = lines.map(line => ({
          ...line, id: uid("t-"), kind: plan.kind, note: plan.title, createdAt: now, tags: [],
          categoryId: plan.categoryId, planId: plan.id, date: opts?.date ?? now,
          planPartId: opts?.partId && plan.parts?.some(p => p.id === opts.partId) ? opts.partId : undefined
        }));
        set({
          transactions: [...txs, ...s.transactions],
          plans: mapById(s.plans, id, { status: after >= plan.amount ? "done" : "planned", txId: txs[0].id }),
          meta: { ...s.meta }
        });
        return txs[0].id;
      },

      rollPlans(today) {
        const s = get();
        const created: ID[] = [];
        const ahead = startOfMonth(addMonths(startOfMonth(today), 1, 1));
        const series = new Map<ID, Plan[]>();
        for (const p of s.plans) if (p.repeat === "month") series.set(p.seriesId ?? p.id, [...(series.get(p.seriesId ?? p.id) ?? []), p]);
        // a skipped month still counts as «there»: skipping must not bring it back
        const all = (key: ID) => s.plans.filter((p) => (p.seriesId ?? p.id) === key);
        for (const [key, list] of series) {
          // Use the original occurrence date even when a single payday was
          // moved across a month boundary. Never backfill gaps in the series.
          const members = all(key).map(monthlySource).sort((a, b) => (a.date < b.date ? -1 : 1));
          // dates follow the first month of the series (a payment on the 31st stays on the last day, not the 28th after February);
          // amounts follow the latest template, excluding one-month edits.
          const base = members[0] ?? list[0];
          let latest = members[members.length - 1] ?? list[0];
          if (latest.walletId && !s.wallets.some(w=>w.id === latest.walletId)) continue;
          let guard = 0;
          while (startOfMonth(latest.date) < ahead && guard++ < 24) {
            const k = monthsApart(base.date, latest.date) + 1;
            const onBase = (d: DayKey) => addMonths(d, k, Number(d.slice(8)));
            const copy = nextMonthPlan({ ...latest, repeat: "month", seriesId: key }, (d) => addMonths(d, 1, Number(d.slice(8))));
            const baseParts = base.parts ? [...base.parts].sort((a, b) => (a.date < b.date ? -1 : 1)) : undefined;
            const parts = copy.parts?.map((x, i) => ({ ...x, id: uid("pp-"), date: baseParts && baseParts.length === copy.parts!.length ? onBase(baseParts[i].date) : x.date }));
            const date = parts ? parts.map((x) => x.date).sort()[0] : onBase(base.date);
            const id = get().addPlan({ ...copy, parts, date });
            created.push(id);
            latest = get().plans.find((p) => p.id === id)!;
          }
          if (!list[0].seriesId) get().updatePlan(list[0].id, { seriesId: key });
        }
        return created;
      },

      removePlan(id, series) {
        const plan = get().plans.find((p) => p.id === id);
        if (!plan) return;
        if (plan.repeat === "month" && !series) {
          // only this month: it stays as «skipped», so the repeat does not create it again
          set((s) => ({
            plans: mapById(s.plans, id, { status: "skipped", txId: undefined }),
            transactions: s.transactions.map((t) => (t.planId === id ? { ...t, planId: undefined, planPartId: undefined } : t))
          }));
          return;
        }
        // rollPlans already creates next month's estimate. Remove it along
        // with later dates, and stop earlier members from generating it again.
        const key = plan.seriesId ?? plan.id;
        const sameSeries = (p: Plan) => series && (p.seriesId ?? p.id) === key;
        // A single occurrence may have been postponed beyond a later payday,
        // or brought forward. Delete by series position, just as rollPlans does.
        const firstRemoved = monthlySource(plan).date;
        const removed = new Set(get().plans.filter(p => p.id === id ||
          (sameSeries(p) && monthlySource(p).date >= firstRemoved)).map(p => p.id));
        set((s) => ({
          plans: s.plans.filter(p => !removed.has(p.id)).map(p => sameSeries(p) ? { ...p, repeat: undefined } : p),
          transactions: s.transactions.map(t => t.planId && removed.has(t.planId) ? { ...t, planId: undefined, planPartId: undefined } : t),
          notes: s.notes.map(n => ({ ...n, links: n.links.filter(l => l.type !== "plan" || !removed.has(l.id)) }))
        }));
      },

      syncPlan(id) {
        const s = get();
        const plan = s.plans.find((p) => p.id === id);
        if (!plan || plan.status === "skipped") return;
        const got = planReceived(plan, s.transactions);
        const last = s.transactions.find((t) => t.planId === id);
        if (got >= plan.amount) {
          if (plan.status !== "done" || plan.txId !== last?.id) s.updatePlan(id, { status: "done", txId: last?.id });
        } else if (plan.status === "done" || plan.txId !== last?.id) s.updatePlan(id, { status: "planned", txId: last?.id });
      },

      setPlanStatus(id, status) {
        set((s) => {
          const plan = s.plans.find((p) => p.id === id);
          if (!plan) return {};
          const back = status === "planned";
          return {
            plans: mapById(s.plans, id, { status, txId: status === "done" ? plan.txId : undefined }),
            // back to the plan: every part that was received against it is taken away
            transactions: back ? s.transactions.filter((t) => t.planId !== id) : s.transactions
          };
        });
      },

      /* ---------------- tasks ---------------- */

      addTask(input) {
        const id = uid("k-");
        set((s) => ({ tasks: [{ ...input, id, done: false, createdAt: nowISO() }, ...s.tasks] }));
        return id;
      },

      updateTask(id, patch) {
        set((s) => ({ tasks: mapById(s.tasks, id, patch) }));
      },

      toggleTask(id) {
        set((s) => {
          const t = s.tasks.find((x) => x.id === id);
          if (!t) return {};
          if (t.done) {
            // Taking a completion back also takes back the repeat it created, unless that one is done too.
            const next = t.nextId ? s.tasks.find((x) => x.id === t.nextId) : undefined;
            const drop = next && !next.done ? next.id : undefined;
            return { tasks: s.tasks.filter((x) => x.id !== drop).map((x) => (x.id === id ? { ...x, done: false, doneAt: undefined, nextId: undefined } : x)) };
          }
          const nextDue = nextOccurrence(t, todayKey());
          let tasks = s.tasks;
          let nextId: ID | undefined;
          if (nextDue) {
            nextId = uid("k-");
            const copy: Task = { ...t, id: nextId, due: nextDue, done: false, doneAt: undefined, focus: undefined, nextId: undefined, subtasks: t.subtasks?.map((x) => ({ ...x, done: false })), createdAt: nowISO() };
            tasks = [copy, ...tasks];
          }
          return { tasks: mapById(tasks, id, { done: true, doneAt: nowISO(), nextId }) };
        });
      },

      deleteTask(id) {
        set((s) => ({
          tasks: s.tasks.filter((t) => t.id !== id),
          notes: s.notes.map((n) => ({ ...n, links: n.links.filter((l) => !(l.type === "task" && l.id === id)) }))
        }));
      },

      scheduleTasks(ids, due) {
        const set_ = new Set(ids);
        set((s) => ({
          tasks: s.tasks.map((t) => (set_.has(t.id) ? { ...t, due, time: due ? t.time : undefined, focus: t.focus && t.focus === due ? t.focus : undefined } : t))
        }));
      },

      setFocus(id, day) {
        set((s) => ({ tasks: mapById(s.tasks, id, { focus: day }) }));
      },

      toggleSubtask(taskId, subId) {
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: (t.subtasks ?? []).map((x) => (x.id === subId ? { ...x, done: !x.done } : x)) } : t))
        }));
      },

      /* ---------------- lists ---------------- */

      addProject(input) {
        const id = uid("pr-");
        set((s) => ({ projects: [...s.projects, { ...input, id, createdAt: nowISO() }] }));
        return id;
      },

      updateProject(id, patch) {
        set((s) => ({ projects: mapById(s.projects, id, patch) }));
      },

      deleteProject(id) {
        set((s) => {
          const gone = new Set(s.tasks.filter((t) => t.projectId === id).map((t) => t.id));
          return {
            projects: s.projects.filter((p) => p.id !== id),
            tasks: s.tasks.filter((t) => !gone.has(t.id)),
            notes: s.notes.map((n) => ({ ...n, links: n.links.filter((l) => !(l.type === "project" && l.id === id) && !(l.type === "task" && gone.has(l.id))) }))
          };
        });
      },

      /* ---------------- notes ---------------- */

      addNote(input) {
        const id = uid("n-");
        const now = nowISO();
        set((s) => ({ notes: [{ title: "", body: "", pinned: false, tags: [], links: [], ...input, id, createdAt: now, updatedAt: now }, ...s.notes] }));
        return id;
      },

      updateNote(id, patch) {
        // a plain-text edit (the diary ritual) makes the old rich text stale
        const next = "body" in patch && !("html" in patch) ? { ...patch, html: undefined } : patch;
        set((s) => ({ notes: mapById(s.notes, id, { ...next, updatedAt: nowISO() }) }));
      },

      deleteNote(id) {
        set((s) => ({ notes: s.notes.filter((n) => n.id !== id) }));
      },

      journalNote(day) {
        const existing = get().notes.find((n) => n.journal === day);
        if (existing) return existing.id;
        const d = parseDay(day);
        return get().addNote({ title: `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`, journal: day });
      },

      /* ---------------- sleep ---------------- */

      saveSleep(day, patch) {
        set((s) => {
          const old = s.sleep.find((e) => e.day === day);
          const entry: SleepEntry = { id: old?.id ?? `sl-${day}`, bed: "23:00", wake: "07:00", quality: 3, ...old, ...patch, day, updatedAt: nowISO() };
          return { sleep: old ? s.sleep.map((e) => (e.day === day ? entry : e)) : [...s.sleep, entry] };
        });
      },

      deleteSleep(day) {
        set((s) => ({ sleep: s.sleep.filter((e) => e.day !== day) }));
      },

      /* ---------------- favorites ---------------- */

      addFavorite(input) {
        const id = uid("f-");
        set((s) => ({ favorites: [...s.favorites, { ...input, id }] }));
        return id;
      },

      deleteFavorite(id) {
        set((s) => ({ favorites: s.favorites.filter((f) => f.id !== id) }));
      },

      /* ---------------- settings & data ---------------- */

      updateSettings(patch) {
        set((s) => ({ settings: { ...s.settings, ...patch } }));
      },

      replaceAll(data) {
        set(pickData(data));
      }
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      storage: persistStorage<AppData>(),
      partialize: (s) => pickData(s),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppData>;
        return {
          ...current,
          ...p,
          settings: { ...defaultSettings(), ...(p.settings ?? current.settings) },
          meta: { ...current.meta, ...(p.meta ?? {}) }
        };
      }
    }
  )
);

/**
 * The data hook — zustand's, plus one thing: in a screen that is out of
 * sight (see FreezeContext) it keeps returning what it returned last, so
 * the screen doesn't re-render while you work elsewhere. When the screen
 * comes back, only components whose data actually changed redraw.
 */
function useDataHook(): DataState;
function useDataHook<T>(selector: (s: DataState) => T): T;
function useDataHook<T>(selector?: (s: DataState) => T): T {
  const freeze = useContext(FreezeContext);
  const select = useRef(selector);
  select.current = selector;
  const cache = useRef<{ state: DataState; select: typeof selector; value: T } | null>(null);

  const subscribe = useCallback(
    (onChange: () => void) => {
      const offData = useDataStore.subscribe(onChange);
      const offFreeze = freeze.subscribe(onChange);
      return () => {
        offData();
        offFreeze();
      };
    },
    [freeze]
  );

  const getSnapshot = (): T => {
    const c = cache.current;
    if (freeze.frozen && c) return c.value;
    const state = useDataStore.getState();
    const f = select.current;
    if (c && c.state === state && c.select === f) return c.value;
    const next = f ? f(state) : (state as unknown as T);
    // Same selection as before — keep the old reference, so nothing re-renders.
    const value = c && Object.is(c.value, next) ? c.value : next;
    cache.current = { state, select: f, value };
    return value;
  };

  return useSyncExternalStore(subscribe, getSnapshot);
}

export const useData = Object.assign(useDataHook, useDataStore) as unknown as typeof useDataStore;

/* ------------------------------------------------------------------ */
/*  Import / export / backups                                          */
/* ------------------------------------------------------------------ */

export function exportJSON(): string {
  const picked = pickData(useData.getState());
  const portable = { ...picked, settings: portableSettings(picked.settings) };
  return JSON.stringify({ app: "kapital", version: 2, exportedAt: nowISO(), data: portable }, null, 2);
}

/** v2 and older local snapshots may predate lists, sleep tracking and some
 * preferences. Fill absent fields only. An invalid existing row must never
 * silently turn into an empty list or a zero balance. */
function readLegacyData(data: Record<string, unknown>, version?: unknown): AppData {
  const invalid = () => new Error(tr("Резервная копия повреждена или имеет неподдерживаемый формат"));
  if (!data || !Array.isArray(data.wallets)) throw invalid();
  const first = data.wallets[0];
  if (version === 1 || (version === undefined && first && typeof first === "object" && "balance" in first)) {
    validateV1(data);
    return validateBackupData(migrateFromV1(JSON.stringify(data)));
  }
  if (!Array.isArray(data.transactions) || (!data.wallets.length && !data.settings && !data.meta)) throw invalid();
  const base = createEmptyData();
  const out: Record<string, unknown> = { ...base };
  for (const key of DATA_KEYS) {
    const field = data[key];
    if (field === undefined) continue;
    if (key === "settings" || key === "meta") {
      if (!field || typeof field !== "object" || Array.isArray(field)) throw invalid();
      out[key] = { ...base[key], ...field };
    } else {
      out[key] = field;
    }
  }
  return validateBackupData(out);
}

export function parseImport(text: string): AppData {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(tr("Текст не похож на резервную копию"));
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw) ||
      (raw.app !== undefined && !["kapital", "ardessa", "капитал"].includes(String(raw.app).toLowerCase()))) {
    throw new Error(tr("Файл не похож на резервную копию Ardessa"));
  }
  if (raw.app === "kapital" && raw.version === 3) throw new Error(tr("Для этой копии выберите «Импорт из файла»"));
  if ((raw.version !== undefined && raw.version !== 1 && raw.version !== 2) || "photos" in raw || "missing" in raw) {
    throw new Error(tr("Резервная копия повреждена или имеет неподдерживаемый формат"));
  }
  return readLegacyData("data" in raw ? raw.data : raw, raw.version);
}

const BACKUP_KEY = "kapital-backups";

export interface BackupEntry {
  at: string;
  data: AppData;
}

export async function listBackups(): Promise<BackupEntry[]> {
  const raw = await kvGet(BACKUP_KEY);
  if (raw === null) return [];
  const entries = JSON.parse(raw);
  if (!Array.isArray(entries)) throw new Error("Unreadable backup list");
  return entries.map((entry) => {
    if (typeof entry?.at !== "string" || !Number.isFinite(Date.parse(entry.at))) throw new Error("Unreadable backup date");
    return { at: entry.at, data: readLegacyData(entry.data) };
  });
}

/** Automatic copies are best-effort. User-initiated writes also verify that
 * the data can be read back through the same path used for recovery. */
export async function autoBackup(force = false, requireSave = false): Promise<void> {
  try {
    const list = await listBackups();
    const today = todayKey();
    if (!force && list[0]?.at.slice(0, 10) === today) return;
    const entry = { at: nowISO(), data: validateBackupData(pickData(useData.getState())) };
    // Two manual saves can share the same minute and still be different.
    const next = [entry, ...list.filter((b) => force || b.at.slice(0, 10) !== today)].slice(0, 3);
    const serialized = JSON.stringify(next);
    await kvSet(BACKUP_KEY, serialized);
    if (requireSave && await kvGet(BACKUP_KEY) !== serialized) throw new Error("Backup read-back failed");
  } catch {
    if (requireSave) throw new Error(tr("Не удалось сохранить текущую резервную копию"));
  }
}

export async function clearBackups(): Promise<void> {
  await kvDel(BACKUP_KEY);
}

/** Erases everything this app keeps on the device: backups, photos, legacy data. */
export async function wipeDevice(verify = false): Promise<void> {
  if (!showcase && typeof window !== "undefined") {
    const {setWidgetMode, useWidgetSync} = await import("./widgetSync");
    await setWidgetMode("off");
    if (useWidgetSync.getState().error) throw Error("Widget cleanup failed");
  }
  await clearBackups();
  await clearPhotos();
  try {
    if (!showcase) localStorage.removeItem(V1_KEY);
    localStorage.removeItem(STORAGE_KEY + "-unsaved");
  } catch (error) {
    if (verify) throw error;
  }
  if (verify && (await kvGet(BACKUP_KEY) !== null || (hasIDB() && (await idb.keys(PHOTOS)).length))) {
    throw new Error("Device wipe could not be verified");
  }
}

export function freshData(kind: "demo" | "empty"): AppData {
  return kind === "demo" ? createDemoData() : createEmptyData();
}
