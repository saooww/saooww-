import { expect, test } from "@playwright/test";

test.beforeEach(async ({page}) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
});

test("Начальный баланс сохраняет знак и копейки, неоднозначное значение блокирует сохранение", async ({ page }) => {
  await page.getByRole("button", { name: "Начать" }).click();
  await page.getByRole("button", { name: "Дальше" }).click();
  const field = page.getByLabel("Остаток: Карта");
  const save = page.getByRole("button", {name: "Готово"});
  for (const invalid of ["1,2.50", "1.000", "10.9999", "-", "90071992547409,92"]) {
    await field.fill(invalid);
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(save).toBeDisabled();
  }
  await field.fill("−1 500,50");
  await page.getByLabel("Остаток: Наличные").fill("1.000,25");
  await save.click();
  await expect(page.locator(".nf-balance")).toContainText("−500,25");
  await page.reload();
  await expect(page.locator(".nf-balance")).toContainText("−500,25");
});

for (const viaPlus of [false, true]) {
  test("Выбранный счёт сохраняется при выборе шаблона " + (viaPlus ? "через плюс" : "с главной"), async ({ page }) => {
    await page.getByRole("button", { name: "Посмотреть на примере" }).click();
    await page.locator(".nf-dots").getByRole("button", {name:"Наличные", exact:true}).click();
    if (viaPlus) await page.getByRole("button", { name: "Создать" }).click();
    const context = viaPlus ? page.getByRole("dialog",{name:"Создать"}) : page.locator(".nf-actions");
    await context.getByRole("button",{name:"Расход",exact:true}).click();
    const sheet = page.getByRole("dialog", { name: "Новая операция" });
    const payment = sheet.getByRole("button",{name:/^Оплата: Наличные/});
    await expect(payment).toBeVisible();
    await sheet.getByRole("button", {name:/^Кофе/}).click();
    await expect(payment).toBeVisible();
  });
}

test("Рублёвый шаблон не превращается в долларовый расход", async ({page})=>{
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  await page.locator(".nf-dots").getByRole("button",{name:"Валютный счёт"}).click();
  await page.locator(".nf-actions").getByRole("button",{name:"Расход"}).click();
  const sheet = page.getByRole("dialog",{name:"Новая операция"});
  await sheet.getByRole("button", {name:/^Кофе/}).click();
  await expect(sheet.getByRole("button",{name:/^Оплата: Валютный счёт/})).toBeVisible();
  await expect(sheet).toContainText("Другая валюта. Введите сумму в USD");
  await expect(sheet).not.toContainText(/290\s*\$/);
});

test("Кнопка смены знака работает без минуса на системной клавиатуре", async({page})=>{
  await page.getByRole("button",{name:"Начать"}).click();
  await page.getByRole("button",{name:"Дальше"}).click();
  const field=page.getByLabel("Остаток: Карта");
  await field.fill("1500");
  const sign=page.getByRole("button",{name:"Изменить знак: Карта"});
  await sign.click();
  await expect(field).toHaveValue("-1500");
  await sign.click();
  await expect(field).toHaveValue("1500");
});
