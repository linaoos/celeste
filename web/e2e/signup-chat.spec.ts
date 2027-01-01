import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function signUp(page: Page) {
  const email = `ybot.smoke.${Date.now()}.${Math.random().toString(16).slice(2)}@mailinator.com`;
  const password = "YbotSmoke-2027!";
  await page.goto("/sign-up");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: "Зарегистрироваться" }).click();
  await page.waitForURL(/\/onboarding/, { timeout: 20_000 });
  return { email, password };
}

test("sign-up opens onboarding, chat stays clean, and a reply arrives", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await signUp(page);
  await page.getByRole("button", { name: "Другое" }).click();
  await expect(page.getByPlaceholder("Свой ответ")).toBeVisible();
  await page.getByPlaceholder("Свой ответ").fill("Ари");
  await page.getByRole("button", { name: "Отправить" }).click();
  await page.getByRole("button", { name: "Пропустить" }).click();
  await page.waitForURL(/\/chat/);
  await expect(page.getByTestId("bot-name")).toHaveText("Ари");
  await expect(page.getByText("Слушаю")).toHaveCount(0);
  await expect(page.getByPlaceholder("Сообщение для Ари")).toBeVisible();
  await expect(page.getByTestId("chat-stamp")).not.toHaveText("");

  await page.goto("/onboarding");
  await page.waitForURL(/\/chat/);

  const composer = page.getByPlaceholder("Сообщение для Ари");
  await composer.fill("Ответь одним коротким словом: привет");
  await page.getByLabel("Отправить").click();

  const reply = page.getByTestId("assistant-message").last();
  await expect(reply).toBeVisible({ timeout: 60_000 });
  await expect(reply).not.toHaveText("");
  await expect(page.getByText("Не получилось получить ответ")).toHaveCount(0);
  await expect(page.getByText("Слушаю")).toHaveCount(0);

  await page.getByLabel("Меню").click();
  await expect(page.getByRole("dialog").getByText("Ответь одним коротким словом")).toBeVisible();
  await page.getByRole("button", { name: "Добавить бота" }).click();
  await page.locator("button").filter({ hasText: /^Сохранить$/ }).click();
  await expect(page.getByText("Привет! Я Нова")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Я Celeste")).toHaveCount(0);
  await expect(page.getByPlaceholder("Сообщение для Нова")).toBeVisible();

  const hydration = errors.filter((text) => /418|hydrat/i.test(text));
  expect(hydration, hydration.join("\n")).toEqual([]);
});

test("attachments, drawing, questions, mic, edit, and delete", async ({ page }) => {
  test.setTimeout(180_000);
  await signUp(page);
  await page.getByRole("button", { name: "Пропустить" }).click();
  await page.waitForURL(/\/chat/);
  await expect(page.getByPlaceholder("Сообщение для Celeste")).toBeVisible();

  await page.getByTestId("file-input").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Секретный код из файла: ORBIT-42"),
  });
  await expect(page.getByTestId("pending-file")).toContainText("notes.txt");
  await page.getByPlaceholder("Сообщение для Celeste").fill("Какой код написан в файле? Ответь только кодом.");
  await page.getByLabel("Отправить").click();
  await expect(page.getByTestId("assistant-message").last()).toContainText("ORBIT-42", { timeout: 60_000 });

  await page.getByPlaceholder("Сообщение для Celeste").fill("Нарисуй картинку: милый котёнок-космонавт");
  await page.getByLabel("Отправить").click();
  await expect(page.getByTestId("generated-image")).toBeVisible({ timeout: 90_000 });
  await page.getByTestId("generated-image").click();
  await expect(page.getByRole("link", { name: "Скачать" })).toBeVisible();
  await page.locator(".fixed.inset-0").getByRole("button", { name: "×" }).click();

  await page.getByPlaceholder("Сообщение для Celeste").fill("Спроси меня, какой чай я люблю, и предложи варианты карточкой.");
  await page.getByLabel("Отправить").click();
  await expect(page.getByTestId("question-card")).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Другое" }).click();
  await expect(page.getByPlaceholder("Свой ответ")).toBeVisible();

  await page.getByRole("button", { name: "mic" }).click();
  const stop = page.getByRole("button", { name: "Остановить запись" });
  if (await stop.count()) await stop.click();
  await expect(page.getByText("Слушаю")).toHaveCount(0, { timeout: 16_000 });

  await page.getByTestId("edit-message").last().click();
  await expect(page.getByTestId("edit-input")).toBeVisible();
  await page.getByRole("button", { name: "Отмена" }).click();

  await page.getByLabel("Меню").click();
  await page.getByRole("dialog").getByLabel("Удалить чат").click();
  await expect(page.getByRole("dialog").getByText("Удалить этот чат?")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Отмена" }).click();
  await expect(page.getByText("Удалить этот чат?")).toHaveCount(0);
});
