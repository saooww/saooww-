import { expect, test } from "@playwright/test";

test.use({ timezoneId: "Europe/Moscow" });

test("перенос ожидаемого дохода сохраняет уже полученную часть и не меняет счёт", async ({ page }) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  await expect(page.locator(".nf-balance")).toContainText("2 480 000");
  await page.getByRole("button", {name: "Все доходы", exact: true}).click();
  const incomes = page.getByRole("dialog", { name: "Доходы месяца" });
  await expect(incomes.locator(".income-summary")).toContainText("из 60 000");
  await incomes.getByRole("button", { name: "Изменить «Фриланс-проект»" }).click();
  const edit = page.getByRole("dialog", { name: "План", exact: true });
  await edit.getByLabel("Дата", { exact: true }).fill("2026-12-07");
  await edit.getByRole("button", { name: "Готово" }).click();
  await expect(incomes).toContainText("Ничего не запланировано");
  const summary = incomes.locator(".income-summary");
  await expect(summary.locator(".income-amount")).toContainText("20 000");
  await expect(summary).toContainText("В счёт будущих месяцев");
  await incomes.getByRole("button", { name: "Следующий месяц" }).click();
  await expect(incomes.locator(".income-summary")).toContainText("из 120 000");
  await expect(incomes.locator(".income-summary")).toContainText("100 000");
  await expect(summary.locator(".income-target")).toContainText("Осталось получить");
  await expect(summary.locator(".income-amount")).toContainText("100 000");
  await expect(summary.locator(".income-progress")).toContainText(/Зачтено 20\s*000.*из 120\s*000/);
  await expect(summary).toContainText("Получено заранее");
  await expect(summary).not.toContainText(/Получено за месяц\s*20\s*000/);
  await expect(summary.locator(".income-breakdown .income-detail")).toHaveCount(2);
  const project = incomes.locator("section.panel", { hasText: "Фриланс-проект" });
  await expect(project).toContainText("Осталось 40 000");
  await project.getByRole("button", { name: "Получил всё" }).click();
  const receive = page.getByRole("dialog", { name: "Получил часть" });
  await expect(receive.getByLabel("Сумма прихода 1")).toHaveValue("40000");
  await expect(receive.getByRole("button", {name: "Валютный счёт"})).toHaveCount(0);
  await receive.getByRole("button", { name: "Отмена" }).click();
  await incomes.getByRole("button", { name: "Готово" }).click();
  await expect(page.locator(".nf-balance")).toContainText("2 480 000");
});

test("зачисление правится на месте, доплата после закрытия добавляет ровно одну операцию", async ({page}) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.clock.setFixedTime(new Date("2026-12-29T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button",{name:"Посмотреть на примере"}).click();
  await page.getByRole("button",{name:"Все доходы",exact:true}).click();
  const incomes = page.getByRole("dialog",{name:"Доходы месяца"});
  const project = incomes.locator(".income-plan",{hasText:"Фриланс-проект"}).first();
  const read = () => page.evaluate(() => new Promise<{
    id: string; date: string; amount: number; walletId: string; note: string; planId: string;
  }[]>((resolve,reject) => {
    const open = indexedDB.open("kapital");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const request = db.transaction("kv").objectStore("kv").get("kapital-v2");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result ? JSON.parse(request.result).state.transactions : []);
      db.close();
    };
  }));
  await expect.poll(async () => (await read()).length).toBeGreaterThan(0);
  const old = await read();
  const tx = old.find(t => t.planId === "p-freelance")!;
  expect(tx.amount).toBe(20_000_00);
  await project.getByRole("button",{name:/Править зачисление/}).click();
  const editor = page.getByRole("dialog",{name:"Править зачисление"});
  await expect(editor.getByLabel("Сумма",{exact:true})).toHaveValue("20000");
  await editor.getByLabel("Сумма",{exact:true}).fill("70000");
  await editor.getByLabel("Дата прихода").fill("2027-01-01");
  await expect(editor.getByRole("button",{name:"Готово"})).toBeDisabled();
  await editor.getByLabel("Дата прихода").fill("2026-12-18");
  await editor.getByRole("button",{name:"Наличные",exact:true}).click();
  await editor.getByLabel("Комментарий").fill("За декабрь");
  await editor.getByRole("button",{name:"Готово"}).click();
  await expect(project).toContainText(/Получено 70\s*000/);
  await expect(project).toContainText("За декабрь");
  await expect.poll(async () => (await read()).find(t => t.id === tx.id)?.amount).toBe(70_000_00);
  const edited = await read();
  expect(edited).toHaveLength(old.length);
  expect(edited.find(t => t.id === tx.id)).toMatchObject({
    planId:tx.planId,walletId:"w-cash",date:"2026-12-18T16:05",note:"За декабрь"
  });
  await project.getByRole("button",{name:"Добавить зачисление"}).click();
  const extra = page.getByRole("dialog",{name:"Добавить зачисление"});
  await expect(extra.getByRole("button",{name:"Готово"})).toBeDisabled();
  await extra.getByLabel("Сумма",{exact:true}).fill("500");
  await extra.getByRole("button",{name:"Готово"}).click();
  await expect(project).toContainText(/Получено 70\s*500/);
  await expect.poll(async () => (await read()).length).toBe(old.length + 1);
  expect((await read()).filter(t=>t.planId===tx.planId).map(t=>t.amount).sort((a,b)=>a-b)).toEqual([500_00,70_000_00]);
  await incomes.getByRole("button",{name:"Следующий месяц"}).click();
  await expect(incomes.locator(".income-month-nav")).toContainText("Январь 2027");
  await expect(incomes.locator(".income-summary")).not.toContainText(/70\s*500/);
});

test("полный аванс в декабре оставляет нулевой остаток в январе на главной и в деталях", async ({ page }) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.clock.setFixedTime(new Date("2026-12-29T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  const tile = page.locator(".ard-receipt");
  await tile.getByRole("button", { name: "Следующий месяц" }).click();
  await expect(tile).toContainText("Январь");
  await expect(tile.locator(".income-lead-value")).toContainText("60 000");
  await tile.locator(".income-lead").click();
  const incomes = page.getByRole("dialog", { name: "Доходы месяца" });
  await incomes.getByRole("button", { name: "Получил всё" }).click();
  const entry = page.getByRole("dialog", { name: "Получил часть" });
  await expect(entry.getByLabel("Дата прихода")).toHaveValue("2026-12-29");
  await entry.getByRole("button", { name: "Готово" }).click();
  const summary = incomes.locator(".income-summary");
  await expect(summary).toContainText("Получено заранее");
  await expect(summary.locator(".income-amount")).toHaveText(/^0\s*₽$/);
  await incomes.getByRole("button", { name: "Готово" }).click();
  await expect(tile.locator(".book-note")).toHaveText("Осталось получить");
  await expect(tile.locator(".income-lead-value")).toHaveText(/^0\s*₽$/);
});
