import { expect, test } from "@playwright/test";

test("выписка CSV сверяется локально и закрывается без записи операций", async ({ page }) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  const total = page.locator(".nf-balance");
  await expect(total).toContainText("2 480 000");
  await page.getByRole("tab", { name: "Профиль" }).click();
  const view = page.locator('.app-canvas > [aria-hidden="false"]');
  await view.getByRole("button", { name: "Настройки", exact: true }).click();
  await view.getByRole("button", { name: "Резервные копии и данные" }).click();
  await view.locator('input[accept=".csv,text/csv"]').setInputFiles({
    name:"example.csv", mimeType:"text/csv", buffer:Buffer.from("Описание;Дата;Сумма;Остаток\nФайл;11.11.2026;-1,05;12\nФайл;11.11.2026;-1,05;10,95")
  });
  await view.getByRole("combobox", { name:"Кошелёк" }).selectOption("w-main");
  const result = view.getByRole("region", { name:"Проверка выписки" });
  await expect(result).toContainText("Возможные повторы в CSV · 1");
  await expect(result).toContainText("10,95");
  await view.getByRole("combobox", { name:"Сумма", exact:true }).selectOption("1");
  await expect(view.getByText("Выберите разные столбцы")).toBeVisible();
  await view.getByRole("button", { name:"Закрыть", exact:true }).click();
  await expect(result).toHaveCount(0);
  await page.getByRole("tab", { name:"Главная" }).click();
  await expect(total).toContainText("2 480 000");
});

test("импорт CSV добавляет только отмеченные строки после подтверждения и поддерживает отмену", async ({ page }) => {
  await page.route(/cbr-xml-daily/, r => r.abort());
  await page.clock.setFixedTime(new Date("2026-11-11T14:00:00+03:00"));
  await page.goto("/");
  await page.getByRole("button", { name: "Посмотреть на примере" }).click();
  await page.getByRole("tab", { name: "Профиль" }).click();
  const view = page.locator('.app-canvas > [aria-hidden="false"]');
  await view.getByRole("button", { name: "Настройки", exact: true }).click();
  await view.getByRole("button", { name: "Резервные копии и данные" }).click();
  const open = async () => {
    await view.locator('input[accept=".csv,text/csv"]').setInputFiles({
      name:"example.csv", mimeType:"text/csv", buffer:Buffer.from(
        "Описание;Дата;Сумма;Валюта\nБилет;11.11.2026;-1,05;RUB\nСок;11.11.2026;-33,51;RUB\nСок;11.11.2026;-33,51;RUB\nЧай;11.11.2026;-14,81;RUB"
      )
    });
    await view.getByRole("combobox", { name:"Кошелёк" }).selectOption("w-main");
  };
  await open();
  const region = view.getByRole("region", { name:"Проверка выписки" });
  await expect(region.getByRole("checkbox")).toHaveCount(2);
  await region.getByRole("checkbox", { name:/Билет/ }).check();
  await expect(region.getByText("Остаток после импорта")).toBeVisible();
  const add = region.getByRole("button", { name:/Добавить выбранные/ });
  await add.click();
  const dialog = page.getByRole("dialog", { name:"Добавить операции из CSV?" });
  await dialog.getByRole("button", { name:"Отмена" }).click();
  await expect(dialog).toHaveCount(0);
  await add.click();
  await dialog.getByRole("button", { name:"Добавить", exact:true }).click();
  await expect(region).toHaveCount(0);
  await expect(page.getByText("Операции добавлены")).toBeVisible();
  await page.getByRole("button", { name:"Отменить", exact:true }).click();
  await open();
  await expect(region.getByRole("checkbox", { name:/Билет/ })).toHaveCount(1);
});
