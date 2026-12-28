import { test, expect } from "@playwright/test";

test("планировщик сохраняет вид расписания и календаря, сон в итогах включается отдельно", async ({ page }) => {
  await page.route(/cbr-xml-daily\.ru/, route => route.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T09:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  const planner = page.getByRole("tab", { name: "Дела" });
  await planner.click();
  await page.getByRole("button", { name: "Начать", exact: true }).click();
  const schedule = page.getByRole("button", { name: /^Расписание/ });
  await expect(schedule).toHaveAttribute("aria-expanded", "false");
  await schedule.click();
  await page.getByRole("button", { name: "Показать месяц" }).click();
  await page.reload();
  await planner.click();
  await expect(schedule).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("button", { name: "Свернуть месяц" })).toBeVisible();
  await page.getByRole("tab", { name: "Неделя", exact: true }).click();
  await page.getByRole("button", { name: "Итоги недели", exact: true }).click();
  const review = page.getByRole("dialog", { name: "Итоги недели" });
  await expect(review).toContainText("Изменение на расходных счетах");
  const sleep = review.getByRole("switch", { name: "Сон в итогах недели" });
  await expect(sleep).not.toBeChecked();
  await sleep.click();
  await expect(sleep).toBeChecked();
  await expect(review.getByRole("button", { name: /^Дело на понедельник/ })).toBeVisible();
});
