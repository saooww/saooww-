import { expect, test, type Page } from "@playwright/test";

/** Digits of a money string, with sign: "−1 250 ₽" → -1250 */
function amountOf(text: string): number {
  const negative = /[−-]/.test(text);
  const n = Number(text.replace(/[^\d]/g, ""));
  return negative ? -n : n;
}

// The card reads differently depending on how the demo day is going.
const SAFE_CARD = /^(Можно потратить сегодня|Сегодня сверх нормы|До конца месяца впритык)/;

// The sample ledger seeds a receipt three days earlier. Use a day well
// inside the month when an assertion needs both entries in that month.
const MID_MONTH = "2026-11-11T14:00:00+03:00";

async function startDemo(page: Page, at?: string) {
  if (at) await page.clock.setFixedTime(new Date(at));
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  await expect(page.getByRole("button", { name: SAFE_CARD })).toBeVisible();
}

test("приватность: карта дня не раскрывает норму ни текстом, ни через доступное имя", async ({ page }) => {
  await startDemo(page);
  const card = page.getByRole("button", { name: SAFE_CARD });
  const original = await card.getAttribute("aria-label");
  await page.getByRole("button", { name: "Скрыть баланс" }).click();
  await expect(card).toHaveAccessibleName(/Сумма скрыта$/);
  await expect(card).not.toContainText(/\d/);
  const forecast = page.getByRole("button", { name: "Прогноз на конец месяца" });
  await expect(forecast).toBeVisible();
  await expect(forecast.locator(".horizon-value")).not.toContainText(/\d/);
  await expect(forecast.locator("svg.nf-chart")).toHaveCount(0);
  await page.getByRole("button", { name: "Показать баланс" }).click();
  await expect(card).toHaveAttribute("aria-label", original!);
});

/** What is left for today; negative once today's spending is over the norm. */
async function safeToSpend(page: Page): Promise<number> {
  const card = page.getByRole("button", { name: SAFE_CARD });
  // the figure counts up — wait until it settles
  let prev = "";
  for (let i = 0; i < 20; i++) {
    const t = (await card.getAttribute("aria-label")) ?? "";
    if (t === prev && t) break;
    prev = t;
    await page.waitForTimeout(150);
  }
  const value = amountOf(prev.split(":")[1] ?? "");
  return prev.startsWith("Сегодня сверх нормы") ? -value : value;
}

