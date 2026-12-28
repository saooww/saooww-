---
name: ardessa-financial-intelligence
description: "Review ARDESSA cash planning, net worth scenarios, reserve, reports and statements against actual accounting invariants."
---

# ARDESSA Financial Intelligence

Use integer minor units and the app day key. Reconcile src/lib/finance.ts, analytics.ts, safeToSpend.ts, outlook35.ts and src/features/reports/statement.ts. Separate available spending cash, all account balances, goal envelopes and net worth. Repayments offset a liability or receivable. A transfer across included/excluded accounts changes only the relevant scope. Missing FX makes affected totals incomplete. Pending income never changes current posted balances. Keep overdue and delayed amounts distinct.

Validate a split receipt, today's reserved payment, a loan repayment, zero history, missing rates and a month boundary. Compare the selected date and account scope on graph, detail and export. Use npm test and targeted Playwright. State assumptions behind scenarios. Never present a simulation as a guaranteed outcome.
