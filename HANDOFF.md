# ARDESSA — Handoff Notes

## Active State
- **Repo:** `/Users/saooww/.gemini/antigravity-cli/scratch/ardessa`
- **Branch:** `ardessa/screens-and-themes`
- **Git Status:** Committed locally. **Do NOT push to GitHub or update PR #31** until the user explicitly asks.
- **Dev Server:** `http://localhost:5173/` (Vite HMR).

## Architecture Notes
- **Responsive Split (`lg` = `1024px`):**
  - `< 1024px` (iPhone `402×874`, Android `430×932`, iPad Portrait `834×1194`): Mobile/tablet touch-first UI with floating bottom tab bar (`TabBar`) and full-bleed hero/sheets.
  - `>= 1024px` (iPad Landscape `1194×834`, MacBook `1280×800`, `1440×900`, Desktop `1920×1080`): Dedicated Personal Life OS desktop shell (`aside.desk-rail` 240px / 68px collapsed) and desktop-native screens (`DesktopHome`, `DesktopWallets`, compact keyboard-first `Composer`).
- **E2E Accessibility Contract:**
  - `aside.desk-rail` preserves `role="tab"` with `aria-label` (`Главная`, `Дела`, `Деньги`, `Профиль`) and `aria-label="Создать"` button so all Playwright E2E selectors remain stable.
- **Data Integrity:**
  - All financial numbers are derived from the real Zustand store and integer minor-unit ledger (`Minor`). No hardcoded demo values in UI components.

## Known Limitations / Remaining Work
- All primary desktop tabs (`Обзор`, `Счета`, `Операции`, `Аналитика`, `Дела`, `Профиль`) and `Composer` now have dedicated `>= 1024px` layouts verified in both Dark and Light modes with 0 console errors and 0 horizontal overflows.
- Secondary pushed screens (`Цели`, `Бюджеты`, `Долги`, `Подписки`, `Настройки`) still use the clean responsive layout and can be upgraded in Phase 3 if desired.
- `ARDESSA_MASTER_SPEC.md` has not yet been uploaded by the user; current design follows the 10 unpacked design references and the 2 desktop mockup images provided in Design Revision 02.
