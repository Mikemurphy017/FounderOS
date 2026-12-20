import { test, expect } from "@playwright/test";
test.use({ launchOptions: { executablePath: process.env.CHROMIUM_PATH } });
test("native signup, invitation and immediate revocation", async ({
  page,
  browser,
}) => {
  test.skip(!process.env.LOCAL_AUTH_TEST, "Requires an isolated test database");
  test.setTimeout(90000);
  const url = "http://127.0.0.1:3000";
  const employee = await browser.newPage();
  await page.goto(url);
  await page.getByLabel("Name", { exact: true }).fill("Pilot");
  await page.getByLabel("Email").fill("owner@example.org");
  await page.getByLabel("New password").fill("example test password 1");
  await page
    .getByLabel("Founder setup code")
    .fill(process.env.FOUNDER_SETUP_CODE!);
  await page.getByRole("button", { name: "Create founder account" }).click();
  await page.getByText("Team & security").click();
  await page.getByPlaceholder("Employee email").fill("member@example.org");
  await page.getByText("Create invitation").click();
  const code = await page.locator("code").innerText();
  await employee.goto(url);
  await employee.getByText("I have an invitation").click();
  await employee.getByLabel("Name", { exact: true }).fill("Teammate");
  await employee.getByLabel("Email").fill("member@example.org");
  await employee.getByLabel("New password").fill("example test password 2");
  await employee.getByLabel("Invitation code").fill(code);
  await employee.getByText("Join workspace").click();
  await expect(employee.getByText("Quick actions")).toBeVisible({
    timeout: 10000,
  });
  await expect(employee.getByText("Team & security")).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Team & security" }).click();
  await expect(page.getByText(/member@example.org · Active/)).toBeVisible();
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByText("Revoke", { exact: true }).click();
  await expect(page.getByText(/Revoked/)).toBeVisible();
  await employee.getByLabel("Refresh").click();
  await expect(employee.getByText("Welcome back")).toBeVisible();
  await page.getByLabel("Close", { exact: true }).click();
  await page.getByText("Sign out").click();
  await expect(page.getByText("Welcome back")).toBeVisible();
  await page.getByLabel("Email").fill("owner@example.org");
  await page.getByLabel("Password").fill("example test password 1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Quick actions")).toBeVisible();
  await employee.close();
});
