// Run after npm run build. A fresh, synthetic Playwright profile only.
// Capture the actual Vite production app with its own clock, renderer and CSS.
import { preview } from "vite";
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const dir = "nightfall-review";
await mkdir(dir, {recursive:true});
const server = await preview({ preview: { host: "127.0.0.1", port: 4191, strictPort:true } });
// This runner has no hardware GPU. Use the same camera as devices without
// WebGL. CI also checks normal WebGL startup in the separate orbit test.
const browser = await chromium.launch({args:["--disable-webgl"]});
const viewport = {width:402,height:874};
const context = await browser.newContext({
  viewport, deviceScaleFactor: 1, isMobile:true, hasTouch:true, locale:"ru-RU",
  serviceWorkers:"block", recordVideo:{dir, size:viewport}
});
await context.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
const page = await context.newPage();
page.setDefaultTimeout(9000);
const on = page.locator('[data-root-tab][aria-hidden=false]');
const tab = name => page.getByRole("tab",{name,exact:true}).click();
const click = name => on.getByText(name,{exact:true}).first().click();
const back = () => on.getByRole("button",{name:"Назад",exact:true}).last().click();
const hold = n => page.waitForTimeout(n);
async function shot(name) {
  await hold(1250);
  await page.screenshot({path:dir+"/"+name+".png"});
  console.log("Captured",name);
}
try {
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("http://127.0.0.1:4191/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  await page.locator(".nf-dots button").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.locator(".nf-view canvas").waitFor();
  await page.locator(".horizon-splash").waitFor({state:"detached"});
  console.log("Renderer",await page.locator(".nf-view").getAttribute("data-mode"));
  await hold(1200);
  await shot("01-home");
  const original = await page.locator(".nf-view canvas").elementHandle();
  await page.locator(".nf-dots button").nth(1).click();
  await hold(1950); await shot("01-street");
  await page.locator(".nf-tour").click();
  const cinema = page.locator(".nf-cinema[open]");
  await cinema.waitFor();
  await shot("01-theatre");
  await hold(7450); await shot("01-roof");
  await cinema.waitFor({state:"detached", timeout:26000});
  if (!await original.evaluate(e=>e===document.querySelector(".nf-view canvas"))) throw Error("Canvas changed during flight");
  await hold(640);
  await page.locator(".nf-dots button").first().click();
  await hold(3150);
  await tab("Деньги"); await shot("02-wallets");
  await tab("Операции"); await shot("03-ops");
  await tab("Аналитика"); await shot("04-analytics");
  await on.locator(".nf-legend").first().click(); await hold(760);
  await on.locator(".nf-drill").click(); await shot("05-drill");
  await tab("Дела"); await hold(650);
  const start = page.getByRole("button",{name:"Начать",exact:true});
  if (await start.isVisible()) await start.click();
  await shot("06-today");
  for (const [label,id] of [["Неделя","week"],["Списки","lists"],["Заметки","notes"]]) {
    await tab(label);
    if (id === "week") await on.locator(".af-life-week").waitFor();
    await shot("07-"+id);
  }
  await tab("Профиль"); await shot("08-profile");
  await tab("Главная"); await hold(1300);
  if (!await original.evaluate(el=>el === document.querySelector(".nf-view canvas"))) throw Error("City remounted");
  await page.getByRole("button",{name:"Создать",exact:true}).click();
  await shot("09-menu");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button",{name:"Расход",exact:true}).click();
  await hold(750);
  for (const key of "510") {
    await dialog.getByRole("button",{name:key,exact:true}).click();
    await hold(160);
  }
  await shot("10-expense");
  await tab("Доход"); await shot("11-income");
  await tab("Перевод"); await shot("12-transfer");
  await page.keyboard.press("Escape"); await hold(550);
  await page.getByRole("button",{name:"Создать",exact:true}).click();
  await dialog.getByRole("button",{name:"Ожидаемый доход",exact:true}).click();
  const plan = page.getByRole("dialog",{name:"Запланировать"});
  await plan.getByPlaceholder("Например, премия").fill("Премия");
  await plan.getByPlaceholder("0").first().fill("15000");
  await shot("12-expected");
  await page.keyboard.press("Escape"); await hold(550);
  await tab("Профиль"); await hold(750);
  for (const [label,id] of [["Цели","goals"],["Долги","debts"],["Бюджеты","budgets"],["Планы","plans"],["Подписки","recurring"],["Сон","sleep"],["Категории","categories"],["Настройки","settings"]]) {
    await click(label); await shot("13-"+id);
    if (id === "plans") {
      await on.getByText("Из чего складывается", {exact:true}).click();
      await on.getByRole("button",{name:"Только планы"}).click();
      await shot("14-after-plans");
    }
    if (id === "settings") {
      await on.getByRole("button",{name:"Внешний вид",exact:true}).click();
      await shot("14-appearance");
      await on.getByRole("button",{name:"Доступ",exact:true}).click();
      await shot("14-security");
    }
    await back(); await hold(550);
  }
  await click("Оформление");
  await click("Светлый");
  await back(); await hold(900);
  await on.locator(".nf-scroll").first().evaluate(node => { node.scrollTop = 0; });
  await shot("15-light-profile");
  await tab("Деньги"); await hold(450); await tab("Счета"); await shot("15-light-wallets");
  await tab("Аналитика"); await shot("15-light-analytics");
  await tab("Дела"); await shot("15-light-planner");
  await tab("Профиль"); await hold(600);
  await click("Оформление");
  await on.getByRole("tab",{name:"Огромный",exact:true}).click();
  await back(); await hold(550);
  await page.setViewportSize({width:375,height:812});
  await tab("Главная"); await shot("16-xl-home");
  await tab("Деньги"); await hold(450); await tab("Аналитика"); await shot("16-xl-analytics");
} finally {
  await context.close();
  await browser.close();
  server.httpServer.close();
}
