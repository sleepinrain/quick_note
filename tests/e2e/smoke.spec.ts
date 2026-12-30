import { expect, test } from "@playwright/test";

/**
 * Smoke test: proves the browser (Edge by default) launches and that the Vite
 * dev server serves the v0.2 three-column Quick Note application.
 */
test.describe("smoke", () => {
  test("main window mounts the v0.2 three-column shell", async ({ page }) => {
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
    await expect(page.getByTestId("app-shell")).toHaveAttribute(
      "data-sidebar-collapsed",
      "false",
    );
    await expect(page.getByTestId("app-sidebar")).toBeVisible();
    await expect(page.getByTestId("note-column")).toBeVisible();
    await expect(page.getByTestId("workspace-pane")).toBeVisible();
    await expect(page.getByTestId("database-status")).toHaveAttribute(
      "data-status",
      "ready",
    );
    await expect(page.getByTestId("note-list")).toBeVisible();
    await expect(page.getByTestId("empty-state")).toHaveAttribute(
      "data-empty-mode",
      "no-notes",
    );
    await expect(page.getByTestId("empty-create-note")).toBeVisible();
    await expect(page.getByTestId("sidebar-tags-empty")).toBeVisible();
    await expect(page.getByTestId("all-notes")).toHaveAttribute(
      "aria-current",
      "page",
    );

    // v0.1's separate title/content/tag text fields are gone.
    await expect(page.getByTestId("note-title-input")).toHaveCount(0);
    await expect(page.getByTestId("note-content-input")).toHaveCount(0);
    await expect(page.getByTestId("note-tags-input")).toHaveCount(0);
    await expect(page.getByTestId("markdown-editor")).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });
});
