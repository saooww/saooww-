import {expect, test} from "@playwright/test";

test("Три сценария цели сравнивают сроки, резерв и взнос без изменения цели",async({page})=>{
  await page.route(/cbr-xml-daily/, r=>r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button",{name:"Посмотреть на примере"}).click();
  await page.getByRole("tab",{name:"Профиль",exact:true}).click();
  const view=page.locator('.app-canvas > [aria-hidden="false"]');
  await view.getByText("Цели",{exact:true}).first().click();
  await view.getByRole("button",{name:/Открыть цель/}).click();
  const before = view.getByText("Осталось накопить",{exact:true}).locator("../..");
  const original = await before.innerText();
  const forecast = view.getByRole("button",{name:"А если откладывать больше?"});
  await expect(forecast).toHaveAttribute("aria-expanded","false");
  await forecast.click();
  const toggle = view.getByRole("button",{name:"Сравнить три варианта"});
  await toggle.click();
  const panel = view.getByRole("region",{name:"А если откладывать больше?"});
  await panel.getByLabel("Желаемый срок",{exact:true}).fill("2027-01-11");
  await panel.getByLabel("Взнос в месяц",{exact:true}).fill("10000");
  await expect(panel.getByRole("region",{name:"Сохранить темп и сумму"})).toContainText("2029");
  await expect(panel.getByRole("region",{name:"Подобрать сумму к сроку"})).toContainText(/215\s*000/);
  await expect(panel.getByRole("region",{name:"Подобрать взнос к сроку"})).toContainText(/127\s*500/);
  await toggle.click();
  expect(await before.innerText()).toBe(original);
});
