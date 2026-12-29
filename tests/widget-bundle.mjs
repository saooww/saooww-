// After npm run ios:prepare. No live profiles, SDK, signing or external services.
import { webkit, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdirSync, writeFileSync } from "node:fs";
const cache = resolve("node_modules/.cache/ardessa-swift35");
mkdirSync(cache,{recursive:true});
const bin = resolve(cache, "widget-bundle");
// Match the path spelling used by swiftc when run from ios/ for the shared tests.
execFileSync("swiftc", ["-module-cache-path","../node_modules/.cache/ardessa-swift35","Shared/Summary.swift","Tests/main.swift","-o",bin], {cwd:resolve("ios")});
const browser = await webkit.launch();
try {
  const page = await browser.newPage({viewport:{width:393, height:852}, isMobile:true, hasTouch:true,
    locale:"ru-RU", timezoneId:"Europe/Moscow", reducedMotion:"reduce"});
  page.setDefaultTimeout(15000);
  await page.route(/^https?:/, r=>r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T11:00:00Z"));
  await page.addInitScript(()=>{
    window.updates = [];
    window.webkit = { messageHandlers: {
      ardessaWidgets: { postMessage:async msg=>{window.updates.push(msg); return "ok";} },
      ardessaReceipt: { postMessage:async msg=>{
        if (msg.op !== "read" || !msg.base64.startsWith("/9j/")) throw Error("Expected JPEG");
        return "Пятёрочка\n10.11.2026 18:02\nИтого: 123,20 ₽";
      } },
      ardessaVoice: { postMessage:async msg=>msg.op==="listen"?"потратил 850 на такси":"ok" },
      ardessaExport: { postMessage:async msg=>{window.exported = msg; return "saved";} }
    }};
  });
  const button = name=>page.getByRole("button",{name,exact:true});
  const toggle = name=>page.getByRole("switch",{name});
  const profile = ()=>page.getByRole("tab",{name:"Профиль",exact:true}).click();
  const last = ()=>page.evaluate(()=>window.updates.at(-1));
  await page.goto(pathToFileURL(resolve("dist-artifact/Ardessa.html")).href);
  await button("Посмотреть на примере").click();
  await profile();
  await button("Виджеты").click();
  expect(await last()).toEqual({op:"ready"});
  await toggle("Обновлять автоматически").click();
  expect(JSON.parse((await last()).payload).every(d=>!d.today && !d.payment?.amount)).toBe(true);
  await toggle("Суммы на домашнем экране").click();
  expect(JSON.parse((await last()).payload)[0].today.remaining).toBe(234000);
  await page.reload();
  await expect.poll(async()=>(await last())?.op,{timeout:15000}).toBe("sync");
  await page.evaluate(()=>window.dispatchEvent(new Event("ardessa-expense")));
  const sheet = page.getByRole("dialog",{name:"Новая операция"});
  await sheet.waitFor();
  await page.keyboard.type("100");
  await sheet.locator('button[aria-pressed=false]', {hasText:/^Продукты$/}).click();
  await sheet.getByRole("button",{name:/^Добавить расход/}).click();
  await expect.poll(async()=>JSON.parse((await last()).payload)[0].today?.remaining).toBe(224000);
  const swift = execFileSync(bin, ["--bridge"], {input:(await last()).payload, env:{...process.env,TZ:"Europe/Moscow"}});
  console.log(swift.toString());
  await page.evaluate(()=>window.dispatchEvent(new Event("ardessa-receipt")));
  const receipt = page.locator(".receipt36-hero");
  await expect(receipt).toBeVisible();
  await page.locator('input[accept="image/*"]').last().setInputFiles(resolve("public/icons/icon-192.png"));
  await page.waitForFunction(()=>Array.from(document.querySelectorAll("input")).some(el=>el.value.includes("Пятёрочка")));
  await page.evaluate(()=>window.dispatchEvent(new Event("ardessa-weekly")));
  await expect(receipt).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await button("Отмена").click();
  await expect(page.locator(".wk36-hero")).toBeVisible();
  await page.locator('.app-canvas > [aria-hidden=false]').getByRole("button",{name:"Назад"}).last().click();
  expect(JSON.parse((await last()).payload)[0].today.remaining).toBe(224000);
  console.log("Receipt bridge and queued shortcuts passed without an automatic debit");
  await button("Создать").click();
  await page.getByRole("tab",{name:"Голосом"}).click();
  await page.getByRole("button",{name:/Сказать по-русски/}).click();
  await expect(page.getByLabel("Фраза для проверки")).toHaveValue("потратил 850 на такси");
  await page.getByRole("dialog").getByRole("button",{name:/^(Отмена|Закрыть)$/}).first().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await profile();
  await button("Отчёты").click();
  for(const [format, signature] of [["pdf","%PDF-"],["xlsx","PK"]]) {
    await button(format.toUpperCase()).click();
    await page.waitForFunction(()=>window.exported);
    const message = await page.evaluate(()=>window.exported);
    expect([message.op,message.format]).toEqual(["save",format]);
    const file = Buffer.from(message.text,"base64");
    expect(file.subarray(0,signature.length).toString()).toBe(signature);
    writeFileSync(resolve(cache,"report35."+format),file);
    await page.evaluate(()=>{window.exported=null;});
  }
  console.log("WebKit speech draft and both binary export handlers passed");
  await page.locator('.app-canvas > [aria-hidden=false]').getByRole("button",{name:"Назад"}).last().click();
  await button("Настройки").click();
  await button("Резервные копии и данные").click();
  await page.getByRole("button",{name:/Защищённая копия/}).click();
  const password = "test-only bundle 123";
  await page.getByLabel("Пароль от файла",{exact:true}).fill(password);
  await page.getByLabel("Повторите пароль",{exact:true}).fill(password);
  await button("Зашифровать и сохранить").click();
  await page.waitForFunction(()=>window.exported);
  expect(await page.evaluate(()=>[window.exported.op,window.exported.format,JSON.parse(window.exported.text).app])).toEqual(["save","json","ardessa-protected"]);
  console.log("File export to the separate iOS handler passed");
} finally { await browser.close(); }
