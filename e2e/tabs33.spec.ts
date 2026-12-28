import { expect,test } from "@playwright/test";

test("аналитика показывает остаток категории и открывает её бюджет и журнал", async ({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.route(/cbr-xml-daily/, r=>r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button",{name:"Посмотреть на примере"}).click();
  await page.getByRole("tab",{name:"Деньги",exact:true}).click();
  await page.getByRole("tab",{name:"Аналитика",exact:true}).click();
  await page.locator(".nf-analysis .nf-legend").filter({hasText:"Такси"}).click();
  const remaining = page.locator(".nf-analysis .fin33-remainder");
  await expect(remaining).toContainText("Осталось в бюджете");
  const amount = await remaining.locator(".num").innerText();
  await remaining.click();
  const taxi = page.locator('[data-budget-id="b-taxi"]');
  await expect(taxi).toContainText(amount);
  await taxi.getByRole("button",{name:"Операции"}).click();
  await expect(page.locator(".fin-filter-lane")).toContainText("Такси");
  await expect(page.locator(".fin33-ledger")).toContainText(amount);
  await page.locator(".fin-filter-lane").getByRole("button",{name:"Этот месяц"}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Прошлая неделя"}).click();
  await expect(page.locator(".fin-filter-lane")).toContainText(/2\s*ноя.*8\s*ноя/);
  await expect(page.locator(".fin33-ledger .flow-meter")).toHaveCount(0);
});
