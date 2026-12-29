import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: "http://127.0.0.1:4175", viewport: { width: 1440, height: 900 } },
  projects: ["chromium", "firefox", "webkit"].map((browserName, i) => ({
    name: browserName,
    use: {
      baseURL: `http://127.0.0.1:${4175 + i}`,
      browserName: browserName as "chromium" | "firefox" | "webkit",
    },
  })),
  webServer: {
    command: "node scripts/test-server.ts",
    port: 4175,
    timeout: 300000,
    reuseExistingServer: false,
  },
  workers: 2,
  reporter: process.env.QA_DIR
    ? [
        ["list"],
        ["json", { outputFile: process.env.QA_DIR + "/browser.json" }],
        ["html", { outputFolder: process.env.QA_DIR + "/browser", open: "never" }],
      ]
    : "list",
});
