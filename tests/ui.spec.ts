import { test, expect } from "@playwright/test";
test.use({ launchOptions: { executablePath: process.env.CHROMIUM_PATH } });
test("desktop and phone pilot flow", async ({ page }) => {
  test.setTimeout(70000);
  await page.goto("http://127.0.0.1:3000");
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByText("Quick actions")).toBeVisible({ timeout: 25000 });
  await page.screenshot({ path: "/tmp/fo.png" });
  await click("Analyze screenshots");
  await page.locator("input[type=file]").setInputFiles("/tmp/fo.png");
  await click("Remove image");
  await click("Send");
  await expect(page.locator("p[role=alert]")).toContainText(
    "Attach a screenshot",
  );
  await click("Diagnose a campaign");
  await page.locator("summary").click();
  for (const [i, n] of [21, 33, 25, 4, 0].entries())
    await page.locator("input[type=number]").nth(i).fill(String(n));
  await click("Check results");
  await expect(page.getByText(/Check scheduling for 4/)).toBeVisible();
  await click("Send");
  await expect(page.locator("p[role=alert]")).toContainText("offline");
  await page.locator("aside button").filter({ hasText: "Approvals" }).click();
  await click("New request");
  await page.locator("textarea").fill("Pilot example");
  await click("Submit");
  await page.getByText("Pilot example").click();
  await page.locator("textarea").fill("test decision");
  await click("Approve");
  await expect(
    page.getByText("Approved", { exact: true }).first(),
  ).toBeVisible();
  await click("Knowledge base");
  await click("New guide");
  await page.getByPlaceholder("Guide title").fill("Test " + Date.now());
  await page.locator("textarea").fill("Sample");
  await click("Save guide");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Menu");
  await click("New conversation");
  await expect(page.getByText("Quick actions")).toBeVisible();
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
});

test("copy only outbound text, review corrections privately and preview guides", async ({
  page,
  context,
}) => {
  test.setTimeout(60000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const draft = "What does that include?";
  await page.route("**/api/workspace", async (route) => {
    if (route.request().postDataJSON().op === "ask")
      await route.fulfill({
        json: {
          draft,
          answer: draft + "\n\nPrivate reasoning",
          source: "Example guide",
        },
      });
    else await route.continue();
  });
  await page.goto("http://127.0.0.1:3000");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 15000 });
  await page.locator("textarea").fill("Private question");
  await click("Send");
  await click("Copy reply");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(draft);
  await click("Suggest correction");
  await page.locator("textarea").last().fill("Private suggestion");
  await click("Submit");
  await page
    .locator(".ticket")
    .filter({ hasText: "Private question" })
    .first()
    .click();
  await page.locator("textarea").last().fill("Reviewed public wording");
  await click("Mark reviewed");
  await page
    .locator(".ticket")
    .filter({ hasText: "Private question" })
    .first()
    .click();
  await click("Create team guide from response");
  await expect(page.locator("textarea").last()).toHaveValue(
    "Reviewed public wording",
  );
  await click("Close");
  await click("Knowledge base");
  await click("New guide");
  await page
    .getByLabel(/Load a guide/)
    .setInputFiles({
      name: "Scope.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Clarify scope."),
    });
  await expect(page.locator("textarea").last()).toHaveValue("Clarify scope.");
  await expect(page.getByPlaceholder("Guide title")).toHaveValue("Scope");
});
