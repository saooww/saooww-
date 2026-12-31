// Run against production builds on a disposable loopback origin. Never open a live profile.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { once } from "node:events";

const previous = process.argv[2];
assert(previous, "Specify the path to the previous dist directory");
let root = previous;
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
  await ctx.route(/cbr-xml-daily/, r => r.abort());
  const home = () => page.getByRole("button", { name: "Скрыть баланс" });
  const snapshot = () => page.evaluate(async () => {
    function result(req) {
      return new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    const db = await result(indexedDB.open("kapital"));
    try {
      return await result(db.transaction("kv").objectStore("kv").get("kapital-v2"));
    } finally { db.close(); }
  });

  const url = "http://127.0.0.1:" + server.address().port;
  await page.goto(url);
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  await home().waitFor();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.reload();
  await home().waitFor();
  const old = await snapshot();
  assert(JSON.parse(old).state.transactions.length > 0, "Missing sample transactions");

  root = "dist";
  const entry = (await readFile("dist/index.html", "utf8")).match(/src="(\/assets\/index-[^"]+\.js)"/)[1];
  // The registration can trigger an automatic reload on controllerchange.
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    await new Promise((resolve, reject) => {
      navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true });
      reg.update().catch(reject);
      setTimeout(() => reject(Error("Update did not activate")), 30000);
    });
  }).catch(e => { if (!String(e).includes("Execution context was destroyed")) throw e; });
  async function check() {
    // Restart the tab on the same origin. Do not race Workbox’s automatic navigation.
    await page.close();
    page = await ctx.newPage();
    await page.goto(url);
    await page.locator('script[src="' + entry + '"]').waitFor({ state: "attached" });
    await home().waitFor();
    await page.locator(".nf-view canvas").waitFor();
    assert(await snapshot() === old, "Unexpected change in persisted state");
  }
  await check();
  await ctx.setOffline(true);
  await check();
  await page.getByRole("tab", { name: "Деньги" }).click();
  await page.getByRole("tab", { name: "Аналитика" }).click();
  assert(await snapshot() === old, "Unexpected offline write");
  console.log("Upgrade and offline restart retained the complete sample store");
} finally {
  await browser.close();
  server.close();
}
