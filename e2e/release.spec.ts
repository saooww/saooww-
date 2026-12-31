import { test, expect, type Page } from "@playwright/test";

const active = (p:Page) => p.locator('.app-canvas > [aria-hidden=false]');
const profile = (p:Page) => p.getByRole("tab",{name:"Профиль"}).click();
const first = (p:Page) => p.getByRole("button",{name:"Посмотреть на примере"}).click();

test.beforeEach(async ({page}) => {
  await page.route(/cbr-xml-daily/, r=>r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
});

test("Главная, ближайший платёж и настройка порядка блоков",async({page})=>{
  await first(page);
  const payment = page.locator(".ard-upcoming");
  await expect(payment).toContainText("14 ноября");
  await expect(payment).toContainText("8 000");
  await page.getByRole("button",{name:"Скрыть баланс"}).click();
  await expect(payment).not.toContainText(/8\s*000/);
  await page.getByRole("button",{name:"Настроить главную"}).click();
  await page.getByRole("button",{name:"Выше: Цель"}).click();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.locator(".home-bento-blocks h2").first()).toHaveText("Цель");
  await payment.click();
  await expect(active(page).getByText("Ольга",{exact:true}).first()).toBeVisible();
});

test("Стили, акценты и быстрая камера сохраняются при перезапуске",async({page})=>{
  await first(page);
  await profile(page);
  await active(page).getByText("Оформление",{exact:true}).click();
  const body = page.locator("body");
  for (const [label, id] of [["Жемчуг","pearl"],["Затмение","eclipse"],["Аврора","aurora"]]) {
    await page.getByRole("radio",{name:label,exact:true}).click();
    await expect(body).toHaveAttribute("data-palette",id);
  }
  await page.getByRole("radio",{name:"Ирис",exact:true}).click();
  await active(page).getByText("Стекло",{exact:true}).click();
  await page.getByRole("switch",{name:"Быстрая смена счёта"}).click();
  await page.reload();
  await expect(body).toHaveAttribute("data-look","glass");
  await expect(body).toHaveAttribute("data-palette","aurora");
  await expect(page.locator(".nf-world").first()).toHaveAttribute("data-quick","true");
  expect(await body.evaluate(el=>el.style.getPropertyValue("--accent"))).toBe("#c199ff");
  await page.locator(".nf-dots button").nth(2).click();
  await expect(page.locator(".nf-balance")).toContainText("12 400");
});

test("Демо из настроек не заменяет личную базу",async({page})=>{
  await page.getByRole("button",{name:"Начать"}).click();
  await page.getByRole("button",{name:"Дальше"}).click();
  await page.getByLabel("Остаток: Карта").fill("10777");
  await page.getByRole("button",{name:"Готово"}).click();
  await expect(page.locator(".nf-balance")).toContainText("10 777");
  await profile(page);
  await active(page).getByRole("button",{name:"Настройки",exact:true}).click();
  await active(page).getByRole("button",{name:"Резервные копии и данные"}).click();
  const before = await page.evaluate(() => localStorage.getItem("kapital-prefs"));
  await active(page).getByRole("button",{name:"Открыть демо"}).click();
  await expect(page.locator(".nf-balance")).toContainText("2 480 000");
  await page.reload();
  await expect(page.locator("body")).toHaveAttribute("data-palette", "ardessa");
  await expect(page.locator(".nf-actions .money-mark")).toHaveCount(3);
  expect(await page.evaluate(() => localStorage.getItem("kapital-prefs"))).toBe(before);
  await page.getByRole("button",{name:"Выйти из демо",exact:true}).click();
  await expect(page.locator(".nf-balance")).toContainText("10 777");
});

test("Сводка для виджетов без сумм по умолчанию и с разовым согласием",async({page})=>{
  await first(page);
  await profile(page);
  await active(page).getByRole("button",{name:"Настройки",exact:true}).click();
  const download = async () => {
    const event=page.waitForEvent("download");
    await page.getByRole("button",{name:"Сохранить сводку"}).click();
    const file=await event;
    const chunks:Buffer[]=[];
    for await(const part of await file.createReadStream()) chunks.push(part);
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  };
  const hidden=await download();
  expect(hidden).toEqual({format:"ardessa-widgets",version:1,generatedAt:expect.any(String),day:"2026-11-11",currency:"RUB",payment:{day:"2026-11-14"}});
  const toggle=page.getByRole("switch",{name:"Добавить суммы в этот файл"});
  await toggle.click();
  const shown=await download();
  expect(shown.today).toEqual({remaining:234000,allowance:482000,shortfall:false});
  expect(shown.payment).toEqual({day:"2026-11-14",amount:800000});
  await expect(toggle).toHaveAttribute("aria-checked","false");
});
