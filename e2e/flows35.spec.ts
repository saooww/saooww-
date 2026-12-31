import { test, expect, type Page } from "@playwright/test";
test.use({ timezoneId:"Europe/Moscow", reducedMotion:"reduce" });
const btn = (page:Page,name:string) => page.getByRole("button",{name,exact:true});
const tab = (page:Page,name:string) => page.getByRole("tab",{name,exact:true});
const view = (page:Page) => page.locator('.app-canvas > [aria-hidden=false]');
async function demo(page:Page) {
  await page.route(/cbr-xml-daily/, r=>r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await btn(page,"Посмотреть на примере").click();
  await expect(page.locator(".nf-daily")).toBeVisible();
}
async function voice(page:Page) {
  await btn(page,"Создать").click();
  await btn(page,"Другие способы").click();
  await tab(page,"Голосом").click();
  return page.getByLabel("Фраза для проверки");
}
// Compare the ledger itself, not just the visible balance. Scheduled or debt
// entries could otherwise be silently added and still leave the balance intact.
async function ledger(page:Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve,reject)=>{
      const req=indexedDB.open("kapital");
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    try {
      return await new Promise<string|null>((resolve,reject)=>{
        const req=db.transaction("kv").objectStore("kv").get("kapital-v2");
        req.onerror=()=>reject(req.error);
        req.onsuccess=()=>{
          if (!req.result) return resolve(null);
          const {transactions,plans,debts,goals,tasks}=JSON.parse(req.result).state;
          resolve(transactions?.length ? JSON.stringify([transactions,plans,debts,goals,tasks]) : null);
        };
      });
    } finally { db.close(); }
  });
}
async function persisted(page:Page) {
  await expect.poll(()=>ledger(page)).not.toBeNull();
  return ledger(page);
}
async function cancel(page:Page) {
  await page.getByRole("dialog").getByRole("button",{name:/^(Отмена|Закрыть)$/}).first().click();
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
}

test("Голосом · нативное распознавание, редактирование суммы и отмена расхода", async ({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(window,"webkit",{value:{messageHandlers:{ardessaVoice:{
      postMessage:async ({op}:{op:string})=> op==="listen"?"Потратил 850 на такси вчера с основной карты":""
    }}}});
  });
  await demo(page);
  const old=await persisted(page);
  const phrase=await voice(page);
  await page.getByRole("button",{name:/Сказать по-русски/}).click();
  await expect(phrase).toHaveValue("Потратил 850 на такси вчера с основной карты");
  const draft=page.locator(".voice-preview");
  await expect(draft).toContainText(/Расход.*850\s*₽.*Такси.*10\s*ноя.*Основная карта/);
  await phrase.fill("Потратил 890 на такси вчера с основной карты");
  await btn(page,"Проверить запись").click();
  const dialog=page.getByRole("dialog",{name:"Новая операция"});
  await expect(dialog.getByRole("tab",{name:"Расход"})).toHaveAttribute("aria-selected","true");
  for(const name of ["Добавить расход · 890 ₽","Оплата: Основная карта","Категория: Такси","Подробности Вчера"]) {
    await expect(dialog.getByRole("button",{name,exact:true})).toBeVisible();
  }
  await cancel(page);
  await page.reload();
  await expect(page.locator(".nf-daily")).toBeVisible();
  expect(await ledger(page)).toBe(old);
});

test("Голосом · долг и будущая зарплата заполняют правильные формы без записи",async({page})=>{
  await demo(page);
  const old=await persisted(page);
  const phrase=await voice(page);
  await phrase.fill("такси 850 и кофе 250");
  await expect(page.getByText("Укажите одну сумму и проверьте дату.")).toBeVisible();
  await expect(btn(page,"Проверить запись")).toHaveCount(0);
  await phrase.fill("Мне Андрей должен 15 тысяч до пятницы");
  await btn(page,"Проверить запись").click();
  const debt=page.getByRole("dialog",{name:"Новый долг"});
  await expect(debt.getByRole("tab",{name:"Дать в долг"})).toHaveAttribute("aria-selected","true");
  await expect(debt.getByLabel("Кому",{exact:true})).toHaveValue("Андрей");
  await expect(debt.getByLabel("Сумма",{exact:true})).toHaveValue("15000");
  await expect(debt.getByLabel("Вернуть до",{exact:true})).toHaveValue("2026-11-13");
  await expect(debt.getByRole("switch",{name:"Деньги прошли через кошелёк"})).not.toBeChecked();
  await cancel(page);

  await (await voice(page)).fill("Ожидаемая зарплата 120 тысяч на 25 число");
  await btn(page,"Проверить запись").click();
  const plan=page.getByRole("dialog",{name:"Запланировать"});
  await expect(plan.getByRole("tab",{name:"Поступление"})).toHaveAttribute("aria-selected","true");
  await expect(plan.getByLabel("Сумма",{exact:true})).toHaveValue("120000");
  await expect(plan.getByLabel("Дата",{exact:true})).toHaveValue("2026-11-25");
  await expect(plan.getByRole("combobox",{name:"Кошелёк"})).toHaveValue("w-main");
  await expect(plan.getByRole("combobox",{name:"Категория"}).locator("option:checked")).toHaveText("Зарплата");
  await cancel(page);
  expect(await ledger(page)).toBe(old);
});

