// Run after npm run ios:prepare. Fresh WebKit profile, local demo only.
import { webkit, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const browser = await webkit.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 393, height: 852 }, locale: "ru-RU",
    isMobile: true, hasTouch: true, reducedMotion: "reduce"
  });
  page.setDefaultTimeout(15000);
  await page.route(/^https?:/, route => route.abort());
  await page.addInitScript(() => {
    window.webkit = { messageHandlers: { ardessaWidgets: { postMessage: async msg => {
      const shortcut = localStorage.getItem("test-shortcut");
      if (msg.op === "ready" && shortcut) {
        setTimeout(() => window.dispatchEvent(new Event("ardessa-" + shortcut)), 10);
      }
      return "ok";
    } } } };
  });
  await page.goto(pathToFileURL(resolve("dist-artifact/Ardessa.html")).href);
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  await page.locator(".nf-daily").waitFor();
  await page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open("kapital");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("kv", "readwrite");
      const store = tx.objectStore("kv");
      const read = store.get("kapital-v2");
      read.onsuccess = () => {
        if (!read.result) { tx.abort(); return; }
        const data = JSON.parse(read.result);
        data.state.settings.launchAction = "expense";
        store.put(JSON.stringify(data), "kapital-v2");
      };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => { db.close(); reject(tx.error || Error("Demo not persisted")); };
    };
  }));
  for (const route of ["receipt", "weekly", ""]) {
    await page.evaluate(name => localStorage.setItem("test-shortcut", name), route);
    await page.reload();
    if (route === "receipt") await expect(page.locator(".receipt36-hero")).toBeVisible();
    if (route === "weekly") await expect(page.locator(".wk36-hero")).toBeVisible();
    // Allow the competing default action (120 ms after mount) to fire.
    await page.waitForTimeout(600);
    const dialogs = page.locator('[role="dialog"]');
    await expect(dialogs).toHaveCount(route === "weekly" ? 0 : 1);
    if (route !== "weekly") {
      await expect(dialogs).toHaveAttribute("aria-modal", "true");
      await expect(dialogs).toHaveAttribute("aria-label", route ? "Чек" : "Новая операция");
    }
  }
  console.log("WebKit cold launch: receipt and weekly shortcuts override the default expense form; normal launch preserves it");
} finally { await browser.close(); }
