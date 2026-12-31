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
  const actor = await page.locator(".nf-view canvas").elementHandle();
  const tour = hero.getByRole("button", { name: /360°/ });
  await tour.click();
  const cinema = page.getByRole("dialog", {name: "Ardessa Industries"});
  await expect(cinema).toBeVisible();
  // The dialog owns the only live canvas, so fading the entire dialog would
  // also hide the tower during the change from the card to fullscreen.
  expect(await cinema.evaluate(el => el.getAnimations().some(animation =>
    animation.effect instanceof KeyframeEffect && animation.effect.getKeyframes().some(k => k.opacity != null)
  ))).toBe(false);
  expect(await actor!.evaluate(el => el === document.querySelector(".nf-cinema canvas"))).toBe(true);
  await expect(tour).toHaveAttribute("aria-pressed", "true");
  await expect(selected).toHaveText(title!);
  await expect(hero.locator(".nf-balance")).toHaveText(value!);
  await tour.click();
  await expect(cinema).toBeHidden();
  expect(await actor!.evaluate(el => el === document.querySelector(".nf-view canvas"))).toBe(true);
  await expect(selected).toHaveText(title!);
  await expect(hero.locator(".nf-balance")).toHaveText(value!);
  await hero.getByRole("button", { name: "Расход", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Новая операция" })).toContainText(title!);
});

test("быстрая смена направления сохраняет сцену и последний выбранный счёт", async ({ page }) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  const hero = page.locator(".nf-head");
  const scene = page.locator(".nf-view canvas");
  await expect(scene).toBeVisible();
  const original = await scene.elementHandle();
  const buttons = hero.locator(".nf-dots button");
  const target = await buttons.nth(2).getAttribute("aria-label");
  expect(target).toBeTruthy();
  for (const i of [1, 3, 0, 2]) {
    await buttons.nth(i).click();
    await page.waitForTimeout(80);
  }
  await expect(hero.locator(".nf-selection button").first()).toHaveText(target!);
  await hero.getByRole("button", { name: /360°/ }).click();
  const tour = page.getByRole("dialog", { name: "Ardessa Industries" });
  await expect(tour).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tour).toBeHidden();
  await expect(buttons.nth(2)).toHaveAttribute("aria-pressed", "true");
  expect(await original!.evaluate(el => el === document.querySelector(".nf-view canvas"))).toBe(true);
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

test("единая сцена, переход от категории к сумме в журнале и место для навигации", async ({page}) => {
  // The first day of a month can have no expense categories to open.
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  const scene = page.locator(".nf-stage canvas");
  const element = await scene.elementHandle();
  const on = page.locator('[data-root-tab][aria-hidden=false]');
  const tab = (name:string) => page.getByRole("tab",{name,exact:true}).click();
  await tab("Деньги");
  await tab("Аналитика");
  const first = on.locator(".nf-legend").first();
  await first.click();
  const drill = on.locator(".nf-drill");
  const name = await drill.locator("span").first().innerText();
  const total = await first.locator(".num").innerText();
  expect(total).toContain("₽");
  await drill.click();
  await expect(on.locator(".fin-filter-lane")).toContainText(name);
  await expect(on.locator(".fin-filter-lane").locator("..")).toContainText(total);
  await tab("Профиль");
  await expect(on.locator(".af-life-deck")).toBeVisible();
  expect(await element!.evaluate(el => el === document.querySelector(".nf-stage canvas"))).toBe(true);
  for (const width of [320,375,402]) {
    await page.setViewportSize({width,height:779});
    const area = await on.locator(".nf-scroll").boundingBox();
    const dock = await page.locator(".nf-nav").boundingBox();
    expect(area!.y + area!.height).toBeLessThanOrEqual(dock!.y + 1);
  }
  await on.getByText("Категории",{exact:true}).first().click();
  await on.getByRole("searchbox").fill("проду");
  // A matching frequent expense may also exist on the covered profile.
  const category = on.getByRole("button", {name:/^Продукты(?:\s|$)/});
  await expect(category.getByText("Продукты", {exact:true})).toBeVisible();
  await expect(category).toContainText(/операци/);
});

test("черновик выплат не скрывает сумму и дату расхода при смене типа плана", async ({page}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  await page.getByRole("dialog",{name:"Создать"}).getByRole("button",{name:"Ещё",exact:true}).click();
  await page.getByRole("dialog", { name: "Создать" }).getByRole("button", { name: "Ожидаемый доход" }).click();
  const sheet = page.getByRole("dialog", { name: "Запланировать" });
  await sheet.getByPlaceholder("Например, премия").fill("Премия");
  await sheet.getByPlaceholder("0").first().fill("15000");
  await sheet.getByRole("button", { name: "Разбить на выплаты по датам" }).click();
  const save = sheet.getByRole("button", { name: "Готово" });
  await expect(save).toBeDisabled();
  await sheet.getByRole("tab", {name: "Расход"}).click();
  await expect(sheet.getByLabel("Сумма", {exact:true})).toHaveValue("15000");
  await expect(sheet.getByLabel("Дата", {exact:true})).toHaveCount(1);
  await expect(save).toBeEnabled();
  await sheet.getByRole("tab", {name: "Поступление"}).click();
  await expect(sheet.getByLabel("Сумма выплаты 1")).toHaveValue("15000");
  await expect(save).toBeDisabled();
});