/** «+» in the tab bar, then one of the tiles of «Создать». */
async function createNew(page: Page, what: "Расход" | "Доход" | "Перевод" | "Дело" | "Заметка" | "Цель") {
  await page.getByRole("button", { name: "Создать" }).click();
  if (!["Расход","Доход","Перевод"].includes(what)) await page.getByRole("dialog",{name:"Создать"}).getByRole("button",{name:"Ещё",exact:true}).click();
  await page.getByRole("dialog", { name: "Создать" }).getByRole("button", { name: what, exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Создать" })).toHaveCount(0);
  // the next sheet is up and listening before anything is typed
  if (what === "Расход" || what === "Доход" || what === "Перевод") await expect(page.getByRole("dialog", { name: "Новая операция" })).toBeVisible();
}

/** «Деньги» in the tab bar, then one of its three views. */
async function openMoney(page: Page, view: "Счета" | "Операции" | "Аналитика") {
  await page.getByRole("tab", { name: "Деньги" }).click();
  await page.locator('.app-canvas > [aria-hidden="false"]').getByRole("tab", { name: view }).click();
}

const carousel = (page: Page) => page.locator('[aria-roledescription="карусель"]');

const CBR = /cbr-xml-daily\.ru/;

// No real network: live exchange rates would change the demo totals.
test.beforeEach(async ({ page }) => {
  await page.route(CBR, (route) => route.abort());
});

test("первый запуск: знакомство, счета и сохранение после перезагрузки", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Начать" }).click();
  await page.getByPlaceholder("Имя (необязательно)").fill("Конор");
  await page.getByRole("button", { name: "Дальше" }).click();
  await page.getByLabel("Остаток: Карта").fill("54200");
  await page.getByLabel("Остаток: Наличные").fill("3500");
  await page.getByRole("button", { name: "Готово" }).click();

  await expect(carousel(page)).toContainText("57 700");

  await page.reload();
  await expect(page.getByRole("button", { name: "Начать" })).toHaveCount(0);
  await expect(carousel(page)).toContainText("57 700");
  await page.getByRole("tab", { name: "Профиль", exact: true }).click();
  await expect(page.getByText("Конор", { exact: true })).toBeVisible();
});

test("расход уменьшает «можно потратить сегодня» ровно на свою сумму", async ({ page }) => {
  await startDemo(page);
  const before = await safeToSpend(page);
  await createNew(page, "Расход");
  await page.keyboard.type("1000");
  await page.getByRole("dialog").locator('button[aria-pressed="false"]', { hasText: /^Продукты$/ }).click();
  await page.getByRole("button", { name: "Добавить расход" }).click();
  await expect(page.getByText("Расход добавлен")).toBeVisible();
  await expect.poll(() => safeToSpend(page)).toBe(before - 1000);
});

test("перевод между своими кошельками не меняет общий баланс", async ({ page }) => {
  await startDemo(page);
  await expect(carousel(page)).toContainText("2 480 000");
  await createNew(page, "Перевод");
  await page.keyboard.type("5000");
  await page.getByRole("button", { name: "Перевести" }).click();
  await expect(page.getByText("Перевод выполнен")).toBeVisible();
  await expect(carousel(page)).toContainText("2 480 000");
});

test("чек делится на категории", async ({ page }) => {
  await startDemo(page);
  await createNew(page, "Расход");
  await page.keyboard.type("3450");
  await page.getByRole("dialog").locator('button[aria-pressed="false"]', { hasText: /^Продукты$/ }).click();
  await page.getByRole("button", { name: /Подробности/ }).click();
  await page.getByRole("button", { name: "Разделить чек" }).click();
  await page.getByRole("dialog").getByText("Категория", { exact: true }).click();
  await page.getByRole("dialog").last().getByText("Дом и ЖКХ", { exact: true }).click();
  await page.getByLabel("Сумма части 1").fill("450");
  await expect(page.getByRole("dialog", { name: "Новая операция" })).toContainText("Остаток — Продукты");
  await page.getByRole("button", { name: "Готово" }).click();
  await page.getByRole("button", { name: "Добавить расход" }).click();

  await openMoney(page, "Операции");
  const today = page.locator('.app-canvas > [aria-hidden="false"] section').filter({ hasText: "Сегодня" }).first();
  await expect(today).toContainText("3 000");
  await expect(today).toContainText("450");
});

test("код-пароль закрывает приложение после перезапуска", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("tab", { name: "Профиль" }).click();
  await page.getByText("Настройки", { exact: true }).click();
  await page.getByRole("switch", { name: "Код-пароль" }).click();
  await page.keyboard.type("1234");
  await page.waitForTimeout(500);
  await page.keyboard.type("1234");
  await expect(page.getByText("Код-пароль включён")).toBeVisible();

  await page.reload();
  const lock = page.getByRole("dialog", { name: "Приложение заблокировано" });
  await expect(lock).toBeVisible();
  await page.waitForTimeout(400); // the keypad starts listening a moment after the lock shows
  await page.keyboard.type("1111");
  await expect(lock).toContainText("Неверный код");
  await page.waitForTimeout(600); // the dots shake and clear
  await page.keyboard.type("1234");
  await expect(lock).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Главная" })).toBeVisible();
});

test("итоги месяца открываются из аналитики", async ({ page }) => {
  await startDemo(page);
  await openMoney(page, "Аналитика");
  await page.getByRole("button", { name: "Предыдущий период" }).click();
  await page.getByRole("button", { name: /^Итоги:/ }).first().click();
  const story = page.getByRole("dialog", { name: /^Итоги:/ });
  await expect(story).toBeVisible();
  await expect(story).toContainText("Итоги месяца");
  await page.keyboard.press("Escape");
  await expect(story).toHaveCount(0);
});

test("фото чека сохраняется вместе с операцией", async ({ page }) => {
  await startDemo(page);
  await createNew(page, "Расход");
  await page.keyboard.type("777");
  await page.getByRole("dialog").locator('button[aria-pressed="false"]', { hasText: /^Продукты$/ }).click();
  await page.getByRole("button", { name: /Подробности/ }).click();
  // a tiny red PNG stands in for the camera
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==", "base64");
  await page.getByRole("dialog").locator('input[type="file"]').setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("button", { name: "Открыть фото" })).toHaveCount(1);
  await page.getByRole("button", { name: "Назад" }).click();
  await page.getByRole("button", { name: "Добавить расход" }).click();

  await openMoney(page, "Операции");
  await page.getByRole("button", { name: /Продукты/ }).filter({ has: page.getByLabel("Есть фото чека") }).first().click();
  const sheet = page.getByRole("dialog", { name: "Операция" });
  await expect(sheet).toContainText("Фото чека");
  await expect(sheet.locator("img")).toHaveCount(1);
});

