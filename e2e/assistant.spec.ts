import { expect, test, type Page } from "@playwright/test";

test.use({ timezoneId: "Europe/Moscow" });
test.beforeEach(async ({ page }) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
});

async function ask(page: Page, question: string) {
  const field = page.getByRole("textbox", { name: "Вопрос" });
  await field.fill(question);
  await field.press("Enter");
}

test("Помощник даёт тот же остаток, что и главная, и открывает расчёт дня", async ({ page }) => {
  await expect(page.locator(".nf-daily .horizon-value")).toContainText("2 340");
  await page.getByRole("button", { name: "Спросить Ardessa" }).click();
  await ask(page, "Сколько можно потратить сегодня?");
  const reply = page.locator(".aux-answer");
  await expect(reply).toContainText("2 340 ₽");
  await expect(reply).toContainText("4 820 ₽");
  await expect(reply).toContainText("2 480 ₽");
  await expect(reply).not.toContainText(/взнос|Отложить/);
  await reply.getByRole("button", { name: "Ваш день" }).click();
  await expect(page.getByRole("dialog", { name: "Ваш день" })).toContainText("2 340");
});

test("Помощник ограничивает категорию предыдущей календарной неделей", async ({ page }) => {
  await page.getByRole("button", { name: "Спросить Ardessa" }).click();
  await ask(page, "Какие расходы на кафе за прошлую неделю?");
  const reply = page.locator(".aux-answer").first();
  await expect(reply).toContainText("2 ноября – 8 ноября");
  await expect(reply).toContainText("Кафе и рестораны");
  await expect(reply).toContainText("3 операции");
  // Demo entries for 4, 5 and 7 November are 250, 240 and 400 ₽.
  await expect(reply).toContainText("890 ₽");
  await ask(page, "Какие расходы на мороженое за прошлую неделю?");
  await expect(page.locator(".aux-answer").nth(1)).toContainText("Пока я отвечаю");
});

test("Скрытые суммы не видны в вопросах и ответах помощника", async ({ page }) => {
  await page.getByRole("button", { name: "Скрыть баланс" }).click();
  await page.getByRole("button", { name: "Спросить Ardessa" }).click();
  await ask(page, "Сколько можно потратить сегодня из 1234 ₽?");
  await expect(page.locator(".aux-question")).not.toContainText("1234");
  await expect(page.locator(".personal-assistant")).toContainText("Суммы скрыты");
  await expect(page.locator(".aux-answer")).toHaveCount(0);
});
