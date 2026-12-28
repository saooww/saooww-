import { test, expect, type Page } from "@playwright/test";

async function encryptedFixture(page:Page) {
  await page.route(/cbr-xml-daily/, r=>r.abort());
  await page.goto("/");
  await page.getByRole("button",{name:"Посмотреть на примере"}).click();
  await page.getByRole("tab",{name:"Профиль"}).click();
  const view = page.locator('.app-canvas > [aria-hidden="false"]');
  await view.getByRole("button",{name:"Настройки",exact:true}).click();
  await view.getByRole("button",{name:"Резервные копии и данные"}).click();
  await view.getByRole("switch",{name:"Включить фотографии"}).click();
  await view.getByRole("button",{name:/Защищённая копия/}).click();
  const password = "test-only Пароль🔒 985";
  const entry = view.getByLabel("Пароль от файла",{exact:true});
  await entry.fill(password);
  const save = view.getByRole("button",{name:"Зашифровать и сохранить"});
  await expect(save).toBeDisabled();
  await view.getByLabel("Повторите пароль",{exact:true}).fill(password);
  const download = page.waitForEvent("download");
  await save.click();
  const file = await download;
  expect(file.suggestedFilename()).toContain("protected");
  const stream = await file.createReadStream();
  if (!stream) throw new Error("Missing file");
  const chunks:Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  const buffer = Buffer.concat(chunks);
  expect(JSON.parse(buffer.toString()).app).toBe("ardessa-protected");
  expect(buffer.toString()).not.toContain("Основная карта");
  await expect(entry).toHaveCount(0);
  return {view,entry,password,input:{name:file.suggestedFilename(),mimeType:"application/json",buffer}};
}

test("защищённая копия без фото требует пароль до предварительного просмотра", async ({page})=>{
  const {view,entry,password,input} = await encryptedFixture(page);
  await view.locator('input[accept="application/json,.json"]').setInputFiles(input);
  await entry.fill("wrong");
  await view.getByRole("button",{name:"Открыть копию"}).click();
  await expect(page.getByText("Неверный пароль или файл повреждён")).toBeVisible();
  const confirm = page.getByRole("dialog",{name:/Заменить данные/});
  await expect(confirm).toHaveCount(0);
  await entry.fill(password);
  await view.getByRole("button",{name:"Открыть копию"}).click();
  await expect(confirm).toContainText("Фото в файле: 0.");
});

test("первый запуск с защищённой копией, повторная попытка и отдельное подтверждение", async ({page,browser})=>{
  const {password,input} = await encryptedFixture(page);
  const target = await browser.newPage({locale:"ru-RU",serviceWorkers:"block",viewport:{width:375,height:812}});
  try {
    await target.route(/cbr-xml-daily/, r=>r.abort());
    await target.goto(page.url());
    const button = (name:string)=>target.getByRole("button",{name,exact:true});
    const restore = button("Восстановить из копии");
    const choose = async ()=>{
      await restore.click();
      await target.locator('input[accept="application/json,.json"]').setInputFiles(input);
      await expect(target.getByLabel("Пароль от файла",{exact:true})).toBeVisible();
      await expect(restore).toHaveCount(0);
    };
    const open = async (value:string)=>{
      await target.getByLabel("Пароль от файла",{exact:true}).fill(value);
      await button("Открыть копию").click();
    };
    await choose();
    await open("wrong");
    await expect(target.getByRole("alert")).toContainText("Неверный пароль или файл повреждён");
    await expect(restore).toHaveCount(0);
    await open(password);
    await expect(target.getByText(/Фото в файле: 0/)).toBeVisible();
    await button("Назад").click();
    await target.reload();
    await choose();
    await open(password);
    await restore.click();
    await expect(target.locator(".nf-balance")).toContainText("2 480 000");
    await target.reload();
    await expect(target.locator(".nf-balance")).toContainText("2 480 000");
  } finally { await target.close(); }
});