test("курсы ЦБ подтягиваются и пересчитывают общий баланс", async ({ page }) => {
  await page.unroute(CBR);
  await page.route(CBR, (route) =>
    route.fulfill({
      json: { Date: "2026-10-23T11:30:00+03:00", Valute: { USD: { CharCode: "USD", Nominal: 1, Value: 100 }, EUR: { CharCode: "EUR", Nominal: 1, Value: 110 } } }
    })
  );
  await startDemo(page);
  // Demo: 2 480 000 ₽ with the dollar at 95; 2 400 $ at 100 adds 12 000 ₽.
  await expect(carousel(page)).toContainText("2 492 000");
  await page.getByRole("tab", { name: "Профиль" }).click();
  await page.getByText("Настройки", { exact: true }).click();
  await page.getByText("Курсы валют", { exact: true }).click();
  await expect(page.getByText(/Официальные курсы ЦБ РФ на/)).toBeVisible();
});

/* ---------------- planner ---------------- */

async function openPlanner(page: Page) {
  await page.getByRole("tab", { name: "Дела" }).click();
  // the first visit explains the method
  await page.getByRole("button", { name: "Начать" }).click();
  await expect(page.getByRole("dialog", { name: "Как вести дела" })).toHaveCount(0);
}

test("дело одной строкой: дата, время и список распознаются и сохраняются", async ({ page }) => {
  await startDemo(page);
  await openPlanner(page);
  await page.getByRole("button", { name: "Новое дело" }).click();
  const sheet = page.getByRole("dialog", { name: "Новое дело" });
  await page.keyboard.type("Позвонить в банк завтра в 10:30 #работа");
  await expect(sheet).toContainText("Завтра");
  await expect(sheet).toContainText("10:30");
  await expect(sheet).toContainText("Работа");
  await expect(sheet).toContainText("«Позвонить в банк»");
  await page.keyboard.press("Enter");
  await expect(sheet).toContainText("Добавлено");
  await sheet.getByRole("button", { name: "Готово" }).click();

  await page.reload();
  await page.getByRole("tab", { name: "Дела" }).click();
  await page.getByRole("tab", { name: "Списки" }).click();
  await page.getByRole("button", { name: /^Скоро/ }).click();
  const row = page.getByRole("button", { name: /Позвонить в банк/ });
  await expect(row).toBeVisible();
  await expect(row).toContainText("10:30");
  await expect(row).toContainText("Работа");
});

test("главное дня: отметка двигает прогресс на главной", async ({ page }) => {
  // The recurring demo task is also due on the 27th.
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await startDemo(page);
  await expect(page.getByText("Сделано 1 из 5")).toBeVisible();
  await openPlanner(page);
  await page.getByRole("checkbox", { name: "Сделано: Позвонить маме" }).click();
  await expect(page.getByRole("checkbox", { name: "Вернуть: Позвонить маме" })).toBeVisible();
  await page.getByRole("tab", { name: "Главная" }).click();
  await expect(page.getByText("Сделано 2 из 5")).toBeVisible();
});

test("план на день: дело из входящих попадает на сегодня", async ({ page }) => {
  await startDemo(page);
  await openPlanner(page);
  await page.getByRole("button", { name: /Во входящих/ }).click();
  const sheet = page.getByRole("dialog", { name: "План на день" });
  await expect(sheet).toContainText("Входящие");
  await sheet.locator(".panel", { hasText: "Посмотреть курс по Python" }).getByRole("button", { name: "Сегодня" }).click();
  await sheet.getByRole("button", { name: "Дальше" }).click();
  await expect(sheet).toContainText("Главное на сегодня");
  await sheet.getByRole("button", { name: "Готово" }).click();
  await expect(sheet).toContainText("План на день готов");
  await sheet.getByRole("button", { name: "Начать день" }).click();
  await expect(page.getByRole("button", { name: /Посмотреть курс по Python/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Во входящих 1 дело/ })).toBeVisible();
});

test("пункты заметки превращаются в дела", async ({ page }) => {
  await startDemo(page);
  await openPlanner(page);
  await page.getByRole("tab", { name: "Заметки" }).click();
  await page.getByRole("button", { name: /Покупки к выходным/ }).click();
  await page.getByRole("button", { name: "Сделать делами: 3" }).click();
  await page.getByRole("dialog", { name: "Куда добавить дела" }).getByText("Дом", { exact: true }).click();
  await expect(page.getByText("3 дела созданы")).toBeVisible();
  await page.getByRole("button", { name: "Назад" }).click();
  await page.getByRole("tab", { name: "Списки" }).click();
  await page.getByRole("button", { name: /^Дом/ }).click();
  await expect(page.getByRole("button", { name: /Корм для кота/ })).toBeVisible();
});