test("Голосом · поступление наличными, пополнение цели и напоминание остаются черновиками", async ({page})=>{
  await demo(page);
  const old=await persisted(page);
  await (await voice(page)).fill("получил аванс 10000 наличными");
  await btn(page,"Проверить запись").click();
  const income=page.getByRole("dialog",{name:"Новая операция"});
  await expect(income.getByRole("tab",{name:"Доход"})).toHaveAttribute("aria-selected","true");
  await expect(income.getByRole("button",{name:"Куда: Наличные"})).toBeVisible();
  await expect(income.getByRole("button",{name:/^Добавить доход.*10\s*000/})).toBeVisible();
  await cancel(page);
  await (await voice(page)).fill("Отложи 5000 рублей на Японию");
  await btn(page,"Проверить запись").click();
  const goal=page.getByRole("dialog",{name:"Отпуск в Японии"});
  await expect(goal.getByRole("tab",{name:"Пополнить"})).toHaveAttribute("aria-selected","true");
  await expect(goal.locator(".nf-goal-preview")).toContainText(/Будет в цели\s*200\s*000/);
  await cancel(page);
  await (await voice(page)).fill("Завтра напомни оплатить интернет");
  await btn(page,"Проверить запись").click();
  const task=page.getByRole("dialog",{name:"Новое дело"});
  await expect(task.getByRole("textbox",{name:"Новое дело"})).toHaveValue("Завтра оплатить интернет");
  await expect(task.getByRole("button",{name:/Убрать: Завтра/i})).toBeVisible();
  await cancel(page);
  expect(await ledger(page)).toBe(old);
});

async function reportFile(page: Page, format:"PDF"|"XLSX"){
  const pending=page.waitForEvent("download",{timeout:8000});
  await btn(page,format).click();
  const file=await pending;
  expect(file.suggestedFilename()).toBe("ardessa-2026-11-01-2026-11-11."+format.toLowerCase());
  const parts:Buffer[]=[];
  for await (const block of await file.createReadStream()) parts.push(block);
  return Buffer.concat(parts);
}
test("Отчёты · период, PDF со страницами и XLSX с категориями и формулами",async({page})=>{
  await demo(page);
  await tab(page,"Профиль").click();
  await btn(page,"Отчёты").click();
  await tab(page,"Год").click();
  await expect(view(page).locator(".r35-date")).toContainText("янв");
  await tab(page,"Неделя").click();
  await expect(view(page).locator(".r35-date")).toContainText("9 ноя");
  await tab(page,"Месяц").click();
  const pdf=(await reportFile(page,"PDF")).toString("latin1");
  expect(pdf.startsWith("%PDF-1.4")).toBeTruthy();
  expect(pdf).toContain("/Type /Page ");
  const offset=Number(pdf.match(/startxref\n(\d+)\n%%EOF/)?.[1]);
  expect(pdf.slice(offset,offset+4)).toBe("xref");
  const xlsx=await reportFile(page,"XLSX");
  expect(xlsx.readUInt32LE(0)).toBe(0x04034b50);
  expect(xlsx.readUInt32LE(xlsx.length-22)).toBe(0x06054b50);
  // These OOXML parts are stored uncompressed by the local writer.
  const xml=xlsx.toString("utf8");
  for(const marker of ["xl/worksheets/sheet1.xml","xl/worksheets/sheet2.xml",'sheet name="Категории"','sheet name="Динамика"',"Доходы минус расходы","<f>ROUND(SUM(","Продукты","34969.00"]) expect(xml).toContain(marker);
  expect(xml).not.toContain("Основная карта");
});
test("Скрытые суммы отключают отчёты, экспорт, прогноз и ввод фразы",async({page})=>{
  await demo(page);
  await btn(page,"Скрыть баланс").click();
  const phrase=await voice(page);
  await expect(page.getByText("Покажите суммы, чтобы открыть голосовой ввод.")).toBeVisible();
  await expect(phrase).toHaveCount(0);
  await cancel(page);
  await tab(page,"Профиль").click();
  await btn(page,"Отчёты").click();
  await expect(view(page).getByRole("heading",{name:"Суммы скрыты"})).toBeVisible();
  await expect(view(page).getByRole("button",{name:/PDF|XLSX/})).toHaveCount(0);
  await tab(page,"Деньги").click();
  await tab(page,"Аналитика").click();
  await tab(page,"Прогноз").click();
  await expect(view(page).getByText("Суммы и графики скрыты")).toBeVisible();
  await expect(page.locator(".a35-hero")).toHaveCount(0);
});

test("Прогноз · сценарии, горизонт, календарь и платежи без изменения данных",async({page})=>{
  await demo(page);
  const old=await persisted(page);
  await tab(page,"Деньги").click();
  await tab(page,"Аналитика").click();
  await tab(page,"Прогноз").click();
  const area=page.locator(".a35");
  await expect(area.getByText("Финансовое здоровье")).toBeVisible();
  await expect(btn(page,"3 мес.")).toHaveAttribute("aria-pressed","true");
  for(const n of [6,12]){
    await btn(page,n+" мес.").click();
    await expect(btn(page,n+" мес.")).toHaveAttribute("aria-pressed","true");
  }
  await expect(area.locator("h2")).toContainText(/11\s*ноя.*2027/);
  const usual=await area.locator(".a35-main").innerText();
  await btn(page,"Траты −10%").click();
  await expect(area.locator(".a35-main")).not.toHaveText(usual);
  await btn(page,"Задержка").click();
  await expect(area.getByText(/14 дней позже/)).toBeVisible();
  await btn(page,"Обычный темп").click();
  await expect(area.locator(".a35-main")).toHaveText(usual);
  await tab(page,"Календарь").click();
  const day=area.getByRole("button",{name:/^14\s*ноя/});
  await day.click();
  await expect(day).toHaveAttribute("aria-pressed","true");
  await expect(area.locator(".a35-calendar")).toContainText(/8\s*000/);
  await tab(page,"Долги").click();
  await expect(area.getByText("План погашения")).toBeVisible();
  await expect(area.getByRole("button",{name:/Ольга/})).toContainText(/8\s*000/);
  expect(await ledger(page)).toBe(old);
});
