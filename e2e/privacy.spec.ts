import { expect, test, type Page } from "@playwright/test";

// Include below-the-fold content and accessible names, even on retained tabs.
async function expectPrivate(page: Page) {
  const exposed = /\d\s*(?:₽|€|\$)|(?:8|20|25|40|60|96|180|450)[\s,]?000(?!\d)/;
  const body = page.locator("body");
  await expect(body).not.toContainText(exposed);
  expect(await body.ariaSnapshot()).not.toMatch(exposed);
  const labels = await page.locator("[aria-label], [aria-valuetext], [title]").evaluateAll((els) =>
    els.flatMap((el) => ["aria-label", "aria-valuetext", "title"].map((k) => el.getAttribute(k))).join("\n"));
  expect(labels).not.toMatch(exposed);
}

test.beforeEach(async ({ page }) => {
  // A debt due in three days, an open income with a partial payment and a savings goal.
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.route(/cbr-xml-daily\.ru/, (route) => route.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  await expect(page.getByRole("region", { name: "Доходы месяца" })).toContainText("из 60 000");
});

test("приватность на всей главной и в графике доходов, включая доступные имена", async ({ page }) => {
  const reminder = page.getByRole("button", { name: /срок возврата долга.*Ольга/ });
  await expect(reminder).toHaveAccessibleName(/8\s*000/);
  await page.getByRole("button", { name: "Скрыть баланс" }).click();
  await page.getByRole("button", { name: "Настроить главную" }).scrollIntoViewIfNeeded();
  await expect(reminder).toHaveAccessibleName(/Сумма скрыта/);
  await expectPrivate(page);

  await page.getByRole("button", { name: "Все доходы" }).click();
  const incomes = page.getByRole("dialog", { name: "Доходы месяца" });
  await expect(incomes).toContainText("Фриланс-проект");
  await expect(incomes).toContainText("Выплаты");
  await expectPrivate(page);
  await incomes.getByRole("button", { name: "Готово" }).click();

  await expect(incomes).toHaveCount(0);
  await page.getByRole("region", {name: "Доходы месяца"}).getByRole("button", { name: "Получил часть" }).click();
  const receive = page.getByRole("dialog", { name: "Получил часть" });
  await expect(receive.getByRole("textbox").first()).toHaveValue("");
  await expectPrivate(page);
  await receive.getByRole("button", { name: "Отмена" }).click();

  await page.getByRole("button", { name: "Показать баланс" }).click();
  await expect(reminder).toHaveAccessibleName(/8\s*000/);
  await expect(page.getByRole("region", { name: "Доходы месяца" })).toContainText("40 000");
});

test("приватность после перезапуска, в поиске, делах и превью заметок", async ({ page }) => {
  await page.getByRole("button", { name: "Скрыть баланс" }).click();
  await expect(page.getByRole("button", { name: "Показать баланс" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Показать баланс" })).toBeVisible();
  await expectPrivate(page);
  await page.getByRole("button", { name: "Поиск", exact: true }).click();
  const search = page.getByRole("dialog", { name: "Поиск" });
  const input = search.getByRole("textbox", { name: "Поиск" });
  await input.fill("на отпуск");
  await expect(search).toContainText(/Отложить .* на отпуск/);
  await expectPrivate(page);
  await input.fill("смета");
  await expect(search).toContainText("Япония: смета");
  await expectPrivate(page);
  await search.getByRole("button", { name: "Закрыть" }).click();

  await page.getByRole("tab", { name: "Дела" }).click();
  await page.getByRole("button", { name: "Начать" }).click();
  await expect(page.getByRole("dialog", { name: "Как вести дела" })).toHaveCount(0);
  await page.getByRole("tab", { name: "Заметки" }).click();
  await expect(page.getByText("Япония: смета", { exact: true })).toBeVisible();
  await expectPrivate(page);
  await page.getByRole("tab", { name: "Списки" }).click();
  await page.getByRole("button", { name: /^Финансы/ }).click();
  await expect(page.getByRole("checkbox", { name: /^Сделано: Отложить .* на отпуск/ })).toBeVisible();
  await expectPrivate(page);
});

test("приватность в деталях главной цели", async ({ page }) => {
  await page.getByRole("button", { name: "Скрыть баланс" }).click();
  await page.getByRole("button", { name: /Отпуск в Японии/ }).first().click();
  await expect(page.getByText("Осталось накопить", { exact: true })).toBeVisible();
  await expectPrivate(page);
});