test("заметка с оформлением и фото: сохраняется после перезапуска, фото не удаляется при очистке", async ({ page }) => {
  await startDemo(page);
  await openPlanner(page);
  await page.getByRole("tab", { name: "Заметки" }).click();
  await page.getByRole("button", { name: "Новая заметка" }).first().click();
  await page.getByPlaceholder("Заголовок").fill("Поездка");
  const ed = page.getByRole("textbox", { name: "Текст заметки" });
  await ed.click();
  await page.keyboard.type("Важный пункт");
  await page.keyboard.press("Shift+Home");
  await page.getByRole("button", { name: "Жирный" }).click();
  // Collapse the selection before inserting the image. End can leave the
  // text selected on macOS, so the image would replace it.
  await page.keyboard.press("ArrowRight");
  // 1×1 png
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.setInputFiles('input[type=file][accept="image/*"]', { name: "a.png", mimeType: "image/png", buffer: png });
  await expect(ed.locator("figure img")).toHaveCount(1);
  await page.waitForTimeout(700);
  await page.reload();
  await page.waitForTimeout(500);
  await page.getByRole("tab", { name: "Дела" }).click();
  await page.getByRole("tab", { name: "Заметки" }).click();
  await page.getByRole("button", { name: /Поездка/ }).click();
  await expect(page.getByRole("textbox", { name: "Текст заметки" }).locator("b, strong")).toHaveText("Важный пункт");
  await expect(page.getByRole("textbox", { name: "Текст заметки" }).locator("figure img")).toHaveCount(1);
  // the picture itself loads from the photo store
  await expect.poll(() => page.locator("figure img").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
});

test("сон: запись ночи считает длительность через полночь и сохраняется после перезапуска", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("tab", { name: "Профиль" }).click();
  await page.locator('.app-canvas > [aria-hidden="false"]').getByText("Сон", { exact: true }).first().click();
  await page.getByRole("button", { name: "Записать эту ночь" }).click();
  const sheet = page.getByRole("dialog", { name: "Как вы спали?" });
  await sheet.getByLabel("Лёг").fill("23:30");
  await sheet.getByLabel("Встал").fill("06:45");
  await expect(sheet.getByText("7 ч 15 мин")).toBeVisible();
  await sheet.getByRole("radiogroup", { name: "Настроение" }).getByRole("radio", { name: "4" }).click();
  await sheet.getByRole("button", { name: "Готово" }).click();
  await expect(page.getByText("23:30 → 06:45")).toBeVisible();
  await page.waitForTimeout(700);
  await page.reload();
  await page.waitForTimeout(500);
  await page.getByRole("tab", { name: "Профиль" }).click();
  await page.locator('.app-canvas > [aria-hidden="false"]').getByText("Сон", { exact: true }).first().click();
  // the profile tile shows a weekly mean that depends on the date; the night itself must be there
  await expect(page.getByText("23:30 → 06:45")).toBeVisible();
});

test("1 января: аванс отделён от дохода месяца, график доступен за декабрь", async ({ page }) => {
  // Local time before the first transaction of the day in the demo ledger.
  await startDemo(page, "2027-01-01T00:38:00");
  await expect(page.getByLabel("Капитал за месяц")).toHaveCount(0);
  await page.getByRole("button", { name: "Все доходы", exact: true }).click();
  const summary = page.getByRole("dialog", { name: "Доходы месяца" }).locator(".income-summary");
  await expect(summary).toContainText(/Получено за месяц\s*0\s*₽/);
  await expect(summary).toContainText(/Получено заранее\s*20\s*000/);
  await expect(summary.locator(".income-progress")).toContainText(/Осталось\s*40\s*000\s*₽/);
  await page.keyboard.press("Escape");
  await openMoney(page, "Аналитика");
  await expect(page.getByRole("button", { name: "Период: Январь" })).toHaveText("1 января");
  await page.getByRole("tab", { name: "Тренды" }).first().click();
  await expect(page.getByText("Доли по счетам")).toBeVisible();
  await expect(page.getByText("Макс. просадка")).toHaveCount(0);
  await page.getByRole("button", { name: "Предыдущий период" }).click();
  await expect(page.getByText("Макс. просадка")).toBeVisible();
});

test("капитал: пик, минимум и просадка на вкладке «Тренды»; подписка открывается карточкой с историей", async ({ page }) => {
  await startDemo(page, MID_MONTH);
  await openMoney(page, "Аналитика");
  await page.getByRole("tab", { name: "Тренды" }).first().click();
  await expect(page.getByText("Макс. просадка")).toBeVisible();
  await expect(page.getByText("Доли по счетам")).toBeVisible();
  await page.getByRole("tab", { name: "Профиль" }).click();
  await page.locator('.app-canvas > [aria-hidden="false"]').getByText("Подписки", { exact: true }).first().click();
  await page.getByText("Облачное хранилище").first().click();
  const card = page.getByRole("dialog", { name: "Подписка" });
  await expect(card.getByText("Потрачено всего")).toBeVisible();
  await expect(card.getByRole("progressbar")).toBeVisible();
  await expect(card.getByText("История платежей")).toBeVisible();
});

