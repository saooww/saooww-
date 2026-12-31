import { buildLedger, computeBalances, goalEnvelopes } from "../lib/finance";
import type { AppData, Transaction, Wallet, Settings } from "./types";

// The store replaces arrays on edits. All mounted screens can share one
// read-only derivation per snapshot, without pinning a prior user's data.
type Snapshot = {
  balances?: {wallets: Wallet[], value: ReturnType<typeof computeBalances>};
  ledger?: {wallets: Wallet[], settings: Settings, value: ReturnType<typeof buildLedger>};
  envelopes?: ReturnType<typeof goalEnvelopes>;
};
const snapshots = new WeakMap<Transaction[], Snapshot>();
function snapshot(transactions: Transaction[]) {
  let slot = snapshots.get(transactions);
  if (!slot) {
    slot = {};
    snapshots.set(transactions,slot);
  }
  return slot;
}
export function balancesFor(wallets: Wallet[], transactions: Transaction[]) {
  const slot = snapshot(transactions);
  if (slot.balances?.wallets !== wallets) {
    slot.balances = {wallets, value:computeBalances(wallets, transactions)};
  }
  return slot.balances.value;
}
export function envelopesFor(transactions: Transaction[]) {
  return snapshot(transactions).envelopes ??= goalEnvelopes(transactions);
}
export function ledgerFor(wallets: Wallet[], transactions: Transaction[], settings: Settings) {
  const slot = snapshot(transactions);
  if (slot.ledger?.wallets !== wallets || slot.ledger.settings !== settings) {
    slot.ledger = {wallets, settings, value:buildLedger({wallets,transactions,settings} as AppData)};
  }
  return slot.ledger.value;
}
