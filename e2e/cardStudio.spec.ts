import { test, expect } from "@playwright/test";

test.beforeEach(async({page})=>{
  await page.route(/cbr-xml-daily/, r=>r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button",{name:"Посмотреть на примере"}).click();
  await expect(page.locator(".nf-balance")).toContainText("2 480 000");
});

test("на каждом ракурсе главной башня открыта, обложки и их редактор только в счетах", async({page})=>{
  const dots=page.locator(".nf-dots button");
  const count=await dots.count();
  expect(count).toBe(6);
  for(let i=0;i<count;i++){
    await dots.nth(i).click();
    await expect(page.locator(".nf-head .nf-selection button").first()).toHaveText((await dots.nth(i).getAttribute("aria-label"))!);
    await expect(page.locator(".nf-view")).toBeVisible();
    await expect(page.locator(".nf-head :is(.ard-face,.hero-face,.face-edit,.card-halo,.card-thumb,[data-art])")).toHaveCount(0);
    await expect(page.locator(".nf-head")).not.toContainText("Дизайн карты");
  }
  await dots.first().click();
  await page.locator(".nf-caption button").click();
  await expect(page.locator(".allowance-fold").first()).toHaveAttribute("open","");
});

test("дизайн относится к одному счёту, отмена и повторная загрузка не меняют баланс",async({page})=>{
  const dots=page.locator(".fin-wallet-pagination button");
  const face=page.locator(".nf-card-pager .fin-wallet-surface");
  const studio=page.getByRole("dialog",{name:"Дизайн карты"});
  const edit=page.locator(".nf-card-pager .face-edit");
  await page.getByRole("tab",{name:"Деньги",exact:true}).click();
  await expect(face).toHaveAttribute("data-art","fuji");
  await edit.click();
  await studio.getByRole("button",{name:"Орбита"}).click();
  await expect(studio.locator(".ard-face")).toHaveAttribute("data-art","orbit");
  await studio.getByRole("button",{name:"Отмена"}).click();
  await expect(face).toHaveAttribute("data-art","fuji");
  await edit.click();
  await studio.getByRole("button",{name:"Скорость"}).click();
  await studio.getByText("Детали",{exact:true}).click();
  await studio.getByText("Матовое",{exact:true}).click();
  await studio.getByText("Минимализм",{exact:true}).click();
  await studio.getByRole("button",{name:"Готово"}).click();
  await expect(face).toHaveAttribute("data-art","veloce");
  await expect(face).toHaveAttribute("data-finish","matte");
  await dots.nth(1).click();
  await expect(face).toHaveCount(1);
  await expect(face).toHaveAttribute("data-art","panther");
  await page.reload();
  await page.getByRole("tab",{name:"Деньги",exact:true}).click();
  await dots.first().click();
  await expect(face).toHaveCount(1);
  await expect(face).toHaveAttribute("data-art","veloce");
  await page.getByRole("tab",{name:"Главная",exact:true}).click();
  await page.locator(".nf-dots button").nth(1).click();
  await expect(page.locator(".nf-balance")).toContainText("184 350");
  await page.getByRole("button",{name:"Скрыть баланс"}).click();
  await page.getByRole("tab",{name:"Деньги",exact:true}).click();
  await edit.click();
  await expect(studio.locator(".ard-face")).not.toContainText(/\d/);
  await studio.getByRole("button",{name:"Журавль"}).click();
  await studio.getByRole("button",{name:"Готово"}).click();
  await expect(face).toHaveAttribute("data-art","crane");
  await page.getByRole("button",{name:"Отменить",exact:true}).click();
  await expect(face).toHaveAttribute("data-art","veloce");
});

test("своя фотография обрезается локально и восстанавливается после перезапуска",async({page})=>{
  await page.getByRole("tab",{name:"Деньги",exact:true}).click();
  const face=page.locator(".nf-card-pager .fin-wallet-surface");
  await page.locator(".nf-card-pager .face-edit").click();
  const studio=page.getByRole("dialog",{name:"Дизайн карты"});
  await studio.locator("input[type=file]").setInputFiles("public/icons/icon-192.png");
  await expect(studio.locator(".ard-face")).toHaveAttribute("data-art","photo");
  await studio.getByRole("slider").fill("74");
  await studio.getByRole("button",{name:"Готово"}).click();
  await expect(face).toHaveCSS("background-image",/blob:/);
  await page.reload();
  await page.getByRole("tab",{name:"Деньги",exact:true}).click();
  await expect(face).toHaveCSS("background-image",/blob:/);
  await expect(face).toContainText("184 350");
});

test("новый кошелёк сохраняет обложку из вложенного редактора",async({page})=>{
  await page.getByRole("tab",{name:"Деньги",exact:true}).click();
  await page.getByRole("button",{name:"Новый кошелёк"}).click();
  const wallet = page.getByRole("dialog",{name:"Новый кошелёк"});
  await wallet.getByPlaceholder("Например, Карта").fill("В пути");
  await wallet.getByRole("button",{name:"Дизайн карты"}).click();
  const studio=page.getByRole("dialog",{name:"Дизайн карты"});
  await studio.getByRole("button",{name:"Опал"}).click();
  await studio.getByRole("button",{name:"Готово"}).click();
  await expect(wallet.locator(".ard-face")).toHaveAttribute("data-art","opal");
  await wallet.getByRole("button",{name:"Готово"}).click();
  await page.locator(".fin-wallet-pagination").getByRole("button",{name:/В пути/}).click();
  await expect(page.locator(".fin-wallet-surface[data-art=opal]")).toBeVisible();
});