test("калькулятор в сумме: 1200 + 350 записывается как 1 550", async ({ page }) => {
  await startDemo(page);
  await createNew(page, "Расход");
  await page.keyboard.type("1200+350");
  const sheet = page.getByRole("dialog", { name: "Новая операция" });
  await expect(sheet).toContainText("1 200 + 350 =");
  await sheet.locator('button[aria-pressed="false"]', { hasText: /^Продукты$/ }).click();
  await expect(sheet.getByRole("button", { name: /Добавить расход/ })).toContainText("1 550");
  await sheet.getByRole("button", { name: /Добавить расход/ }).click();
  await expect(page.getByText("Расход добавлен")).toBeVisible();
  await openMoney(page, "Операции");
  await expect(page.locator('.app-canvas > [aria-hidden="false"] section').filter({ hasText: "Сегодня" }).first()).toContainText("1 550");
});

/* ---------------- speed without losing data ---------------- */

test("изменения подряд и сразу перезапуск: ничего не теряется", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("tab", { name: "Дела" }).click();
  await page.getByRole("button", { name: "Начать" }).click();
  // two changes well within the saving interval, then an immediate reload
  await page.getByRole("checkbox", { name: "Сделано: Позвонить маме" }).click();
  await page.getByRole("checkbox", { name: "Сделано: Записаться к стоматологу" }).click();
  await page.reload();
  await page.getByRole("tab", { name: "Дела" }).click();
  await expect(page.getByRole("checkbox", { name: "Вернуть: Позвонить маме" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Вернуть: Записаться к стоматологу" })).toBeVisible();
});

test("скрытый экран догоняет изменения, сделанные на другой вкладке", async ({ page }) => {
  await startDemo(page);
  // the tab on view is the one layer not hidden from assistive tech
  const onView = page.locator('.app-canvas > [aria-hidden="false"]');
  await openMoney(page, "Операции");
  await expect(onView).toContainText("Всё время");
  await expect(onView).not.toContainText("4 321");
  // the list stays alive but out of sight while a new expense is added on the home tab
  await page.getByRole("tab", { name: "Главная" }).click();
  await createNew(page, "Расход");
  await page.keyboard.type("4321");
  await page.getByRole("dialog").locator('button[aria-pressed="false"]', { hasText: /^Продукты$/ }).click();
  await page.getByRole("button", { name: /Добавить расход/ }).click();
  await expect(page.getByText("Расход добавлен")).toBeVisible();
  await openMoney(page, "Операции");
  await expect(onView).toContainText("4 321");
});

/* ---------------- home layout ---------------- */

test("скрытый блок главной остаётся скрытым после перезапуска", async ({ page }) => {
  await startDemo(page);
  const onView = page.locator('.app-canvas > [aria-hidden="false"]');
  await expect(onView.getByText("Последние операции")).toBeVisible();
  await onView.getByRole("button", { name: "Настроить главную" }).click();
  await page.getByRole("dialog").getByRole("switch", { name: "Последние операции" }).click();
  await page.keyboard.press("Escape");
  await expect(onView.getByText("Последние операции")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: SAFE_CARD })).toBeVisible();
  await expect(onView.getByText("Последние операции")).toHaveCount(0);
});

test("двойное нажатие открывает одно окно, а не два", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("button", { name: "Создать" }).dblclick();
  await expect(page.getByRole("dialog")).toHaveCount(1);
});

/* ---------------- small phones and large text ---------------- */

test.describe("маленький экран", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("огромный шрифт: подписи в переключателях не обрезаются", async ({ page }) => {
    await startDemo(page, MID_MONTH);
    const onView = page.locator('.app-canvas > [aria-hidden="false"]');
    // labels that don't fit their button: cut short, spilling out, wrapped, or off the screen
    const cutLabels = () =>
      onView.locator('[role="tablist"] button').evaluateAll((buttons) =>
        buttons
          .filter((b) => {
            const box = b.getBoundingClientRect();
            if (!box.width) return false;
            const range = document.createRange();
            range.selectNodeContents(b);
            const text = range.getBoundingClientRect();
            return text.left < box.left - 0.5 || text.right > box.right + 0.5 || text.height > box.height + 0.5 || box.right > window.innerWidth + 0.5;
          })
          .map((b) => b.textContent)
      );
    await page.getByRole("tab", { name: "Профиль" }).click();
    await onView.getByText("Настройки", { exact: true }).click();
    await onView.getByRole("tab", { name: "Огромный" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-text", "xl");
    await expect.poll(cutLabels).toEqual([]);
    await openMoney(page, "Аналитика");
    await expect.poll(cutLabels).toEqual([]);
    await onView.getByRole("tab", { name: "Тренды" }).click();
    await expect(onView.getByRole("tab", { name: "Накопления" })).toBeVisible();
    await expect.poll(cutLabels).toEqual([]);
  });
});

test("язык: выбор на первом экране переводит приложение и запоминается", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Язык" }).click();
  await page.getByRole("radiogroup", { name: "Язык" }).getByRole("radio", { name: "English" }).click();
  // the app restarts in English, with dollars offered first
  await expect(page.getByRole("button", { name: "Start" })).toBeVisible();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("button", { name: "USD", exact: false }).first()).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("button", { name: "See an example" })).toBeVisible();
  await page.getByRole("button", { name: "See an example" }).click();
  await expect(page.getByRole("tab", { name: "Money" })).toBeVisible();
  // and back to Russian from the settings
  await page.getByRole("tab", { name: "Profile" }).click();
  await page.locator('.app-canvas > [aria-hidden="false"]').getByRole("button", { name: /^Settings|Alex/ }).first().click();
  await page.getByRole("button", { name: /Language/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Русский/ }).click();
  await expect(page.getByRole("tab", { name: "Деньги" })).toBeVisible();
});

