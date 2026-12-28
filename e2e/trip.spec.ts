import { expect, test } from "@playwright/test";

test("Подготовка к поездке сохраняет отметки и отдельный бюджет без изменения капитала", async ({ page }) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  const view = page.locator('.app-canvas > [aria-hidden="false"]');
  const trip = view.getByRole("region", { name: "Подготовка к поездке" });
  async function openGoal() {
    await page.getByRole("tab", { name: "Профиль", exact: true }).click();
    await view.getByText("Цели", { exact: true }).first().click();
    await view.getByRole("button", { name: /Открыть цель/ }).click();
  }
  await openGoal();
  await trip.getByRole("button", { name: "Подготовка к поездке" }).click();
  const documents = trip.getByRole("switch", { name: "Документы" });
  const passport = trip.getByRole("checkbox", { name: "Паспорт" });
  await documents.click();
  await passport.click();
  await documents.click();
  await expect(passport).toHaveCount(0);
  await trip.getByRole("switch", { name: "Бюджет на месте" }).click();
  await trip.getByLabel("На поездку").fill("1000,01");
  await trip.getByRole("combobox").selectOption("EUR");
  await trip.getByLabel("Дней", { exact: true }).fill("3");
  await trip.getByRole("button", { name: "Сохранить" }).click();
  await expect(trip).toContainText("333,33");
  await page.reload();
  await expect(page.locator(".nf-balance")).toContainText("2 480 000");
  await openGoal();
  await expect(trip).toContainText("333,33");
  await expect(trip).toContainText("EUR");
  await expect(documents).not.toBeChecked();
  await documents.click();
  await expect(passport).toBeChecked();
  await trip.getByRole("switch", { name: "Бронирования" }).click();
  await expect(trip.getByRole("button", { name: "Добавить заметку" })).toBeVisible();
});
