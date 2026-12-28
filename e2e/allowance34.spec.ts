import { expect, test } from "@playwright/test";

test.use({timezoneId:"Europe/Moscow"});
test("дневной ориентир, будущий платёж и переход из примерки в расход", async ({page})=>{
  await page.route(/cbr-xml-daily/, r=>r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button",{name:"Посмотреть на примере"}).click();
  await page.locator(".nf-dots").getByRole("button",{name:"Наличные",exact:true}).click();
  await page.locator(".nf-daily").click();
  const day = page.getByRole("dialog",{name:"Ваш день"});
  await day.getByRole("tab",{name:"По дням"}).click();
  await day.getByRole("button",{name:/^14\s+ноября/}).click();
  await expect(day.locator(".allowance-focus")).toContainText(/8\s*000/);
  await day.getByRole("tab",{name:"Расчёт"}).click();
  await expect(day.locator(".allowance-focus")).toContainText(/2\s*340/);
  await day.getByRole("tab",{name:"Сегодня"}).click();
  await day.getByRole("button",{name:"Если купить сейчас"}).click();
  await day.locator(".allowance-preset button").last().click();
  await expect(day.getByRole("textbox",{name:"Сумма"})).toHaveValue("2340");
  await day.getByRole("button",{name:"Открыть форму расхода"}).click();
  await expect(page.getByRole("dialog",{name:"Новая операция"}).getByRole("button",{name:/^Оплата: Наличные/})).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(day.locator(".allowance-hero")).toContainText("2 340");
});