/* ---------------- expected income in parts ---------------- */

test("доход по частям: «получил часть» двигает баланс и остаток ожидаемого", async ({ page }) => {
  await startDemo(page);
  const incomes = page.getByRole("region", { name: "Доходы месяца" });
  await expect(incomes).toContainText("20 000");
  await expect(incomes).toContainText("из 60 000");
  await incomes.getByRole("button", { name: "Получил часть" }).click();
  const sheet = page.getByRole("dialog", { name: "Получил часть" });
  await sheet.getByRole("textbox").first().fill("15000");
  await sheet.getByRole("button", { name: "Готово" }).click();
  await expect(page.getByText("Часть записана")).toBeVisible();
  await expect(incomes).toContainText("35 000");
  await expect(carousel(page)).toContainText("2 495 000");
  // the forecast now waits only for what is left
  await page.getByRole("button", { name: "Все доходы" }).click();
  await expect(page.getByRole("dialog", { name: "Доходы месяца" })).toContainText("Осталось 25 000");
});

test("долги: займы одного человека собраны вместе, возврат части уменьшает остаток", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("tab", { name: "Профиль" }).click();
  const onView = page.locator('.app-canvas > [aria-hidden="false"]');
  await onView.getByText("Долги", { exact: true }).first().click();
  const andrey = onView.getByRole("button", { name: /^Андрей/ });
  await expect(andrey).toHaveCount(1);
  await expect(andrey).toContainText("2 долга");
  await andrey.click();
  await expect(onView).toContainText("История");
  await onView.getByRole("button", { name: "Вернул часть" }).first().click();
  const sheet = page.getByRole("dialog", { name: "Возврат долга" });
  await sheet.getByRole("textbox").first().fill("10000");
  await expect(sheet).toContainText("Распределится по займам");
  await sheet.getByRole("button", { name: "Готово" }).click();
  await expect(page.getByText("Платёж записан")).toBeVisible();
  await expect(onView).toContainText("вернули 26 000");
});

/* ---------------- forecast horizons ---------------- */

test("прогноз: горизонты 7/30/90 дней и год, касание графика показывает баланс на день", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("button", { name: "Прогноз на конец месяца" }).click();
  const sheet = page.getByRole("dialog", { name: "Прогноз на конец месяца" });
  const total = async () => (await sheet.getByText(/^Итого к концу/).locator("..").textContent()) ?? "";
  const month = await total();
  expect(month).toContain("Итого к концу месяца");
  await sheet.getByRole("button", { name: "90 дней" }).click();
  await expect(sheet.getByText("Итого к концу периода")).toBeVisible();
  const d90 = await total();
  expect(d90).not.toEqual(month);
  await sheet.getByRole("button", { name: "Год" }).click();
  await expect(sheet.getByText("Итого к концу периода")).toBeVisible();
  // touching the chart picks a day and shows the balance with what moves it
  await sheet.getByRole("button", { name: "30 дней" }).click();
  const chart = sheet.getByRole("img", { name: "Капитал до конца периода" });
  const box = (await chart.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height / 2);
  await expect(sheet.getByText("ожидаемый баланс на конец дня")).toBeVisible();
  await expect(sheet.getByText("Обычные траты").first()).toBeVisible();
});

/* ---------------- what if, and the month's change ---------------- */

