import { test, expect } from "@playwright/test";

test.use({timezoneId:"Europe/Moscow"});

test("Скоро с главной, ближайший долг, фильтр и создание дела на выбранный день",async({page})=>{
  await page.route(/cbr-xml-daily/,route=>route.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button",{name:"Посмотреть на примере"}).click();
  await page.getByRole("button",{name:/^Ближайшие 7 дней/}).click();
  const dates = page.locator(".agenda-strip");
  const filters = page.locator(".agenda-filters");
  await expect(dates.locator("button")).toHaveCount(7);
  await filters.getByRole("button",{name:"Деньги"}).click();
  const due = dates.getByRole("button",{name:/^14\s+ноября/});
  await due.click();
  await expect(due).toHaveAttribute("aria-pressed","true");
  await expect(page.getByRole("button",{name:/Вернуть долг.*Ольга/})).toBeVisible();
  await filters.getByRole("button",{name:"Дела"}).click();
  await expect(page.getByRole("button",{name:/Вернуть долг.*Ольга/})).toHaveCount(0);
  await expect(due).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:"Новое дело",exact:true}).click();
  const sheet = page.getByRole("dialog",{name:"Новое дело"});
  await page.keyboard.type("Сверить список гостей");
  await page.keyboard.press("Enter");
  await expect(sheet).toContainText("Добавлено");
  await sheet.getByRole("button",{name:"Готово"}).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Сверить список гостей",exact:true})).toBeVisible();
});
