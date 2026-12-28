import { test, expect } from "@playwright/test";
test.use({timezoneId:"Europe/Moscow"});

test("Обновление виджетов iOS только после согласия, отзыв и расход по ссылке", async ({page}) => {
  await page.route(/cbr-xml-daily/, r=>r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.addInitScript(() => {
    const w = window as any;
    w.requests = [];
    w.webkit = { messageHandlers:{ ardessaWidgets:{ postMessage:async (body:object) => {
      w.requests.push(body);
      return "ok";
    }}}};
  });
  const button = (name:string)=>page.getByRole("button",{name,exact:true});
  const tab = (name:string)=>page.getByRole("tab",{name,exact:true});
  const toggle = (name:string)=>page.getByRole("switch",{name});
  const requests = () => page.evaluate(()=>(window as any).requests);
  const last = async () => {
    const cmd = (await requests()).at(-1);
    return cmd?.payload ? JSON.parse(cmd.payload) : [];
  };
  const settings = async () => {
    await tab("Профиль").click();
    await button("Настройки").click();
  };
  await page.goto("/");
  await button("Посмотреть на примере").click();
  await settings();
  expect(await requests()).toEqual([{op:"ready"}]);
  await toggle("Обновлять автоматически").click();
  const week = await last();
  expect(week).toHaveLength(7);
  expect(week[0]).toEqual({format:"ardessa-widgets",version:1,generatedAt:expect.any(String),day:"2026-11-11",currency:"RUB",payment:{day:"2026-11-14"}});
  await toggle("Суммы на домашнем экране").click();
  expect((await last())[0].today.remaining).toBe(234000);
  expect((await last()).slice(1).every((d:any)=>!d.today && !d.payment?.amount)).toBe(true);
  await page.reload();
  await expect.poll(async()=> (await last())[0]?.today?.remaining).toBe(234000);
  await page.evaluate(()=>window.dispatchEvent(new Event("ardessa-expense")));
  const sheet = page.getByRole("dialog",{name:"Новая операция"});
  await expect(sheet).toBeVisible();
  await page.keyboard.type("100");
  await sheet.locator('button[aria-pressed=false]', {hasText:/^Продукты$/}).click();
  await sheet.getByRole("button",{name:/^Добавить расход/}).click();
  await expect.poll(async()=> (await last())[0]?.today?.remaining).toBe(224000);
  await button("Скрыть баланс").click();
  await expect.poll(async()=> (await last())[0]?.today).toBeUndefined();
  expect((await last())[0].payment).toEqual({day:"2026-11-14"});
  await settings();
  await toggle("Обновлять автоматически").click();
  expect((await requests()).at(-1)).toEqual({op:"clear"});
  await page.goto("/?demo=1");
  await expect(button("Выйти из демо").first()).toBeVisible();
  expect(await requests()).toEqual([]);
});