test("цель: «а если откладывать больше» показывает новую дату и не меняет данные; на главной — изменение капитала", async ({ page }) => {
  await startDemo(page, MID_MONTH);
  await expect(page.getByLabel("Капитал за месяц")).toContainText("за этот месяц");
  await page.getByRole("tab", { name: "Профиль" }).click();
  const onView = page.locator('.app-canvas > [aria-hidden="false"]');
  await onView.getByText("Цели", { exact: true }).first().click();
  await onView.getByRole("button", { name: /Открыть цель/ }).click();
  const panel = onView.getByRole("region", { name: "А если откладывать больше?" });
  await panel.getByRole("button", { name: "А если откладывать больше?" }).click();
  await expect(panel).toContainText("Сейчас вы откладываете");
  const remainingRow = onView.getByText("Осталось накопить", { exact: true }).locator("../..");
  const remainingBefore = (await remainingRow.textContent()) ?? "";
  expect(remainingBefore).toMatch(/\d/);
  const before = await panel.textContent();
  await panel.getByRole("button", { name: /^\+/ }).last().click();
  await expect(panel).toContainText("раньше, чем при текущем темпе");
  expect(await panel.textContent()).not.toEqual(before);
  // nothing was saved: the goal still shows the same amount
  await expect(remainingRow).toHaveText(remainingBefore);
});

/* ---------------- a salary that comes in pieces ---------------- */

test("зарплата кусками: выплаты с названиями и датами, приблизительно и каждый месяц, приход на карту и наличные, правка и удаление", async ({ page }) => {
  test.setTimeout(120_000);
  await startDemo(page, MID_MONTH);
  const ym = MID_MONTH.slice(0, 7);
  await page.getByRole("button", { name: "Создать" }).click();
  await page.getByRole("dialog",{name:"Создать"}).getByRole("button",{name:"Ещё",exact:true}).click();
  await page.getByRole("dialog", { name: "Создать" }).getByRole("button", { name: "Ожидаемый доход" }).click();
  const sheet = page.getByRole("dialog", { name: "Запланировать" });
  await sheet.getByPlaceholder("Например, премия").fill("Зарплата");
  await sheet.getByPlaceholder("0").first().fill("26000");
  await sheet.getByRole("button", { name: "Разбить на выплаты по датам" }).click();
  await sheet.getByLabel("Название выплаты 1").fill("Зарплата");
  await sheet.getByLabel("Дата выплаты 1").fill(`${ym}-08`);
  await sheet.getByLabel("Название выплаты 2").fill("Вторая часть");
  await sheet.getByLabel("Дата выплаты 2").fill(`${ym}-16`);
  await sheet.getByLabel("Сумма выплаты 2").fill("26000");
  await sheet.getByRole("button", { name: "Ещё выплата" }).click();
  await sheet.getByLabel("Название выплаты 3").fill("Аванс");
  await sheet.getByLabel("Дата выплаты 3").fill(`${ym}-18`);
  await sheet.getByLabel("Сумма выплаты 3").fill("18000");
  await expect(sheet).toContainText("70 000");
  await sheet.getByRole("switch", { name: "Приблизительная сумма" }).click();
  await sheet.getByRole("switch", { name: "Каждый месяц" }).click();
  await sheet.getByRole("button", { name: "Готово" }).click();
  await expect(page.getByText("Добавлено в план")).toBeVisible();

  const incomes = page.getByRole("region", { name: "Доходы месяца" });
  await expect(incomes).toContainText("≈");
  await page.getByRole("button", { name: "Все доходы" }).click();
  const all = page.getByRole("dialog", { name: "Доходы месяца" });
  const salary = all.locator("section.panel", { hasText: "Вторая часть" });
  await expect(salary).toContainText("приблизительно");
  await expect(salary).toContainText("каждый месяц");
  await expect(salary).toContainText("Аванс");

  // the advance came early, 388 on the card and 4 000 in cash
  await salary.getByRole("button", { name: "Получил часть" }).click();
  const receive = page.getByRole("dialog", { name: "Получил часть" });
  await receive.getByRole("radiogroup", { name: "Какая выплата" }).getByRole("button", { name: /Аванс/ }).click();
  await receive.getByLabel("Сумма прихода 1").fill("388");
  await receive.getByRole("button", { name: /Разделить по счетам/ }).click();
  await receive.getByLabel("Сумма прихода 2").fill("4000");
  await receive.getByRole("radiogroup", { name: "Куда пришли деньги 2" }).getByRole("button", { name: "Наличные" }).click();
  await expect(receive).toContainText("+4 388");
  await receive.getByRole("button", { name: "Готово" }).click();
  await expect(page.getByText("Часть записана")).toBeVisible();
  await expect(salary).toContainText("пришло 4 388");
  await expect(salary).toContainText("Наличные");
  await expect(salary).toContainText("Основная карта");

  // edit: the advance turned out bigger — total becomes 71 000
  await salary.getByRole("button", { name: "Изменить «Зарплата»" }).click();
  const edit = page.getByRole("dialog", { name: "План" });
  await edit.getByLabel("Сумма выплаты 3").fill("19000");
  await edit.getByRole("button", { name: "Готово" }).click();
  await expect(salary).toContainText("71 000");

  // delete only this month: the card is gone, money received stays
  await salary.getByRole("button", { name: "Удалить «Зарплата»" }).click();
  await page.getByRole("dialog").getByText("Только этот месяц").click();
  await expect(page.getByText("Этот месяц пропущен")).toBeVisible();
  await expect(all.locator("section.panel", { hasText: "Вторая часть" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // an unexpected 8 000 counted against the other expected income
  await page.getByRole("button", { name: "Создать" }).click();
  await page.getByRole("dialog", { name: "Создать" }).getByRole("button", { name: "Доход", exact: true }).click();
  await page.keyboard.type("8000");
  await page.getByRole("dialog").locator('button[aria-pressed="false"]', { hasText: /^Зарплата$/ }).first().click();
  await page.getByRole("radiogroup", { name: "Зачесть в ожидаемый доход" }).getByRole("button", { name: /Фриланс/ }).click();
  await page.getByRole("button", { name: /Добавить доход/ }).click();
  await expect(page.getByText("Доход добавлен")).toBeVisible();
  await page.getByRole("button", { name: "Все доходы" }).click();
  await expect(page.getByRole("dialog", { name: "Доходы месяца" }).locator("section.panel", { hasText: "Фриланс" })).toContainText("Получено 28 000");
});

test.describe("компьютер", () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });
  test("боковая панель вместо нижней капсулы, разделы переключаются, окно создания по центру", async ({ page }) => {
    await startDemo(page);
    const rail = page.locator("aside.desk-rail");
    await expect(rail).toBeVisible();
    await expect(page.locator("nav.desk-hide")).toBeHidden();
    // the content sits right of the rail
    const box = await page.locator(".app-main").boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(240);
    await rail.getByRole("tab", { name: "Дела" }).click();
    await expect(page.getByRole("button", { name: "Начать" })).toBeVisible();
    await page.getByRole("button", { name: "Начать" }).click();
    await rail.getByRole("button", { name: "Создать" }).click();
    const dlg = page.getByRole("dialog", { name: "Создать" });
    await expect(dlg).toBeVisible();
    const d = await dlg.boundingBox();
    expect(d!.width).toBeLessThanOrEqual(580);
  });
});

