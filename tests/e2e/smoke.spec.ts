import { expect, test } from "@playwright/test";

/**
 * Smoke test: proves the browser (Edge by default) launches and that the Vite
 * dev server serves the real Quick Note application, not just the HTML shell.
 */
test.describe("smoke", () => {
  test("main window mounts the Quick Note app", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    const response = await page.goto("/");

    expect(response, "navigation should produce a response").not.toBeNull();
    expect(response?.ok(), "dev server should answer with a 2xx status").toBe(
      true,
    );
    await expect(page).toHaveTitle("Quick Note");
    await expect(page.locator("#root > *").first()).toBeVisible();
    await expect(page.getByTestId("app-shell")).toBeVisible();
    await expect(page.getByTestId("database-status")).toHaveAttribute(
      "data-status",
      "ready",
    );
    await expect(page.getByTestId("note-list")).toBeVisible();
    await expect(page.getByTestId("empty-state")).toHaveAttribute(
      "data-empty-mode",
      "no-notes",
    );
    expect(pageErrors).toEqual([]);
  });
});
