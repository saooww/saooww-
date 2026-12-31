import { test, expect } from "@playwright/test";

test.use({ reducedMotion:"reduce", locale:"ru-RU", timezoneId:"Europe/Moscow" });
test.beforeEach(async({page})=>{
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.route(/cbr-xml-daily/, r=>r.abort());
  await page.goto("/");
  await page.getByRole("button",{name:"Посмотреть на примере"}).click();
  await expect(page.locator(".nf-daily")).toBeVisible();
});

test("выбранный счёт в плюсе, быстрая дата и смена направления перевода",async({page})=>{
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  await page.getByRole("tab",{name:"Деньги",exact:true}).click();
  await page.getByRole("tab",{name:"Счета",exact:true}).click();
  await button("Счёт: Наличные").click();
  await button("Создать").click();
  const panel=page.getByRole("dialog",{name:"Создать"});
  await expect(panel.locator(".create-wallet")).toContainText("Наличные");
  await expect(panel.getByRole("tab")).toHaveCount(0);
  await expect(panel.getByRole("button",{name:"Долг"})).toHaveCount(0);
  await panel.getByRole("button",{name:"Перевод",exact:true}).click();
  const entry=page.getByRole("dialog",{name:"Новая операция"});
  await expect(entry.getByRole("button",{name:"Откуда: Наличные"})).toBeVisible();
  await entry.getByLabel("Дата операции").fill("2026-11-10");
  await expect(entry.getByText("Вчера",{exact:true})).toBeVisible();
  await entry.getByRole("button",{name:"Поменять счета местами"}).click();
  await expect(entry.getByRole("button",{name:"Куда: Наличные"})).toBeVisible();
  await expect(entry.getByLabel("Дата операции")).toHaveValue("2026-11-10");
});

test("сводка не прячет журнал, две кривые открываются по запросу и позволяют выбрать интервал", async({page})=>{
  const active=page.locator('.app-canvas > [aria-hidden="false"]');
  await page.getByRole("tab",{name:"Деньги",exact:true}).click();
  await active.getByRole("tab",{name:"Операции",exact:true}).click();
  await expect(active.locator(".journal-days section").first().getByRole("button",{name:/^Обед /})).toBeInViewport();
  await active.getByRole("button",{name:"Показать график"}).click();
  const chart=active.getByRole("slider",{name:"Доходы и расходы"});
  await chart.press("Home");
  await expect(chart).toHaveAttribute("aria-valuenow","1");
  await expect(chart).toHaveAttribute("aria-valuetext",/Доходы.*Расходы/);
  await expect(active.getByRole("button",{name:/Операции за /})).toBeVisible();
  await active.getByRole("button",{name:"Скрыть график"}).click();
  await expect(chart).toHaveCount(0);
  await expect(active.getByRole("button",{name:/Операции за /})).toHaveCount(0);
});

test("дневник открывает выбранный день и не создаёт запись при просмотре дат",async({page})=>{
  await page.getByRole("tab",{name:"Профиль",exact:true}).click();
  await page.getByRole("button",{name:/Дневник.*Заметки/}).click();
  const week=page.getByRole("region",{name:"Дневник",exact:true});
  const day=week.getByLabel("Дневник · Дата");
  await expect(day).toHaveValue("2026-11-11");
  const count=await week.locator('[data-entry="true"]').count();
  await day.fill("2026-11-02");
  await expect(week.locator('[aria-pressed="true"] b')).toHaveText("2");
  await day.fill("2026-11-11");
  await expect(week.locator('[data-entry="true"]')).toHaveCount(count);
  await week.locator(".diary-open").click();
  await expect(page.getByRole("heading",{name:"Среда, 11 ноября"})).toBeVisible();
  const editor=page.getByRole("textbox",{name:"Текст заметки"});
  const back=page.getByRole("button",{name:"Назад",exact:true});
  await expect(editor).toBeEditable();
  await back.click();
  await expect(week.locator('[data-entry="true"]')).toHaveCount(count);
  await week.locator(".diary-open").click();
  await expect(editor).toBeEditable();
  await editor.fill("Проверить даты выплат");
  await back.click();
  await expect(week.locator(".diary-open")).toContainText("Проверить даты выплат");
  await expect(week.locator('[data-entry="true"]')).toHaveCount(count+1);
  await week.locator(".diary-open").click();
  await expect(editor).toHaveText("Проверить даты выплат");
  await page.getByRole("button",{name:"Удалить",exact:true}).click();
  await expect(week.locator('[data-entry="true"]')).toHaveCount(count);
  await expect(week.locator(".diary-open")).not.toContainText("Проверить даты выплат");
});

