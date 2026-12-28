import { expect, test } from "@playwright/test";

test.use({ timezoneId: "Europe/Moscow" });

test("перенос ожидаемого дохода сохраняет уже полученную часть и не меняет счёт", async ({ page }) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  await expect(page.locator(".nf-balance")).toContainText("2 480 000");
  await page.getByRole("button", {name: "Все доходы", exact: true}).click();
  const incomes = page.getByRole("dialog", { name: "Доходы месяца" });
  await expect(incomes.locator(".income-summary")).toContainText("из 60 000");
  await incomes.getByRole("button", { name: "Изменить «Фриланс-проект»" }).click();
  const edit = page.getByRole("dialog", { name: "План", exact: true });
  await edit.getByLabel("Дата", { exact: true }).fill("2026-12-07");
  await edit.getByRole("button", { name: "Готово" }).click();
  await expect(incomes).toContainText("Ничего не запланировано");
  await incomes.getByRole("button", { name: "Следующий месяц" }).click();
  await expect(incomes.locator(".income-summary")).toContainText("из 120 000");
  await expect(incomes.locator(".income-summary")).toContainText("100 000");
  const project = incomes.locator("section.panel", { hasText: "Фриланс-проект" });
  await expect(project).toContainText("Осталось 40 000");
  await project.getByRole("button", { name: "Получил всё" }).click();
  const receive = page.getByRole("dialog", { name: "Получил часть" });
  await expect(receive.getByLabel("Сумма прихода 1")).toHaveValue("40000");
  await expect(receive.getByRole("button", {name: "Валютный счёт"})).toHaveCount(0);
  await receive.getByRole("button", { name: "Отмена" }).click();
  await incomes.getByRole("button", { name: "Готово" }).click();
  await expect(page.locator(".nf-balance")).toContainText("2 480 000");
});
