import { expect, test } from "@playwright/test";

test("Английский к поездке включается по желанию и сохраняет общий урок в цели и в делах", async ({ page }) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  const view = page.locator('.app-canvas > [aria-hidden="false"]');
  const course = view.getByRole("region", { name: "Английский к поездке" });
  await page.getByRole("tab", {name: "Профиль", exact:true}).click();
  await view.getByText("Цели", {exact:true}).first().click();
  await view.getByRole("button", { name: /Открыть цель/ }).click();
  await course.getByRole("button", { name: "Добавить в дела" }).click();
  await expect(course).toContainText("Where is the gate");
  await expect(course).not.toContainText("Где выход на посадку");
  await course.getByRole("button", { name: "Показать перевод" }).click();
  await expect(course).toContainText("Где выход на посадку");
  await course.getByRole("button", { name: "Вспомнил" }).click();
  await expect(course).toContainText("Следующее занятие");
  await page.reload();
  await expect(page.locator(".nf-balance")).toContainText("2 480 000");
  await page.getByRole("tab", { name: "Дела", exact:true }).click();
  await page.getByRole("button", { name: "Начать", exact:true }).click();
  await expect(course).toContainText("Следующее занятие");
  await course.getByRole("button", { name: "Пауза" }).click();
  await expect(course).toHaveCount(0);
});
