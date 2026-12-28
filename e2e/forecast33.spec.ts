import { expect, test } from "@playwright/test";

test("минимум на графике и сценарий задержки в планах совпадают с прогнозом", async ({ page }) => {
  await page.route(/cbr-xml-daily/, r=>r.abort());
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button", {name:"Посмотреть на примере"}).click();
  await page.locator(".nf-forecast").click();
  const forecast = page.getByRole("dialog",{name:"Прогноз на конец месяца"});
  await expect(forecast.locator(".flow-value")).toContainText("484 892");
  await expect(forecast.locator(".flow-pair").first()).toContainText("317 892");
  await forecast.getByRole("button",{name:/Минимум/}).click();
  await expect(forecast.getByText("ожидаемый баланс на конец дня")).toBeVisible();
  await forecast.getByRole("button",{name:"Календарь платежей"}).click();
  const view = page.locator(".app-canvas > [aria-hidden=false]");
  const delayed = view.getByRole("switch",{name:"Если доход задержится"});
  await expect(view.locator(".flow-main")).toContainText("484 892");
  await delayed.click();
  await expect(view.locator(".flow-main")).toContainText("317 892");
  await delayed.click();
  await expect(view.locator(".flow-main")).toContainText("484 892");
});
