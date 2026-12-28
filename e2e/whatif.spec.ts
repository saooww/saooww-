import { expect, test } from "@playwright/test";

test.use({ timezoneId: "Europe/Moscow" });

test.beforeEach(async ({ page }) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
});

test("пробная покупка не меняет лимит, прогноз, выбранный кошелёк и историю", async ({ page }) => {
  await page.locator(".nf-dots").getByRole("button", { name: "Наличные" }).click();
  const day = page.locator(".nf-daily");
  await expect(day).toHaveAttribute("aria-label", /2340 RUB/);
  const recent = page.locator(".nf-recent");
  await expect(recent).toContainText("Снятие наличных");
  const history = await recent.innerText();
  await day.click();
  const preview = page.getByRole("region", {name: "Если купить сейчас"});
  await preview.getByRole("button").click();
  const wallet = preview.getByRole("combobox");
  const amount = preview.getByRole("textbox", { name:"Сумма" });
  await expect(wallet).toHaveValue("w-cash");
  await amount.fill("1,2.50");
  await expect(amount).toHaveAttribute("aria-invalid", "true");
  await expect(preview.getByRole("table")).toHaveCount(0);
  await amount.fill("12 000");
  await expect(preview.getByRole("row").filter({hasText:"Остаток на сегодня"})).toContainText(/2\s*340\s*₽\s*−9\s*660\s*₽/);
  await expect(preview.getByRole("row").filter({hasText:"Минимум до поступления"})).toContainText(/378\s*056\s*₽/);
  await expect(preview.getByRole("row").filter({hasText:"К 30 ноября"})).toContainText(/484\s*892\s*₽\s*460\s*637\s*₽/);
  await amount.fill("500000");
  await expect(preview).toContainText(/денег не хватит 11/);
  await wallet.selectOption("w-usd");
  await expect(amount).toHaveValue("");
  await amount.fill("10");
  await expect(preview).toContainText("950 ₽");
  await expect(preview).toContainText("1 390 ₽");
  await wallet.selectOption("w-savings");
  await amount.fill("50000");
  await expect(preview).toContainText("Финансовая подушка");
  await page.keyboard.press("Escape");
  await expect(preview).toHaveCount(0);
  await expect(page.locator(".nf-dots").getByRole("button", { name:"Наличные" })).toHaveAttribute("aria-pressed","true");
  await expect(page.locator(".nf-balance")).toContainText("12 400");
  await expect(day).toHaveAttribute("aria-label", /2340 RUB/);
  await expect(page.locator(".nf-forecast")).toContainText("484 892");
  await expect(recent).toHaveText(history, {useInnerText:true});
});

test("в режиме скрытых сумм пробный расчёт недоступен", async ({ page }) => {
  await page.getByRole("button", { name:"Скрыть баланс" }).click();
  await page.locator(".nf-daily").click();
  await expect(page.getByRole("dialog", { name:"Ваш день" })).toBeVisible();
  await expect(page.getByRole("button", {name:"Если купить сейчас"})).toHaveCount(0);
});
