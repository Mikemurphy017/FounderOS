import { test, expect } from "@playwright/test";
test.use({ launchOptions: { executablePath: process.env.CHROMIUM_PATH } });
test("guide pack preview, save, reload and repeat", async ({ page }) => {
  test.setTimeout(75000);
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 25000 });
  const file = {
    name: "sample.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "FounderOS-guides-v1",
        team: [{ title: "Sample handoff", body: "Team example." }],
        founderOnly: [{ title: "Private decisions", body: "Private example." }],
      }),
    ),
  };
  await page.goto("http://127.0.0.1:3000");
  await click("Knowledge base");
  const upload = () =>
    page.getByLabel("Import guides", { exact: true }).setInputFiles(file);
  await upload();
  await click("Cancel");
  await expect(page.getByText("Sample handoff")).toHaveCount(0);
  await upload();
  await click("Import new guides");
  await expect(page.getByRole("status")).toContainText(
    "Added 1 team guides and 1 private guides",
  );
  await page.reload();
  await click("Knowledge base");
  await click("Sample handoff");
  await expect(page.getByText("Team example.")).toBeVisible();
  await click("Close");
  await page.getByText(/Only you · 1 private/).click();
  await page.getByText("Private decisions").click();
  await expect(page.getByText("Private example.")).toBeVisible();
  await upload();
  await click("Import new guides");
  await expect(page.getByRole("status")).toContainText("Skipped 2");
});