test("главная на узком экране разделяет доход и выбор месяца, скрывает уровень остатка", async({page})=>{
  await page.setViewportSize({width:375,height:812});
  const tile=page.locator(".ard-receipt");
  const amount=tile.locator(".income-lead");
  const month=tile.locator(".income-month-nav");
  await expect(page.locator(".nf-daily .reserve-light")).toBeVisible();
  await expect(page.locator(".nf-actions .money-mark")).toHaveCount(3);
  const mark=await page.locator(".nf-actions [data-kind=income] path").first().getAttribute("d");
  expect(mark).toBeTruthy();
  await expect(page.locator(".nf-actions [data-kind=expense] path")).toHaveAttribute("d",mark!);
  await expect(page.locator(".nf-actions [data-kind=transfer] path")).toHaveCount(2);
  await tile.getByRole("button",{name:"Следующий месяц"}).click();
  await expect(month).toContainText("Декабрь");
  const a=await amount.boundingBox(),b=await month.boundingBox();
  expect(a!.y+a!.height).toBeLessThanOrEqual(b!.y+0.5);
  await amount.click();
  const sheet=page.getByRole("dialog",{name:"Доходы месяца"});
  await expect(sheet.locator(".income-month-nav")).toContainText("Декабрь");
  await sheet.getByRole("button",{name:"Готово"}).click();
  await page.getByRole("button",{name:"Скрыть баланс"}).click();
  await expect(page.locator(".nf-daily .reserve-light")).toHaveCount(0);
  await expect(tile).not.toContainText(/\d+\s*₽/);
});


test("даты платежей меняются независимо от дохода, возвращаются и скрывают суммы",async({page})=>{
  await page.setViewportSize({width:375,height:812});
  const group=page.locator(".red-schedule");
  const stamp=group.locator(".ard-date");
  const month=page.locator(".ard-receipt .income-month-nav");
  await expect(stamp).toHaveAttribute("data-date","2026-11-14");
  const first=await group.textContent();
  const next=group.getByRole("button",{name:"Следующий платёж"});
  await next.click();
  await expect(group).not.toHaveText(first!);
  await expect(month).toContainText("Ноябрь");
  await group.getByRole("button",{name:"Предыдущий платёж"}).click();
  await expect(stamp).toHaveAttribute("data-date","2026-11-14");
  const sum=group.locator(".book-total");
  await expect(sum).toContainText(/8\s*000/);
  await page.getByRole("button",{name:"Скрыть баланс"}).click();
  await expect(group).not.toContainText("Ольга");
  await expect(sum).toContainText("•••");
  await expect(sum).not.toContainText(/\d/);
  await next.click();
  await expect(sum).not.toContainText(/\d/);
});

test("дата операции показывает число и месяц для каждого дня, в том числе после смены года",async({page})=>{
  await page.locator(".nf-actions").getByRole("button",{name:"Расход"}).click();
  const form=page.getByRole("dialog",{name:"Новая операция"});
  const input=form.getByLabel("Дата операции");
  for(let n=1;n<=31;n++){
    const day="2026-10-"+String(n).padStart(2,"0");
    await input.fill(day);
    const stamp=form.locator('.ard-date[data-date="'+day+'"]').first();
    await expect(stamp.locator("text").first()).toHaveText(String(n));
    await expect(stamp.locator("text").last()).toHaveText("ОКТ");
  }
  await input.fill("2027-01-01");
  await expect(form.locator('.ard-date[data-date="2027-01-01"]').first().locator("text").last()).toHaveText("ЯНВ");
});
