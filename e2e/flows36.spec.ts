import { expect, test, type Page } from "@playwright/test";
import type { AppData } from "../src/store/types";

test.use({ timezoneId: "Europe/Moscow", locale: "ru-RU", reducedMotion: "reduce" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

// Compare actual persisted entries. A duplicate transfer or an accidental
// change to a future payment can leave the headline balance unchanged.
async function ledger(page: Page) {
  const raw = await page.evaluate(() => new Promise<string | undefined>((resolve, reject) => {
    const open = indexedDB.open("kapital");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const request = db.transaction("kv").objectStore("kv").get("kapital-v2");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
      db.close();
    };
  }));
  if (!raw) return;
  const { transactions, wallets, plans, recurring, goals, debts, budgets }: AppData = JSON.parse(raw).state;
  if (transactions.length) return { transactions, wallets, plans, recurring, goals, debts, budgets };
}

async function persisted(page: Page, count?: number) {
  await expect.poll(async () => {
    const n = (await ledger(page))?.transactions.length;
    return count === undefined ? !!n : n === count;
  }).toBe(true);
  return (await ledger(page))!;
}

async function reload(page: Page) {
  await page.reload();
  await expect(page.locator(".nf-daily")).toBeVisible();
  return persisted(page);
}

async function profile(page: Page, title: string) {
  await page.getByRole("tab", { name: "Профиль", exact: true }).click();
  await button(page, title).click();
  await expect(page.getByText(title, { exact: true }).last()).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.route(/cbr-xml-daily/, route => route.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await button(page, "Посмотреть на примере").click();
  await expect(page.locator(".nf-daily")).toBeVisible();
});

test("До зарплаты · перенос выплаты и календарь не меняют план и операции", async ({ page }) => {
  const before = await persisted(page);
  await profile(page, "До зарплаты");
  const area = page.locator(".pd36");
  const hero = area.locator(".pd36-hero");
  await expect(hero.locator(".pd36-figure")).toHaveText(/2\s*340\s*₽/);
  await expect(hero).toContainText(/До 25\s*ноя/);
  await expect(hero).toContainText(/На платежи\s*19\s*098/);
  const target = area.getByRole("combobox", { name: "До какой выплаты" });
  await expect(target.locator("option:checked")).toHaveText(/25\s*ноя.*Зарплата.*118\s*000/);
  const original = await hero.innerText();
  await area.locator(".pd36-week").getByRole("button", { name: /^14\s*ноя/ }).click();
  await expect(area.locator(".pd36-day")).toContainText(/Ольга.*8\s*000/);
  await button(page, "+14 дней").click();
  await expect(hero).toContainText(/До 9\s*дек/);
  await expect(hero).toContainText(/На платежи\s*70\s*537/);
  await expect(area.locator(".pd36-compare .pd36-row")).toHaveCount(2);
  await expect(target.locator("option:checked")).toHaveText(/25\s*ноя.*Зарплата/);
  await button(page, "Следующая неделя").click();
  await expect(area.locator(".pd36-day")).toContainText(/18\s*ноя.*Домашний интернет.*750/);
  await button(page, "В срок").click();
  await expect(hero).toHaveText(original, { useInnerText: true });
  await expect(area.locator(".pd36-compare")).toHaveCount(0);
  expect(await reload(page)).toEqual(before);
});

test("Распределить доход · проверка, две записи и полная отмена", async ({ page }) => {
  const before = await persisted(page);
  const income = before.transactions.find(t => t.recurringId === "r-advance" && t.date.startsWith("2026-11-10"))!;
  await profile(page, "Распределить доход");
  const area = page.locator(".alloc36");
  await area.getByRole("combobox", { name: "Поступление" }).selectOption(income.id);
  await expect(area.locator(".a36-cover")).toContainText(/72\s*000/);
  const reserve = area.getByRole("textbox", { name: "Резерв" });
  await reserve.fill("72001");
  await expect(area.getByRole("alert")).toContainText("превышает доступный остаток");
  await expect(button(page, "Проверить")).toBeDisabled();
  await area.getByRole("textbox", { name: "Платежи" }).fill("18000");
  await area.getByRole("combobox", { name: "Счёт для резерва" }).selectOption("w-savings");
  await reserve.fill("5000,25");
  await area.getByRole("combobox", { name: "Выберите цель" }).selectOption("g-japan");
  await area.getByRole("textbox", { name: "На цель" }).fill("3000");
  await button(page, "Проверить").click();
  await expect(area.locator(".a36-summary")).toHaveText([
    /Платежи.*18\s*000/, /Резерв.*Накопительный счёт.*5\s*000,25/,
    /На цель.*Отпуск в Японии.*3\s*000/, /На жизнь.*45\s*999,75/
  ]);
  await button(page, "Изменить").click();
  await expect(reserve).toHaveValue("5000,25");
  await button(page, "Проверить").click();
  expect(await ledger(page)).toEqual(before);
  await button(page, "Подтвердить").click();
  await expect(area.locator(".a36-cover")).toContainText("Доход распределён");
  await expect(button(page, "Подтвердить")).toHaveCount(0);
  const saved = await persisted(page, before.transactions.length + 2);
  const credited = saved.transactions.find(t => t.id === income.id);
  const transfer = saved.transactions.find(t => t.kind === "transfer" && t.amount === 500025);
  const goal = saved.transactions.find(t => t.kind === "goal" && t.amount === 300000);
  expect(transfer).toMatchObject({ walletId: "w-main", toWalletId: "w-savings" });
  expect(goal).toMatchObject({ walletId: "w-main", goalId: "g-japan", flow: "out" });
  expect(credited).toMatchObject({
    kind: "income", amount: 7200000,
    allocation36: { incomeId: income.id, payments: 1800000, reserveTxId: transfer!.id, goalTxId: goal!.id }
  });
  expect(saved.plans).toEqual(before.plans);
  await button(page, "Отменить").click();
  await expect(area.locator(".a36-cover")).toContainText("Можно распределить");
  expect(await persisted(page, before.transactions.length)).toEqual(before);
  expect(await reload(page)).toEqual(before);
});

const receipt = "Магнит\n10.11.2026 15:32\nМолоко 120,00\nИТОГО 1 234,56 ₽\nНДС 12,00";
async function pasteReceipt(page: Page) {
  await button(page, "Создать").click();
  await button(page, "Другие способы").click();
  await button(page, "Сканировать чек").click();
  const sheet = page.getByRole("dialog", { name: "Чек", exact: true });
  await sheet.getByRole("button", { name: "Вставить текст чека" }).click();
  await sheet.getByRole("textbox", { name: "Текст чека" }).fill(receipt);
  await sheet.getByRole("button", { name: "Заполнить по тексту" }).click();
  await expect(sheet.getByRole("textbox", { name: /Сумма/ })).toHaveValue("1234,56");
  await expect(sheet.getByRole("textbox", { name: "Магазин" })).toHaveValue("Магнит");
  await expect(sheet.getByLabel("Дата покупки")).toHaveValue("2026-11-10");
  await expect(sheet.getByRole("combobox", { name: "Категория" })).toHaveValue("c-groceries");
  await expect(sheet.getByRole("combobox", { name: "Счёт" })).toHaveValue("w-main");
  return sheet;
}

test("Чек · заполнение и отмена в форме расхода ничего не сохраняют", async ({ page }) => {
  const before = await persisted(page);
  await pasteReceipt(page);
  await button(page, "Проверить расход").click();
  const form = page.getByRole("dialog", { name: "Новая операция" });
  await expect(form.getByRole("button", { name: "Категория: Продукты" })).toBeVisible();
  await expect(form.getByRole("button", { name: "Подробности Вчера" })).toBeVisible();
  await expect(form.getByRole("button", { name: /Добавить расход.*1\s*234,56/ })).toBeVisible();
  expect(await ledger(page)).toEqual(before);
  await form.getByRole("button", { name: "Закрыть", exact: true }).click();
  await expect(form).toHaveCount(0);
  expect(await reload(page)).toEqual(before);
});

test("Чек · подтверждение создаёт один расход, повтор требует отдельного согласия", async ({ page }) => {
  const before = await persisted(page);
  await pasteReceipt(page);
  await button(page, "Проверить расход").click();
  const form = page.getByRole("dialog", { name: "Новая операция" });
  await form.getByRole("button", { name: /Добавить расход.*1\s*234,56/ }).click();
  await expect(form).toHaveCount(0);
  const saved = await persisted(page, before.transactions.length + 1);
  const added = saved.transactions.filter(t => t.note === "Магнит");
  expect(added).toHaveLength(1);
  expect(added[0]).toMatchObject({
    kind: "expense", walletId: "w-main", categoryId: "c-groceries", amount: 123456,
    date: expect.stringMatching(/^2026-11-10T/)
  });
  expect(JSON.stringify(saved)).not.toContain("Молоко 120,00");
  const duplicate = await pasteReceipt(page);
  await expect(button(page, "Проверить расход")).toBeDisabled();
  await duplicate.getByRole("checkbox", { name: "Это другая покупка" }).check();
  await expect(button(page, "Проверить расход")).toBeEnabled();
  await duplicate.getByRole("button", { name: "Отмена" }).click();
  expect(await reload(page)).toEqual(saved);
});

test("Обзор недели · текущая неделя, предыдущая и выбор периода без записи", async ({ page }) => {
  const before = await persisted(page);
  await profile(page, "Обзор недели");
  const area = page.locator(".wk36");
  const hero = area.locator(".wk36-hero");
  const select = area.getByRole("combobox", { name: "Выбрать неделю" });
  await expect(hero.locator(".wk36-date")).toHaveText(/9\s*ноя.*11\s*ноя/);
  await expect(hero.locator(".wk36-net")).toHaveText(/\+64\s*300\s*₽/);
  await expect(hero.locator(".wk36-split")).toHaveText(/Доходы\s*72\s*000.*Расходы\s*7\s*700/);
  const series = area.locator(".wk36-series");
  await expect(series).toHaveText([/9\s*ноя.*11\s*ноя.*7\s*700/, /2\s*ноя.*4\s*ноя.*7\s*830/]);
  await expect(area.locator(".wk36-delta")).toContainText(/Меньше на\s*130/);
  await expect(area.locator(".wk36-chart button:disabled")).toHaveCount(4);
  await area.getByRole("tab", { name: "Доходы" }).click();
  await area.getByRole("button", { name: /^10\s*ноя.*72\s*000/ }).click();
  await expect(series).toHaveText([/10\s*ноя.*72\s*000/, /3\s*ноя.*2\s*200/]);
  await button(page, "Все дни").click();
  const payment = area.locator('[data-week-action="payment"]');
  await expect(payment).toContainText(/Ольга.*14\s*ноя.*8\s*000/);
  await button(page, "Скрыть подсказки").click();
  await expect(payment).toHaveCount(0);
  await button(page, "Показать подсказки").click();
  await expect(payment).toBeVisible();
  const current = await select.inputValue();
  const summary = await hero.innerText();
  const next = button(page, "Следующая неделя");
  await expect(next).toBeDisabled();
  await button(page, "Предыдущая неделя").click();
  await expect(select).not.toHaveValue(current);
  await expect(hero.locator(".wk36-date")).toHaveText(/2\s*ноя.*8\s*ноя/);
  await expect(area.locator(".wk36-chart button:disabled")).toHaveCount(0);
  await expect(payment).toHaveCount(0);
  await expect(hero).not.toHaveText(summary, { useInnerText: true });
  const previous = await select.inputValue();
  await next.click();
  await expect(select).toHaveValue(current);
  await expect(hero).toHaveText(summary, { useInnerText: true });
  await select.selectOption(previous);
  await expect(hero).not.toHaveText(summary, { useInnerText: true });
  expect(await reload(page)).toEqual(before);
});

test("Доходы с главной · 70 тысяч при плане 52, отдельная сумма на следующий месяц", async ({ page }) => {
  const before = await persisted(page);
  const tile = page.locator(".ard-receipt");
  const calendar = page.getByRole("dialog", { name: "Доходы месяца" });
  const edit = page.getByRole("dialog", { name: "План", exact: true });
  const plan = calendar.locator("section.income-plan").first();
  const renameAmount = async (value: string) => {
    await plan.getByRole("button", {name:/Изменить/}).click();
    await edit.getByLabel("Сумма", {exact:true}).fill(value);
    await edit.getByRole("button", {name:"Готово"}).click();
  };
  await tile.locator(".income-lead").click();
  // Demo already includes 20 000 in November. Record another 50 000.
  await renameAmount("52000");
  await plan.getByRole("button", {name:"Получил часть"}).click();
  const receive = page.getByRole("dialog", { name:"Получил часть" });
  await receive.getByLabel("Сумма прихода 1").fill("50000");
  await expect(receive).toContainText(/Сверх плана поступит 18\s*000/);
  await receive.getByRole("button", {name:"Готово"}).click();
  await expect(plan).toContainText(/Получено 70\s*000/);
  const summary = calendar.locator(".income-summary");
  await expect(summary.locator(".income-amount")).toContainText(/70\s*000/);
  await expect(summary.locator(".income-extra")).toContainText(/18\s*000/);
  await expect(summary.locator(".income-progress")).toContainText(/52\s*000/);
  await calendar.getByRole("button",{name:"Готово"}).click();
  await expect(tile).toContainText(/70\s*000/);
  const after = await persisted(page,before.transactions.length + 1);
  await tile.getByRole("button",{name:"Следующий месяц"}).click();
  await expect(tile).toContainText("Декабрь");
  await tile.locator(".income-lead").click();
  await expect(calendar.locator(".income-month-nav")).toContainText("Декабрь");
  await renameAmount("91000");
  await expect(summary).toContainText(/91\s*000/);
  await calendar.getByRole("button",{name:"Готово"}).click();
  await expect(tile).toContainText(/91\s*000/);
  await tile.getByRole("button",{name:"Предыдущий месяц"}).click();
  await expect(tile).toContainText(/70\s*000/);
  await expect.poll(async () => (await ledger(page))?.plans.some(p => p.kind === "income" && p.amount === 9100000)).toBe(true);
  const data = await reload(page);
  expect(data.transactions).toEqual(after.transactions);
  expect(data.plans.some(p => p.kind === "income" && p.amount === 5200000 && p.status === "done")).toBe(true);
  await expect(tile).toContainText(/70\s*000/);
  await tile.getByRole("button",{name:"Следующий месяц"}).click();
  await expect(tile).toContainText(/91\s*000/);
});

test("Потоки дохода · движение между долями только в черновике", async ({ page }) => {
  const before = await persisted(page);
  await profile(page, "Распределить доход");
  const area = page.locator(".alloc36");
  const reserve = area.getByRole("textbox", { name: "Резерв" });
  const remaining = area.locator(".a36-live");
  const initial = await remaining.textContent();
  const input = await reserve.inputValue();
  await area.locator(".a36-outputs button").nth(1).click();
  const control = area.getByRole("slider", {name:"Резерв"});
  await control.press("Home");
  await expect(reserve).toHaveValue("0");
  await expect(remaining).not.toHaveText(initial!);
  await control.press("End");
  await expect(remaining).toHaveText(/^0\s*₽/);
  await control.press("ArrowLeft");
  await expect(remaining).not.toHaveText(/^0\s*₽/);
  await button(page,"Пересчитать").click();
  await expect(reserve).toHaveValue(input);
  await expect(remaining).toHaveText(initial!);
  expect(await ledger(page)).toEqual(before);
});

test("Аналитика · категория, знаки динамики и доля счёта", async ({ page }) => {
  const tab = (name:string) => page.getByRole("tab", {name,exact:true}).click();
  await tab("Деньги");
  await tab("Аналитика");
  await page.locator(".nf-legend").filter({hasText:"Такси"}).click();
  await expect(page.locator(".spend37-total")).toContainText(/Такси.*4\s*550/);
  const spend = page.locator(".spend37-line").getByRole("slider", {name:"Такси"});
  await spend.press("Home");
  await expect(spend).toHaveAttribute("aria-valuenow","1");
  await spend.press("ArrowRight");
  await expect(spend).toHaveAttribute("aria-valuenow","2");
  await tab("Итог");
  const graph = page.locator(".a36-plot .bar36");
  await graph.press("Home");
  await expect(graph.locator(".bar36-value")).toContainText(/\+7\s*670/);
  await graph.press("ArrowRight");
  await expect(graph.locator(".bar36-value")).toContainText(/[−-]/);
  await tab("Тренды");
  await page.locator(".a36-map-keys button").filter({hasText:"Брокерский счёт"}).click();
  await expect(page.locator(".a36-map-values")).toContainText(/Брокерский счёт.*635\s*250/);
});

test("Поступление с завтрашней датой не закрывает ожидаемый доход", async ({page}) => {
  const before = await persisted(page);
  await button(page,"Создать").click();
  await page.getByRole("dialog",{name:"Создать"}).getByRole("button",{name:"Доход",exact:true}).click();
  const form = page.getByRole("dialog",{name:"Новая операция"});
  await expect(form).toBeVisible();
  await page.keyboard.type("70000");
  await form.locator('button[aria-pressed="false"]',{hasText:/^Зарплата$/}).first().click();
  // Choose tomorrow before linking to check the save guard as well as the date picker.
  await form.getByRole("button",{name:/Подробности/}).click();
  const input = form.locator('input[type="datetime-local"]');
  await input.fill("2026-11-12T10:00");
  await button(page,"Готово").click();
  await form.getByRole("radiogroup",{name:"Зачесть в ожидаемый доход"}).getByRole("button",{name:/Фриланс/}).first().click();
  const save = form.getByRole("button",{name:/Добавить доход/});
  await save.click();
  await expect(input).toHaveAttribute("max","2026-11-11T23:59");
  await expect(form.getByRole("alert")).toContainText("Укажите дату не позднее сегодняшней");
  expect(await ledger(page)).toEqual(before);
  await button(page,"Сегодня").click();
  await expect(form.getByRole("alert")).toHaveCount(0);
  await button(page,"Готово").click();
  await save.click();
  await expect(form).toHaveCount(0);
  await expect(page.locator(".ard-receipt")).toContainText(/90\s*000/);
  const after = await persisted(page,before.transactions.length + 1);
  expect(after.transactions.find(t=>t.amount === 7000000 && t.planId && t.date.startsWith("2026-11-11"))).toBeTruthy();
});
