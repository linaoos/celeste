import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function signUp(page: Page) {
  const email = `ybot.routine.${Date.now()}.${Math.random().toString(16).slice(2)}@mailinator.com`;
  await page.goto("/sign-up");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill("YbotSmoke-2027!");
  await page.getByRole("button", { name: "Зарегистрироваться" }).click();
  await page.waitForURL(/\/onboarding/, { timeout: 20_000 });
  await page.getByRole("button", { name: "Пропустить" }).click();
  await page.waitForURL(/\/chat/);
  await expect(page.getByPlaceholder("Напишите сообщение…")).toBeVisible();
}

test("create a routine from chat, test it, pause it, and open history", async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await signUp(page);
  await page.getByPlaceholder("Напишите сообщение…").fill(
    "Создай рутину: каждый будний день в 8 утра присылай сводку новостей про ИИ",
  );
  await page.getByLabel("Отправить").click();
  await expect(page.getByTestId("routine-card")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("save-routine").click();
  await expect(page.getByText("Рутина сохранена.")).toBeVisible({ timeout: 15_000 });

  await page.goto("/automations");
  await expect(page.getByTestId("routine-usage")).toContainText("из 30");
  await expect(page.getByTestId("routine-item")).toBeVisible();
  await expect(page.getByTestId("routine-next")).toContainText("Следующий запуск");

  await page.getByTestId("routine-test").click();
  await expect(page.getByTestId("routine-usage")).not.toContainText("Запусков сегодня: 0", { timeout: 20_000 });
  await page.getByTestId("routine-history").click();
  await expect(page.getByTestId("routine-history-list")).toBeVisible();
  await expect(page.getByTestId("routine-history-list")).toContainText(/Готово|Выполняется|В очереди|Ошибка|Ждёт подтверждения/, { timeout: 90_000 });

  await page.getByTestId("routine-pause").click();
  await expect(page.getByText("На паузе")).toBeVisible();

  const hydration = errors.filter((text) => /418|hydrat/i.test(text));
  expect(hydration, hydration.join("\n")).toEqual([]);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("automations has no hydration errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await signUp(page);
  await page.goto("/automations");
  await expect(page.getByTestId("routine-usage")).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await expect(page.getByTestId("routine-usage")).toBeVisible();
  expect(errors.filter((text) => /418|hydrat/i.test(text)), errors.join("\n")).toEqual([]);
});

test("a keyed GET finishes with one result message", async ({ page }) => {
  test.setTimeout(180_000);
  await signUp(page);
  await page.goto("/settings");
  await page.getByTestId("key-name").fill("HTTPBIN");
  await page.getByTestId("key-value").fill("routine-secret");
  await page.getByTestId("key-save").click();
  await expect(page.getByText("HTTPBIN")).toBeVisible();
  await page.goto("/automations");
  await page.getByTestId("routine-name").fill("Заголовки");
  await page.getByTestId("routine-instruction").fill(
    "Сделай один GET запрос на https://httpbin.org/headers. Передай secret_name HTTPBIN. Верни HTTP статус и значение заголовка Authorization из ответа. Не повторяй запрос.",
  );
  await page.getByTestId("routine-save").click();
  await page.getByTestId("routine-test").click();
  await page.getByTestId("routine-history").click();
  await expect(page.getByTestId("routine-history-list")).toContainText("Готово", { timeout: 120_000 });
  await page.getByRole("link", { name: "Открыть результат" }).click();
  await expect(page.getByTestId("assistant-message").last()).toBeVisible();
  await expect(page.getByTestId("assistant-message").last()).not.toHaveText("");
  await expect(page.locator("body")).not.toContainText("routine-secret");
  await expect(page.getByTestId("assistant-message").last()).toContainText("[скрыто: HTTPBIN]");

  const leaked = await page.evaluate(async () => {
    const secret = "routine-secret";
    const encoded = btoa(secret);
    const url = "https://udncafnqdbjlasdhdwiu.supabase.co";
    const key = "sb_publishable_iWgsWnBVKHoRMrWS4yftzQ_g5XYuU9z";
    const cookie = document.cookie.split("; ").find((item) => item.includes("auth-token"));
    const raw = cookie ? decodeURIComponent(cookie.split("=").slice(1).join("=")) : "";
    const parsed = raw.startsWith("base64-") ? JSON.parse(atob(raw.slice(7))) : JSON.parse(raw || "null");
    const token = parsed?.access_token as string | undefined;
    if (!token) return "missing session";
    const headers = { apikey: key, Authorization: "Bearer " + token };
    const [runs, messages] = await Promise.all([
      fetch(url + "/rest/v1/routine_runs?select=checkpoints,error", { headers }).then((response) => response.text()),
      fetch(url + "/rest/v1/web_messages?select=content,payload", { headers }).then((response) => response.text()),
    ]);
    const blob = runs + messages;
    if (blob.includes(secret) || blob.includes(encoded) || blob.includes("Bearer routine-secret")) return blob.slice(0, 200);
    return "";
  });
  expect(leaked).toBe("");
});

test("approving a POST runs it once and posts a result", async ({ page }) => {
  test.setTimeout(180_000);
  await signUp(page);
  await page.goto("/automations");
  await page.getByTestId("routine-name").fill("Запись");
  await page.getByTestId("routine-instruction").fill(
    "Сделай один POST запрос на https://httpbin.org/post с JSON {\"ok\":true}. После ответа напиши итог. Не повторяй запрос.",
  );
  await page.getByTestId("routine-save").click();
  await page.getByTestId("routine-test").click();
  await page.getByTestId("routine-history").click();
  await expect(page.getByTestId("routine-history-list")).toContainText("Ждёт подтверждения", { timeout: 90_000 });
  await page.getByRole("link", { name: "Открыть результат" }).count();
  await page.goto("/chat");
  await expect(page.getByPlaceholder("Напишите сообщение…")).toBeVisible({ timeout: 20_000 });
  if (!(await page.getByTestId("approval-card").isVisible())) {
    if (await page.getByLabel("Меню").isVisible()) await page.getByLabel("Меню").click();
    await page.getByRole("button", { name: /Запись/ }).locator("visible=true").click();
    await page.keyboard.press("Escape");
  }
  await expect(page.getByTestId("approval-card")).toBeVisible({ timeout: 20_000 });
  await page.getByTestId("approve-approval").click();
  await expect(page.getByTestId("approval-resolved")).toHaveText("Одобрено", { timeout: 20_000 });
  await page.reload();
  await expect(page.getByTestId("approval-resolved")).toHaveText("Одобрено", { timeout: 20_000 });
  await expect(page.getByTestId("approve-approval")).toHaveCount(0);
  await expect(page.getByTestId("assistant-message").last()).toContainText("200", { timeout: 120_000 });
});

test("a routine run past the daily limit is marked and shown", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await signUp(page);
  await page.goto("/automations");
  await page.getByTestId("routine-name").fill("Лимит");
  await page.getByTestId("routine-instruction").fill("Ответь одним словом: готово");
  await page.getByTestId("routine-save").click();
  await expect(page.getByTestId("routine-item")).toBeVisible();
  const usage = await page.getByTestId("routine-usage").innerText();
  const max = Number(usage.match(/из (\d+)/)?.[1] ?? "30");
  test.skip(max !== 1, "daily limit is not lowered for this run");

  await page.getByTestId("routine-test").click();
  await expect(page.getByTestId("routine-usage")).toContainText("1 из 1", { timeout: 20_000 });
  await page.getByTestId("routine-history").click();
  await expect(page.getByTestId("routine-history-list")).toContainText("Готово", { timeout: 90_000 });
  await page.getByTestId("routine-test").click();
  await expect(page.getByTestId("routine-history-list")).toContainText("Лимит", { timeout: 20_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});
