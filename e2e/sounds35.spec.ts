import { test, expect } from "@playwright/test";

test("Звуки только с разрешения, сохранение цели и расхода, скрытые суммы",async({page})=>{
  await page.route(/cbr-xml-daily/,route=>route.abort());
  await page.addInitScript(()=>{
    // Exercise native Web Audio nodes without touching the actual speakers.
    const host=window as any;
    host.cues=0;
    host.AudioContext=class extends OfflineAudioContext {
      constructor(){ super(1,24000,48000); }
      createOscillator(){ host.cues++;return super.createOscillator(); }
      resume(){return Promise.resolve();}
      close(){return Promise.resolve();}
    };
  });
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  const tab=(name:string)=>page.getByRole("tab",{name,exact:true});
  const pref=page.getByRole("switch",{name:"Звуки интерфейса"});
  const cues=()=>page.evaluate(()=>(window as any).cues);
  const spend=async()=>{
    await button("Создать").click();
    await page.getByRole("dialog",{name:"Создать"}).getByRole("button",{name:"Расход",exact:true}).click();
    const sheet=page.getByRole("dialog",{name:"Новая операция"});
    await expect(sheet).toBeVisible();
    await page.keyboard.type("100");
    await sheet.locator('button[aria-pressed=false]',{hasText:/^Продукты$/}).click();
    await sheet.getByRole("button",{name:/^Добавить расход/}).click();
    await expect(sheet).toHaveCount(0);
  };
  await page.goto("/");
  await button("Посмотреть на примере").click();
  await tab("Профиль").click();
  await button("Настройки").click();
  await expect(pref).not.toBeChecked();
  expect(await cues()).toBe(0);
  await pref.click();
  await expect(pref).toBeChecked();
  expect(await cues()).toBe(2);
  await page.reload();
  await expect(button("Скрыть баланс")).toBeVisible();
  expect(await cues()).toBe(0);
  await button("Создать").click();
  expect(await cues()).toBe(2);
  await page.getByRole("dialog",{name:"Создать"}).getByRole("button",{name:"Ещё",exact:true}).click();
  await page.getByRole("dialog",{name:"Создать"}).getByRole("button",{name:"Цель",exact:true}).click();
  const goal=page.getByRole("dialog",{name:"Новая цель"});
  await goal.getByPlaceholder("На что копим").fill("Тест");
  await goal.getByPlaceholder("0").fill("500");
  await goal.getByRole("button",{name:"Готово"}).click();
  await expect(goal).toHaveCount(0);
  expect(await cues()).toBe(5);
  await spend();
  expect(await cues()).toBe(7);
  await button("Скрыть баланс").click();
  await spend();
  expect(await cues()).toBe(7);
  await tab("Профиль").click();
  await button("Настройки").click();
  await pref.click();
  await expect(pref).not.toBeChecked();
  await page.reload();
  await button("Показать баланс").click();
  await spend();
  expect(await cues()).toBe(0);
});
