import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const chromePath = process.env.CHROME_PATH || "/usr/local/bin/google-chrome";

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  use: {
    baseURL: process.env.YBOT_BASE_URL || "http://127.0.0.1:3000",
    launchOptions: existsSync(chromePath) ? { executablePath: chromePath } : undefined,
  },
});
