# ARDESSA — Progress Log

## Current Branch
- `ardessa/screens-and-themes` (local commits, **not pushed** per user instruction)

## Completed — Design Revision 02 (Phase 1: Desktop Personal Life OS & Multi-Device Foundation)
1. **Desktop Personal Life OS App Shell (`src/nav/TabBar.tsx`, `src/styles/index.css`)**
   - Compact `ARDESSA` wordmark (without oversized corporate subtitle), collapsible sidebar (`240px → 68px`).
   - Quick Search `Поиск ⌘K` (with global `Cmd+K` / `Ctrl+K` shortcut) + compact `+` create action.
   - Grouped desktop navigation: `Рабочий стол` (Обзор, Календарь, Задачи), collapsible `Финансы` (Счета, Операции, Аналитика, Бюджеты, Цели, Долги, Подписки), live `Пространства` with color dots + `+`, `Знания` (Заметки, Сон), and bottom `Настройки` + `Мой профиль`.
   - Wider clean desktop studio canvas (`.desk-col` 1240px, `.desk-wide` 1360px) without boxed vertical borders.
2. **12-Column Desktop Overview (`src/features/home/DesktopHome.tsx`, `src/features/home/HomeScreen.tsx`, `src/nav/Screen.tsx`)**
   - Dedicated `>= 1024px` Life OS Overview fitting key personal life & finance widgets on a single MacBook screen:
     - Top header: breadcrumb `Рабочий стол / Обзор`, `Моя жизнь`, live date, privacy toggle, Assistant button, `+ Создать`.
     - Row 1: 6-col `Общий баланс` + 30-day interactive capital curve, 3-col `Можно потратить сегодня` + daily limit bar, 3-col primary Goal with circular progress ring.
     - Row 2: 6-col `Сегодня` tasks with colored space checkboxes + inline `+ Добавить дело`, 6-col `Неделя` 7-day colored schedule blocks.
     - Row 3: 4-col `Ближайшие платежи`, 4-col `Ожидаемый доход`, 4-col `Пространства`.
   - Mobile (`402×874`, `430×932`) and iPad Portrait (`834×1194`) keep their dedicated touch-first Hero + Bento layouts.
3. **Desktop Wallets Master-Detail (`src/features/wallets/DesktopWallets.tsx`, `src/features/wallets/WalletsScreen.tsx`, `src/ui/WalletCard.tsx`, `src/features/wallets/WalletDetail.tsx`)**
   - Compact 12-col top KPI strip (`Чистый капитал` + 90-day sparkline, `В целях`, `Долги`, `Подушка`).
   - 3-zone master-detail workspace: Left 4-col account list, Center 4-col properly proportioned `WalletCard` + quick actions (`Пополнить`, `Расход`, `Изменить`) + monthly inflow/outflow, Right 4-col recent transactions for the selected account.
   - Removed decorative EMV metal chip on `cash` wallets (`showChip={w.kind !== "cash"}`).
4. **Keyboard-First Desktop Composer (`src/features/transactions/Composer.tsx`, `src/ui/Sheet.tsx`)**
   - On desktop (`>= 1024px`), hides the mobile touch `<Keypad />` by default (with optional `123` toggle), adds an inline comment input (`Enter` to save), and uses a compact auto-height modal (`lg:h-auto lg:max-h-[82vh]`).
   - Mobile (`< 1024px`) preserves the full-height touch keypad experience.
5. **Stability & QA Fixes**
   - Fixed React StrictMode double-mount race in `PlannerScreen.tsx` (`IntroOnFirstVisit`) so first-visit planner intro triggers consistently in dev and production.
   - Fixed nested `<button>` DOM warning in `DesktopWallets.tsx`.

## Verification
- `npm run typecheck`: PASS
- `npm test`: PASS (50 logic tests + 45 finance tests)
- `npm run build`: PASS (PWA build generated cleanly)
- Desktop E2E (`e2e/app.spec.ts` `компьютер`): PASS
- Multi-viewport visual audit (`402×874`, `430×932`, `834×1194`, `1194×834`, `1280×800`, `1440×900`, `1920×1080`): 0 console errors, 0 horizontal overflows.

## Completed — Design Revision 02 (Phase 2: Desktop Operations, Analytics, Planner, Profile)
1. **Desktop Operations Split View (`src/features/transactions/DesktopTransactions.tsx`, `src/features/transactions/TransactionsScreen.tsx`)**
   - Always-visible search, kind pills, period/wallet/category/sort selects, and inline filtered totals (`Доходы`, `Расходы`, `Итог`).
   - 8-col grouped transaction ledger + 4-col sticky Transaction Inspector (`Изменить`, `Повторить`, `Удалить операцию`).
2. **Desktop Analytics Executive Dashboard (`src/features/analytics/DesktopAnalytics.tsx`, `src/features/analytics/AnalyticsScreen.tsx`)**
   - 4-KPI atmospheric top strip (`Доходы`, `Расходы`, `Чистый итог` with savings rate, `В среднем в день` with month forecast).
   - 7-col interactive Dynamics `BarChart` + 5-col `Donut` & top categories (click opens filtered Operations).
   - 6-col Capital/Savings `LineChart` + 6-col 6-month Income vs Expense comparison & insights.
3. **Desktop Planner Workspace (`src/features/planner/PlannerScreen.tsx`, `src/nav/Screen.tsx`)**
   - Clean desktop header with inline `Сегодня / Неделя / Списки / Заметки` switcher and `+ Новое дело` / `+ Новая заметка` primary CTA, preserving full two-column Today/Timeline and Week/Lists/Notes views.
4. **Desktop Profile & Tools Hub (`src/features/more/DesktopProfile.tsx`, `src/features/more/MoreScreen.tsx`)**
   - 4-col Identity card with instant `Тёмная / Светлая / Авто` theme switcher + 8-col 2×4 tools bento grid (`Цели`, `Долги`, `Бюджеты`, `Подписки`, `Планы`, `Сон`, `Категории`, `Данные и копии`) + `Ваш путь` streaks panel.

## Completed — Design Revision 02 (Phase 3: Desktop Goals, Budgets, Debts, Subscriptions, Settings)
1. **Desktop Goals Master-Detail (`src/features/goals/GoalsScreen.tsx`)**: 3-KPI summary strip + 5-col goals list + 7-col selected goal progress ring, pace chart, and quick deposit/withdraw actions.
2. **Desktop Budgets Grid (`src/features/budgets/Budgets.tsx`)**: 4-col overall budget card & unbudgeted category suggestions + 8-col 2-column category budgets grid.
3. **Desktop Debts Workspace (`src/features/debts/Debts.tsx`)**: 4-col `Вам должны / Вы должны` summary + 8-col 2-column active people grid + collapsible closed debts.
4. **Desktop Subscriptions Studio (`src/features/subscriptions/Subscriptions.tsx`)**: 4-col monthly/yearly summary & unused-subscriptions savings alert + 8-col grouped subscriptions, bills, recurring income, and auto-transfers.
5. **Desktop 2-Column Settings (`src/features/settings/Settings.tsx`)**: Left 6 cols (Profile, Language, Money, Launch, Formats, Privacy) + Right 6 cols (Themes, Mode, Accent, Number Fonts, Text, Animations, Haptics, Security, Data).

## Ready for User Review / GitHub Push
- All primary and secondary desktop screens now have dedicated `>= 1024px` layouts with 0 console errors and 0 horizontal overflows.
- Awaiting user approval before pushing `ardessa/screens-and-themes` to GitHub.
