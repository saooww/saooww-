import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
});

test("Из счетов открываются пять финансовых разделов, из дел — сон", async ({ page }) => {
  await page.getByRole("tab", { name: "Деньги", exact: true }).click();
  const links = page.getByRole("navigation", { name: "Финансы" });
  const back = page.getByRole("button", { name: "Назад", exact: true });
  for (const [label, action] of [
    ["Бюджеты", "Новый бюджет"], ["Планы", "Запланировать"], ["Цели", "Новая цель"],
    ["Долги", "Новый долг"], ["Подписки", "Добавить"]
  ]) {
    await links.getByRole("button", { name: label, exact: true }).click();
    await expect(page.getByRole("button", { name: action, exact: true }).last()).toBeVisible();
    await back.click();
    await expect(back).toHaveCount(0);
  }
  await page.getByRole("tab", { name: "Дела", exact: true }).click();
  await page.getByRole("dialog", { name: "Как вести дела" }).getByRole("button", { name: "Начать" }).click();
  await page.getByRole("button", { name: "Сон", exact: true }).click();
  await expect(page.getByRole("button", { name: "Записать ночь", exact: true })).toBeVisible();
});

test("Аналитика на компьютере синхронизирует операции с категорией, периодом и счётом", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 874 });
  const rail = page.locator(".desk-rail");
  await rail.getByRole("tab", { name: "Деньги" }).click();
  expect(await rail.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole("tab", { name: "Аналитика" }).click();
  const expenses = page.getByRole("complementary", { name: "Последние операции" });
  const items = expenses.getByRole("button");
  await expect(items).toHaveCount(5);
  const legend = page.locator(".nf-analysis .nf-legend");
  await legend.filter({ hasText: "Такси" }).click();
  await expect(items.first()).toContainText("Такси");
  expect((await items.allInnerTexts()).every(name => name.includes("Такси"))).toBe(true);
  await legend.filter({ hasText: "Остальное" }).click();
  await expect(expenses).toContainText("Остальное");
  await expect(expenses).not.toContainText("Такси");
  await page.getByRole("button", { name: "Предыдущий период" }).click();
  await expect(expenses).toContainText("Все расходы");
  await expect(items.first()).toContainText("окт");
  await page.locator(".flow-wallet-filter").click();
  await page.getByRole("dialog").getByRole("button", { name: "Накопительный счёт" }).click();
  await expect(expenses).toHaveCount(0);
  await expect(page.locator(".nf-analysis")).toContainText("Нет расходов");
});
