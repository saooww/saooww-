---
name: ardessa-personalization
description: "Design and test ARDESSA local suggestions, profile shortcuts and remembered device preferences."
---

# ARDESSA Personalization

Trace src/features/more/Personal.tsx and primary ledger selectors. Choose actions from eligible local entries only. Resolve account and currency again when opening a draft. Omit archived records, ambiguous wallets and completed goals. Each suggestion must state why it is shown and allow dismissal or opt-out. Never auto-post money.

Test a blank profile, archived and FX accounts, a recently paid obligation, hidden sums including accessible labels, and switching to demo or restoring a backup. Keep device-only preferences out of financial exports and avoid storing transaction content for personalization.