test("переключатель денег отделён от прокрутки, кнопка создания всегда по центру", async ({page}) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.goto("/");
  await page.getByRole("button", {name: "Посмотреть на примере"}).click();
  await page.getByRole("tab", {name: "Деньги", exact: true}).click();
  const on = page.locator('[data-root-tab][aria-hidden=false]');
  const area = on.locator(".nf-scroll");
  await expect(on.locator(".fin-mini-actions")).toBeVisible();
  for (const width of [320, 375, 402, 430]) {
    await page.setViewportSize({width, height: 747});
    await area.evaluate(el => {el.scrollTop = 265;});
    const rect = await area.boundingBox();
    const tabs = await on.getByRole("tablist", {name: "Деньги"}).boundingBox();
    const nav = await page.locator(".nf-nav").boundingBox();
    const add = await page.locator(".nf-nav .horizon-create").boundingBox();
    expect(tabs!.y + tabs!.height).toBeLessThanOrEqual(rect!.y + 1);
    expect(rect!.y + rect!.height).toBeLessThanOrEqual(nav!.y + 1);
    expect(Math.abs(add!.x + add!.width / 2 - width / 2)).toBeLessThan(1);
    expect(add!.width).toBeGreaterThanOrEqual(44);
  }
  await area.evaluate(el => {el.scrollTop = 0;});
  await on.locator(".fin-mini-actions").getByRole("button", {name:"Перевод"}).click();
  await expect(page.getByRole("dialog", {name:"Новая операция"})).toBeVisible();
});

test("быстрые касания цифр не оставляют подсветку на клавиатуре", async ({page}) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.goto("/");
  await page.getByRole("button", {name: "Посмотреть на примере"}).click();
  await page.locator(".nf-head").getByRole("button", {name:"Расход",exact:true}).click();
  const pad = page.getByRole("group", {name:"Клавиатура суммы"});
  for (const name of ["5","6","9"]) await pad.getByRole("button", {name,exact:true}).tap();
  const digits = pad.getByRole("button", {name:/^[0-9]$/});
  await expect(digits).toHaveCount(10);
  await expect.poll(() => digits.evaluateAll(keys =>
    new Set(keys.map(el => getComputedStyle(el).backgroundColor)).size
  )).toBe(1);
  expect(await digits.evaluateAll(keys => keys.every(el => !el.style.backgroundColor))).toBe(true);
});

test("свободный остаток в аналитике и в планах совпадает, прошлый период не показывает текущий прогноз", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  const on = page.locator('[data-root-tab][aria-hidden=false]');
  const tab = (name:string) => page.getByRole("tab",{name,exact:true}).click();
  await tab("Деньги");
  await tab("Аналитика");
  const cash = on.locator(".nf-cash-link");
  await expect(cash).toBeVisible();
  const normalize = (s:string) => s.replace(/\s/g,"");
  const value = normalize(await cash.locator(".num").first().innerText());
  expect(value).toContain("₽");
  await cash.click();
  const estimate = on.locator(".nf-studio .fin-money-display").last();
  await expect(estimate).toBeVisible();
  expect(normalize(await estimate.innerText())).toBe(value);
  await on.getByRole("button",{name:"Назад",exact:true}).last().click();
  await on.getByRole("button",{name:"Предыдущий период",exact:true}).click();
  await expect(cash).toHaveCount(0);
});

test("горизонтальный жест меняет счёт, отменённый жест оставляет его на месте", async ({ page }) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  const hero = page.locator(".nf-swipe");
  const rect = (await hero.boundingBox())!;
  const selected = hero.locator(".nf-dots [aria-pressed=true]");
  const second = await hero.locator(".nf-dots button").nth(1).getAttribute("aria-label");
  expect(second).toBeTruthy();
  const x = rect.x + rect.width * .88, y = rect.y + rect.height * .64;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 151, y, { steps: 6 });
  await page.mouse.up();
  await expect(selected).toHaveAttribute("aria-label", second!);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 9, y, { steps: 3 });
  await page.mouse.up();
  await expect(selected).toHaveAttribute("aria-label", second!);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("перевод показывает остатки обоих счетов без записи до подтверждения", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  const hero = page.locator(".nf-head");
  const balance = hero.locator(".nf-balance");
  const initial = await balance.innerText();
  await hero.getByRole("button", {name:"Перевод", exact:true}).click();
  const entry = page.getByRole("dialog", { name: "Новая операция" });
  for (const key of "510") await entry.getByRole("button", {name:key, exact:true}).click();
  const amounts = entry.locator(".optics-composer-well");
  await expect(amounts).toContainText(/183\s*840/);
  await expect(amounts).toContainText(/12\s*910/);
  await page.keyboard.press("Escape");
  await expect(entry).toHaveCount(0);
  await expect(balance).toHaveText(initial);
});
