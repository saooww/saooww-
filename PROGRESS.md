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

## Completed — Phase 03 / Stage A (Financial Audit, 4 Visual Concepts Preview, Typography Lab, Profile & Home Polish)
1. **Financial Engine Audit (Section 13)**:
   - **Confirmed & Fixed #1 (`DesktopHome.tsx`):** `Общий баланс` (`2 449 455,68 ₽`) previously plotted `capitalSeries` (`2,8 млн ₽` net worth) underneath. Switched to `balanceSeries` for `liveWallets` so the balance curve matches the displayed wallet balance (`2,45 млн ₽`), added a clickable `Капитал: 2,8 млн ₽` pill, and removed excessive red neon glow from the curve.
   - **Verified #2 (`safeToSpend.ts`):** `Можно потратить сегодня` (`45 683 ₽`) matched monthly budget remaining only because the current date is Nov 30 (`daysLeft = 1`). Math is exact.
   - **Verified & Clarified #3 (`DesktopWallets.tsx`):** `340 000 ₽` represents envelope goals only (so `Накопительный счёт` `1 420 000 ₽` linked to `Финансовая подушка` is not double-counted in Net Worth). Clarified subtitle to `в конвертах целей`.
2. **Isolated Visual Concepts & Typography Preview Studio (`src/features/settings/DesignPreview.tsx`)**:
   - Accessible from Profile (`Визуальные концепции · Preview`) and Settings (`Визуальные концепции (Preview)`) without altering the user's active theme.
   - 4 genuinely distinct live visual directions rendered on real user data: **ATMOSPHERE**, **OBSIDIAN**, **PEARL**, **STUDIO** (4-up comparison + large interactive focus mode).
   - Live **Typography Lab** comparing `Manrope`, `Inter`, `Golos Text`, and `System UI (SF Pro)` on Cyrillic headings and tabular financial sums.
3. **Profile Deduplication (`src/features/more/DesktopProfile.tsx`)**:
   - Removed duplicate financial modules from Desktop Profile; focused Profile strictly on identity, theme mode, visual concepts preview, privacy/security, backups/data, and secondary progress.

## Completed — Phase 03 / Stage B (Selectable 4 Visual Concepts, 7-Column Hourly Calendar, Modular Spaces, Desktop Tasks & Kanban)
1. **Live-Selectable 4 Visual Concepts (`src/store/types.ts`, `src/App.tsx`, `src/styles/index.css`, `src/features/settings/DesignPreview.tsx`)**:
   - Added `settings.visualStyle` (`atmosphere` | `obsidian` | `pearl` | `studio`) reflected as `data-visual` on root, with distinct surface/material/radius CSS rules and 1-click `Применить` directly inside the Preview Studio.
2. **7-Column Hourly Desktop Calendar (`src/features/planner/DesktopCalendar.tsx`, `src/features/planner/WeekView.tsx`)**:
   - 7 day columns (`Пн`–`Вс`) with today crimson badge, `Весь день` strip unifying tasks + financial events (payments, income, subscriptions, debts), `08:00`–`22:00` hourly grid with colored event blocks by Space, overlapping event column layout, live current time indicator, click-any-hour quick creation, `Все / Дела / Финансы` filter, and Space legend filter.
3. **Modular Spaces Workspace (`src/features/planner/DesktopSpace.tsx`, `src/features/planner/Projects.tsx`)**:
   - Space header + 5 modular tabs (`Обзор`, `Задачи`, `Kanban`, `Заметки`, `Финансы`) operating on the same unified entity store (real task progress, linked notes, tag/note-matched transactions).
4. **Desktop Tasks Workspace & Kanban (`src/features/planner/DesktopTasks.tsx`, `src/features/planner/ListsView.tsx`)**:
   - 3-column Linear-style Tasks hub: Left smart views (`Входящие`, `Сегодня`, `Предстоящие`, `Все задачи`, `Kanban`, `Завершённые`) + Spaces list, Center searchable task list, Right sticky Task Detail Inspector (`Изменить`, `Выполнить`, `Удалить задачу`, subtasks).

## Completed — Phase 03 / Stage C (Dashboard Widget Builder & Presets, 3-Pane Notes Workspace, Goal Simulator)
1. **Desktop Dashboard Widget Builder & Switchable Layouts (`src/features/home/DesktopHome.tsx`, `src/store/types.ts`)**:
   - Instant preset switcher in the desktop header (`Моя жизнь`, `Финансы`, `Работа`, `Минимализм`), saved independently in `settings.desktopLayout` without affecting mobile `homeHidden`.
   - Full Widget Builder mode (`Настроить`): add widgets from library, reorder (`←`/`→`), resize (`3/12`, `4/12`, `6/12`, `12/12`), remove, or reset layout.
   - 3 new interactive widgets: **Фокус-таймер** (25:00 Pomodoro with Start/Pause/Reset), **Быстрая заметка** (saves directly into real `notes`), **Последние операции**.
2. **3-Pane Desktop Notes & Knowledge Workspace (`src/features/notes/DesktopNotes.tsx`, `src/features/notes/Notes.tsx`)**:
   - Pane 1: Folders (`Все заметки`, `Закреплённые`, `Дневник`) + Tag filters + quick Journal shortcut.
   - Pane 2: Searchable note cards list with pin indicator and updated timestamps.
   - Pane 3: Inline autosaving editor (title + body + linked Space chips + pin/unpin + `Полный редактор` + undoable delete).
3. **Interactive Goal Simulator (`src/features/goals/GoalsScreen.tsx`)**:
   - Real-time monthly deposit slider on desktop showing recalculated completion horizon.

## Completed — Phase 03 / Stage D (Multi-Device QA, Full Verification & GitHub Push)
- 7-viewport visual QA (`402×874`, `430×932`, `834×1194`, `1194×834`, `1280×800`, `1440×900`, `1920×1080`): **0 console errors, 0 horizontal overflows**.
- `npm run typecheck`, `npm test` (50 logic + 45 finance tests), `npm run build` (PWA): **PASS**.
- Pushed `ardessa/screens-and-themes` to GitHub (PR #31) per user approval.
