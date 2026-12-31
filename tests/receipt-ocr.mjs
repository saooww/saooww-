// Run against production builds on a disposable loopback origin. Never open a live profile.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { once } from "node:events";

const root = "dist";
const types = {
  html: "text/html", js: "application/javascript", css: "text/css", svg: "image/svg+xml",
  webmanifest: "application/manifest+json", webp: "image/webp", png: "image/png", woff2: "font/woff2"
};
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const file = path === "/" ? "/index.html" : path;
  try {
    if (!/^\/[\w./-]+$/.test(file) || file.includes("..")) throw Error("path");
    const bytes = await readFile(root + file);
    res.writeHead(200, { "content-type": types[file.split(".").pop()] || "application/octet-stream", "cache-control": "no-store" });
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
const browser = await chromium.launch({executablePath: process.env.PW_CHROMIUM || undefined});
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const ctx = await browser.newContext({ locale: "ru-RU", viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true });
  let page = await ctx.newPage();
  ctx.setDefaultTimeout(20000);
  await ctx.addInitScript(() => localStorage.setItem("ardessa-lang", "ru"));
  const origin = "http://127.0.0.1:" + server.address().port;
  const calls = [];
  ctx.on("request", r => calls.push([r.method(),r.url()]));
  await ctx.route("**/*",route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const button = name => page.getByRole("button", {name, exact:true});
  await page.goto(origin);
  await button("Посмотреть на примере").click();
  await page.locator(".nf-daily").waitFor();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.locator(".nf-daily").waitFor();
  for (const [mode, total] of [["online","123,20"], ["offline","956,40"]]) {
    if (mode === "offline") {
      await ctx.setOffline(true);
      await page.reload();
      await page.locator(".nf-daily").waitFor();
    }
    await button("Создать").click();
    await button("Другие способы").click();
    await button("Сканировать чек").click();
    const png = await page.evaluate(total => {
      const c = document.createElement("canvas");
      c.width = 850; c.height = 520;
      const g = c.getContext("2d");
      g.fillStyle = "white"; g.fillRect(0,0,c.width,c.height);
      g.fillStyle = "black"; g.font = "44px Arial";
      ["Пятёрочка","10.11.2025 18:02","Касса 02","Продукты", "ИТОГО: " + total].forEach((line,i)=>g.fillText(line,60,78+i*85));
      return c.toDataURL("image/png").split(",")[1];
    },total);
    calls.length = 0;
    await page.locator('.receipt36 input[type=file]').last().setInputFiles({
      name:"mock.png", mimeType:"image/png", buffer:Buffer.from(png,"base64")
    });
    const panel = page.locator(".receipt36");
    await panel.locator(".receipt36-photo").waitFor();
    await panel.locator("fieldset:enabled").waitFor({timeout:65000});
    const amount = await panel.locator(".receipt36-total input").inputValue();
    const store = await panel.locator('input[autocomplete=off]').last().inputValue();
    console.log(mode, amount, store, await panel.locator(".receipt36-status").innerText());
    assert.match(store,/пят[её]рочка/i);
    assert.equal(parseFloat(amount.replace(",", ".")), parseFloat(total.replace(",", ".")));
    assert.ok(await button("Проверить расход").isEnabled());
    assert.ok(calls.every(([method, url]) => method==="GET" && url.startsWith(origin+"/")));
    await button("Отмена").click();
    await page.getByRole("dialog").waitFor({state:"hidden"});
  }
} finally {
  await browser.close();
  server.close();
}
