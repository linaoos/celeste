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
  await expect(page.getByText("Селеста", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Привет! Я Селеста")).toBeVisible();
  await expect(page.getByText("Celeste")).toHaveCount(0);
  await page.getByRole("button", { name: "Другое" }).click();
  await expect(page.getByPlaceholder("Свой ответ")).toBeVisible();
  await page.getByPlaceholder("Свой ответ").fill("Луна");
  await page.getByRole("button", { name: "Отправить" }).click();
  await expect(page.getByText("С чего начнём")).toBeVisible();
  await expect(page.getByTestId("onboarding-chip")).toHaveText("Луна");
  await expect(page.getByPlaceholder("Свой ответ")).toHaveCount(0);
  await page.getByRole("button", { name: "Назад" }).click();
  await page.getByRole("button", { name: "Другое" }).click();
  await page.getByPlaceholder("Свой ответ").fill("Ари");
  await page.getByRole("button", { name: "Отправить" }).click();
  await page.getByRole("button", { name: "Пропустить" }).click();
  await page.waitForURL(/\/chat/);
  await expect(page.getByRole("img", { name: "Ари" })).toBeVisible();
  await expect(page.getByTestId("bot-name")).toHaveCount(0);
  await expect(page.getByText("Слушаю")).toHaveCount(0);
  await expect(page.getByPlaceholder("Напишите сообщение…")).toBeVisible();
  await expect(page.getByText("Привет! Я Ари")).toBeVisible();
  await expect(page.getByTestId("chat-stamp")).not.toHaveText("");

  await page.goto("/onboarding");
  await page.waitForURL(/\/chat/);

  const composer = page.getByPlaceholder("Напишите сообщение…");
  await composer.fill("Ответь одним коротким словом: привет");
  await page.getByLabel("Отправить").click();

  const reply = page.getByTestId("assistant-message").last();
  await expect(reply).toBeVisible({ timeout: 60_000 });
  await expect(reply).not.toHaveText("");
  await expect(page.getByText("Не получилось получить ответ")).toHaveCount(0);
  await expect(page.getByText("Слушаю")).toHaveCount(0);

  await page.getByLabel("Меню").click();
  await expect(page.getByRole("dialog").getByText("Ответь одним коротким словом")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Ари" }).click();
  await page.getByRole("button", { name: "more" }).click();
  await page.locator('input[maxlength="24"]').fill("Вега");
  await page.locator("button").filter({ hasText: /^Сохранить$/ }).click();
  await expect(page.getByRole("img", { name: "Вега" })).toBeVisible();
  await page.getByRole("button", { name: "more" }).click();
  await page.locator('input[maxlength="24"]').fill("Нова");
  await page.locator("button").filter({ hasText: /^Сохранить$/ }).click();
  await expect(page.getByText("Привет! Я Нова")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Привет! Я Вега")).toHaveCount(0);

  await page.getByLabel("Меню").click();
  await page.getByRole("button", { name: "Добавить бота" }).click();
  await page.locator('input[maxlength="24"]').fill("Мира");
  await page.locator("button").filter({ hasText: /^Сохранить$/ }).click();
  await expect(page.getByText("Привет! Я Мира")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Я Celeste")).toHaveCount(0);
  await expect(page.getByPlaceholder("Напишите сообщение…")).toBeVisible();

  const hydration = errors.filter((text) => /418|hydrat/i.test(text));
  expect(hydration, hydration.join("\n")).toEqual([]);
});

test("a sources reply has no console errors", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await signUp(page);
  await page.getByRole("button", { name: "Пропустить" }).click();
  await page.waitForURL(/\/chat/);
  await page.getByPlaceholder("Напишите сообщение…").fill("Какая сегодня дата? Коротко, с веб-поиском.");
  await page.getByLabel("Отправить").click();
  await expect(page.getByTestId("sources-pill").last()).toBeVisible({ timeout: 90_000 });
  await page.getByTestId("sources-pill").last().click();
  await expect(page.getByTestId("sources-sheet")).toBeVisible();
  await page.waitForTimeout(1500);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("a multi-select question keeps both picks until confirm", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route("**/api/chat", async (route) => {
    const body = route.request().postDataJSON() as { input?: string };
    const input = String(body.input ?? "");
    const payload = input.includes("Яблоко, Груша")
      ? [{ delta: "Записала оба фрукта." }, { done: true, text: "Записала оба фрукта." }]
      : [{ question: { title: "Какие фрукты взять?", options: ["Яблоко", "Груша", "Слива"], multi: true } }];
    await route.fulfill({
      status: 200,
      headers: { "content-type": "text/event-stream" },
      body: payload.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
    });
  });

  await signUp(page);
  await page.getByRole("button", { name: "Пропустить" }).click();
  await page.waitForURL(/\/chat/);
  await page.getByPlaceholder("Напишите сообщение…").fill("Спроси, какие фрукты взять, и разреши выбрать несколько.");
  await page.getByLabel("Отправить").click();
  await expect(page.getByTestId("question-card")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Выберите все подходящие варианты")).toBeVisible();
  await page.getByRole("button", { name: "Яблоко" }).click();
  await page.getByRole("button", { name: "Груша" }).click();
  await expect(page.getByTestId("question-confirm")).toBeEnabled();
  await expect(page.getByTestId("user-bubble")).toHaveCount(1);
  await page.reload();
  await expect(page.getByTestId("question-card")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Выберите все подходящие варианты")).toBeVisible();
  await page.getByRole("button", { name: "Яблоко" }).click();
  await page.getByRole("button", { name: "Груша" }).click();
  await page.getByTestId("question-confirm").click();
  await expect(page.getByTestId("user-bubble").last()).toContainText("Яблоко, Груша");
  await expect(page.getByTestId("assistant-message").last()).toContainText("Записала оба фрукта.", { timeout: 20_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("attachments, drawing, questions, mic, edit, and delete", async ({ page }) => {
  test.setTimeout(240_000);
  await signUp(page);
  await page.getByRole("button", { name: "Пропустить" }).click();
  await page.waitForURL(/\/chat/);
  await expect(page.getByPlaceholder("Напишите сообщение…")).toBeVisible();
  await expect(page.getByText("Привет! Я Селеста")).toBeVisible();

  await page.getByTestId("file-input").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Секретный код из файла: ORBIT-42"),
  });
  await expect(page.getByTestId("pending-file")).toBeVisible();
  await page.getByPlaceholder("Напишите сообщение…").fill("Какой код написан в файле? Ответь только кодом.");
  await page.getByLabel("Отправить").click();
  await expect(page.getByTestId("assistant-message").last()).toContainText("ORBIT-42", { timeout: 60_000 });

  await page.getByPlaceholder("Напишите сообщение…").fill("Нарисуй картинку: милый котёнок-космонавт");
  await page.getByLabel("Отправить").click();
  await expect(page.getByTestId("generated-image")).toBeVisible({ timeout: 90_000 });
  await page.getByTestId("generated-image").click();
  await expect(page.getByRole("link", { name: "Скачать" })).toBeVisible();
  await page.locator(".fixed.inset-0").getByRole("button", { name: "Закрыть" }).click();

  await page.getByPlaceholder("Напишите сообщение…").fill("Спроси меня, какой чай я люблю, и предложи варианты карточкой.");
  await page.getByLabel("Отправить").click();
  await expect(page.getByTestId("question-card")).toBeVisible({ timeout: 60_000 });
  const choice = page.getByTestId("question-card").locator("button").filter({ hasNotText: "×" }).first();
  const choiceText = (await choice.locator("span").last().innerText()).trim();
  await choice.click();
  if (await page.getByTestId("question-confirm").count()) await page.getByTestId("question-confirm").click();
  await expect(page.locator("section").getByText(choiceText, { exact: true })).toBeVisible();
  await expect(page.getByTestId("assistant-message").last()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("question-card")).toHaveCount(0, { timeout: 60_000 });

  await page.getByRole("button", { name: "mic" }).click();
  const stop = page.getByRole("button", { name: "Остановить запись" });
  if (await stop.count()) await stop.click();
  await expect(page.getByText("Слушаю")).toHaveCount(0, { timeout: 16_000 });
  await expect(page.getByText("Не удалось открыть голосовой режим")).toHaveCount(0);

  await expect(page.getByTestId("copy-message")).toHaveCount(0);
  await page.getByTestId("user-bubble").last().click();
  await expect(page.getByTestId("copy-message")).toBeVisible();
  await page.getByPlaceholder("Напишите сообщение…").click();
  await expect(page.getByTestId("copy-message")).toHaveCount(0);

  await page.getByLabel("Меню").click();
  await page.getByRole("dialog").getByLabel("Удалить чат").click();
  await expect(page.getByRole("dialog").getByText("Удалить этот чат?")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Отмена" }).click();
  await expect(page.getByText("Удалить этот чат?")).toHaveCount(0);
  await page.getByRole("dialog").getByRole("button", { name: "Закрыть" }).click();

  await page.getByPlaceholder("Напишите сообщение…").fill("Сделай простую HTML-анимацию: прыгающий мячик");
  await page.getByLabel("Отправить").click();
  await expect(page.getByTestId("live-preview")).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId("file-card")).toBeVisible();
  await expect(page.getByText("не могу создавать или возвращать HTML")).toHaveCount(0);

  await page.getByPlaceholder("Напишите сообщение…").fill("Напиши очень длинный рассказ на 400 слов про море.");
  await page.getByLabel("Отправить").click();
  await expect(page.getByLabel("Стоп")).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByLabel("Стоп").click();
  await expect(page.getByText("Остановлено").or(page.getByTestId("assistant-message").last()).first()).toBeVisible({ timeout: 15_000 });
  await page.reload();
  await expect(page.getByText("Остановлено").or(page.getByTestId("assistant-message").last()).first()).toBeVisible({ timeout: 15_000 });
});

test("composer keeps ten attachments and the sidebar scrolls", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: "Пропустить" }).click();
  await page.waitForURL(/\/chat/);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.getByTestId("file-input").setInputFiles(
    Array.from({ length: 10 }, (_, index) => ({ name: `shot-${index + 1}.png`, mimeType: "image/png", buffer: png })),
  );
  await expect(page.getByTestId("pending-file").locator("img")).toHaveCount(10);
  await expect(page.getByLabel("Открыть").first()).toBeVisible();
  await page.getByLabel("Меню").click();
  const scroller = page.getByRole("dialog").getByTestId("sidebar-scroll");
  await expect(scroller).toBeVisible();
  const overflow = await scroller.evaluate((node) => getComputedStyle(node).overflowY);
  expect(overflow === "auto" || overflow === "scroll").toBeTruthy();
});

test("a new bot keeps a long instruction and memory facts can be edited", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: "Пропустить" }).click();
  await page.waitForURL(/\/chat/);
  await page.getByLabel("Меню").click();
  await page.getByRole("button", { name: "Добавить бота" }).click();
  await page.getByRole("button", { name: "Редактор" }).click();
  await page.getByTestId("save-bot").click();
  await expect(page.getByTestId("bot-pill")).toContainText("Мира");
  await page.getByRole("button", { name: "more" }).click();
  await page.getByTestId("bot-instruction-input").fill("Редактируй тексты коротко. Это длинная инструкция без лимита в сорок символов.");
  await page.getByTestId("save-bot").click();
  await page.waitForTimeout(800);
  await page.reload();
  await page.getByLabel("Меню").click();
  await page.getByRole("dialog").getByRole("button", { name: "Мира" }).click();
  await page.getByRole("button", { name: "more" }).click();
  await expect(page.getByTestId("bot-instruction-input")).toHaveValue(/сорок символов/);
  await page.getByTestId("open-memory").click();
  await page.getByTestId("memory-draft").fill("Любимый чай — улун");
  await page.getByTestId("memory-save").click();
  await expect(page.getByTestId("memory-item")).toContainText("улун");
  await page.getByRole("button", { name: "Изменить" }).click();
  await page.getByTestId("memory-draft").fill("Любимый чай — улун, без сахара");
  await page.getByTestId("memory-save").click();
  await expect(page.getByTestId("memory-item")).toContainText("без сахара");
  await page.getByRole("button", { name: "Удалить" }).click();
  await expect(page.getByText("Пока нет сохранённых фактов.")).toBeVisible();
});
