import { expect, test } from "@playwright/test";

test("облёт сохраняет выбранный счёт, быстрый расход использует его", async ({ page }) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  const hero = page.locator(".nf-head");
  await expect(page.locator(".nf-view canvas")).toBeVisible();
  const button = hero.locator(".nf-dots button").nth(1);
  const title = await button.getAttribute("aria-label");
  expect(title).toBeTruthy();
  await button.click();
  const selected = hero.locator(".nf-selection button").first();
  await expect(selected).toHaveText(title!);
  const value = await hero.locator(".nf-balance").textContent();
  const tour = hero.getByRole("button", { name: /360°/ });
  await tour.click();
  await expect(tour).toHaveAttribute("aria-pressed", "true");
  await expect(selected).toHaveText(title!);
  await expect(hero.locator(".nf-balance")).toHaveText(value!);
  await tour.click();
  await hero.getByRole("button", { name: "Расход", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Новая операция" })).toContainText(title!);
});

test("при уменьшении движения обложка статична, счёт переключается без утечки суммы", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  const hero = page.locator(".nf-head");
  await expect(page.locator(".nf-view")).toHaveAttribute("data-mode", "frames");
  await expect(page.locator(".nf-view canvas")).toHaveCSS("opacity", "1");
  await expect(hero.locator(".nf-tour")).toHaveCount(0);
  await hero.getByRole("button", { name: "Скрыть баланс" }).click();
  await hero.locator(".nf-dots button").first().press("ArrowLeft");
  await expect(hero.locator(".nf-dots button").last()).toHaveAttribute("aria-pressed", "true");
  await expect(hero.locator(".nf-balance")).not.toContainText(/\d/);
  await expect(page.locator(".nf-summary")).not.toContainText(/\d+\s*₽/);
  await expect(page.locator(".nf-chart")).toHaveCount(0);
});

test("в аналитике у всех трёх сумм видны цифры и валюта на узком экране", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  await page.getByRole("tab", { name: "Деньги", exact: true }).click();
  await page.getByRole("tab", { name: "Аналитика", exact: true }).click();
  const tiles = page.locator('.app-canvas > [aria-hidden="false"] .fin-summary-tile')
    .filter({ has: page.getByText(/^(Доходы|Расходы|Итог)$/) });
  await expect(tiles).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 393, 402, 430, 768]) {
    await page.setViewportSize({ width, height: 852 });
    for (const tile of await tiles.all()) {
      const amount = tile.locator(":scope > div").nth(1);
      await expect(amount).toHaveText(/\d\s*₽$/);
      expect(await amount.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
    }
  }
});
