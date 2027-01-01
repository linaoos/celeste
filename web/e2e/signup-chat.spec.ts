import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test("password sign-up lands in chat and gets a reply", async ({ page }) => {
  const email = `ybot.smoke.${Date.now()}@mailinator.com`;
  const password = "YbotSmoke-2027!";

  await page.goto("/sign-up");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: "Зарегистрироваться" }).click();
  await page.waitForURL(/\/onboarding/, { timeout: 20_000 });
  await page.getByRole("button", { name: "Пропустить" }).click();
  await page.waitForURL(/\/chat/);
  await expect(page.locator("header")).toBeVisible();
  await expect(page.getByText("Слушаю")).toHaveCount(0);
  await expect(page.getByPlaceholder("Спроси Celeste")).toBeVisible();

  const composer = page.getByPlaceholder("Спроси Celeste");
  await composer.fill("Ответь одним коротким словом: привет");
  await page.getByLabel("Отправить").click();

  const reply = page.getByTestId("assistant-message").last();
  await expect(reply).toBeVisible({ timeout: 60_000 });
  await expect(reply).not.toHaveText("");
  await expect(page.getByText("Не получилось получить ответ")).toHaveCount(0);
  await expect(page.getByText("Нужно войти, чтобы получить ответ")).toHaveCount(0);
  await expect(page.getByText("Слушаю")).toHaveCount(0);

  await page.getByLabel("Меню").click();
  await page.getByRole("button", { name: "Добавить бота" }).click();
  await page.getByRole("button", { name: "Сохранить" }).click();
  await expect(page.getByText("Привет! Я Нова")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Я Celeste")).toHaveCount(0);
  await expect(page.getByPlaceholder("Спроси Нова")).toBeVisible();
  await expect(page.getByText("Слушаю")).toHaveCount(0);
});