test("полная копия переносит заметку с фото в чистый профиль и отклоняет повреждённый файл", async ({ page, browser, baseURL }) => {
  test.setTimeout(75_000);
  await startDemo(page);
  await openPlanner(page);
  await page.getByRole("tab", { name: "Заметки" }).click();
  await page.getByRole("button", { name: "Новая заметка" }).first().click();
  await page.getByPlaceholder("Заголовок").fill("Фото для переноса");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.setInputFiles('input[type=file][accept="image/*"]', { name: "photo.png", mimeType: "image/png", buffer: png });
  await expect(page.locator("figure img")).toHaveCount(1);

  const openData = async (target: Page) => {
    await target.getByRole("tab", { name: "Профиль" }).click();
    const view = target.locator('.app-canvas > [aria-hidden="false"]');
    await view.getByRole("button", { name: "Настройки", exact: true }).click();
    await view.getByRole("button", { name: "Резервные копии и данные" }).click();
  };

  await openData(page);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: /Сохранить копию в Файлы/ }).click();
  const download = await downloading;
  const stream = await download.createReadStream();
  if (!stream) throw new Error("Backup download unavailable");
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  const buffer = Buffer.concat(chunks);

  const clean = await browser.newContext({ baseURL, locale: "ru-RU", viewport: { width: 402, height: 874 }, serviceWorkers: "block" });
  try {
    await clean.route(CBR, (route) => route.abort());
    const target = await clean.newPage();
    await startDemo(target);
    await openData(target);
    const importInput = target.locator('input[type=file][accept="application/json,.json"]');
    const broken = JSON.parse(buffer.toString());
    broken.photos = [];
    await importInput.setInputFiles({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(broken)) });
    await expect(target.getByText("Резервная копия повреждена или имеет неподдерживаемый формат", { exact: true })).toBeVisible();
    await importInput.setInputFiles({ name: download.suggestedFilename(), mimeType: "application/json", buffer });
    const dialog = target.getByRole("dialog", { name: /Заменить данные/ });
    await expect(dialog).toContainText("Фото в файле: 1.");
    await dialog.getByRole("button", { name: "Заменить", exact: true }).click();
    await expect(target.getByText("Данные загружены", { exact: true })).toBeVisible();
    await target.reload();
    // the restored settings already say the planner intro was seen on the source device
    await target.getByRole("tab", { name: "Дела" }).click();
    await target.getByRole("tab", { name: "Заметки" }).click();
    await target.getByRole("button", { name: /Фото для переноса/ }).click();
    await expect.poll(() => target.locator("figure img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  } finally {
    await clean.close();
  }
});
