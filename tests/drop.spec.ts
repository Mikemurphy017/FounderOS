import { test, expect } from "@playwright/test";
test.use({ launchOptions: { executablePath: process.env.CHROMIUM_PATH } });
test("drop screenshots in every composer and reopen saved images", async ({
  page,
}) => {
  test.setTimeout(100000);
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 8000 });
  const messages: any[] = [];
  await page.route("**/api/workspace", async (route) => {
    const body = route.request().postDataJSON();
    if (body.op === "ask") {
      messages.push(body);
      await route.fulfill({ json: { answer: "Pilot analysis" } });
    } else await route.continue();
  });
  await page.goto("http://127.0.0.1:3000");
  await expect(page.getByText("Quick actions")).toBeVisible({ timeout: 30000 });
  const target = page.locator("textarea:visible").last();
  const drop = async (n = 1) => {
    const transfer = await page.evaluateHandle((count) => {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d")!;
      context.fillText("Sample screenshot", 20, 30);
      const data = new DataTransfer();
      const bytes = Uint8Array.from(
        atob(canvas.toDataURL().split(",")[1]),
        (v) => v.charCodeAt(0),
      );
      for (let i = 0; i < count; i++)
        data.items.add(new File([bytes], "screen.png", { type: "image/png" }));
      return data;
    }, n);
    await target.dispatchEvent("dragover", { dataTransfer: transfer });
    await expect(page.locator(".dragging")).toHaveCount(1);
    await target.dispatchEvent("drop", { dataTransfer: transfer });
    await transfer.dispose();
  };
  const preview = page.getByRole("button", { name: "Preview screenshot 1" });
  for (const tab of [
    "Ask Mike",
    "Screenshots",
    "Campaigns",
    "Reply assistant",
  ]) {
    await click(tab);
    await drop();
    await expect(preview).toBeVisible();
    await click("Send");
    await expect(page.getByText("Pilot analysis")).toBeVisible();
    expect(messages.at(-1).mode).toBe(tab);
    expect(messages.at(-1).images[0]).toMatch(/^data:image\/png/);
  }
  await drop(4);
  await expect(page.getByText(/Choose up to three/)).toBeVisible();
  await click("Suggest correction");
  await expect(page.getByLabel("Original AI answer")).toHaveValue(
    "Pilot analysis",
  );
  await expect(target).toHaveValue("");
  await target.fill("Try another opening");
  await drop();
  await expect(preview).toBeVisible();
  await click("Submit");
  await expect(page.locator(".ticket").first()).toBeVisible();
  await page.locator(".ticket").first().click();
  await expect(page.locator(".prose").first()).toContainText(
    "Original AI answer Pilot analysis Suggested correction Try another opening",
  );
  await click("Close");
  await click("New request");
  await drop();
  await expect(preview).toBeVisible();
  await click("Submit");
  await page
    .locator(".ticket")
    .filter({ hasText: "See attached screenshot" })
    .first()
    .click();
  await expect(preview).toBeVisible();
  await drop();
  await expect(preview).toHaveCount(2);
  await click("Approve");
  await page
    .locator(".ticket")
    .filter({ hasText: "See attached screenshot" })
    .first()
    .click();
  await expect(preview).toHaveCount(2);
  await click("Close");
  await click("Knowledge base");
  await click("New guide");
  const title = "Attachment test " + Date.now();
  await page.getByPlaceholder("Guide title").fill(title);
  await target.fill("Description");
  await drop();
  await expect(preview).toBeVisible();
  await click("Save guide");
  await click(title);
  await click("Preview screenshot 1");
  await click("Close preview");
  await click("Edit guide");
  await click("Remove image");
  await drop(2);
  await expect(
    page.getByRole("button", { name: "Preview screenshot 2" }),
  ).toBeVisible();
  await click("Save guide");
  await click(title);
  await expect(
    page.getByRole("button", { name: "Preview screenshot 2" }),
  ).toBeVisible();
});
