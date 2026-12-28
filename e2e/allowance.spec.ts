import { expect, test } from "@playwright/test";

test.use({ timezoneId:"Europe/Moscow" });

test("дневной лимит поясняет доступные счета, проверяет задержку и сохраняет выбор карты", async ({page}) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button", {name:"Посмотреть на примере"}).click();
  await page.locator(".nf-dots").getByRole("button", {name:"Наличные",exact:true}).click();
  await page.locator(".nf-daily").click();
  const day = page.getByRole("dialog",{name:"Ваш день"});
  await expect(day.locator(".allowance-hero")).toContainText("2 340");
  const accounts = day.locator("details").filter({hasText:"На расходных счетах"}).first();
  await accounts.locator("summary").click();
  await expect(accounts.getByText("Наличные",{exact:true})).toBeVisible();
  await expect(accounts.getByText("Валютный счёт",{exact:true})).toBeVisible();
  await expect(accounts.getByText("Брокерский счёт",{exact:true})).toHaveCount(0);
  const delay = day.locator("details").filter({hasText:"Если поступления задержатся"});
  await delay.locator("summary").click();
  await expect(delay.getByText("Остаток на сегодня",{exact:true})).toBeVisible();
  await day.getByRole("button",{name:"Добавить расход"}).click();
  await expect(page.getByRole("dialog",{name:"Новая операция"}).getByRole("button",{name:/^Оплата: Наличные/})).toBeVisible();
});
