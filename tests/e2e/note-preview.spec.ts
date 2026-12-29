import { expect, test } from "@playwright/test";
import {
  STANDARD_NOTE_IDS,
  clickAndWaitForClose,
  expectResultIds,
  openPreviewFromSearch,
  openQuickSearch,
  openSeededApp,
  readStoredNotes,
  searchResult,
  waitForReady,
} from "./helpers";

test.describe("note preview window", () => {
  test("opens from a search result with title, tags, updated time and line breaks", async ({
    page,
  }) => {
    const notes = await openSeededApp(page);
    const plan = notes.find((note) => note.id === "note-plan")!;
    const preview = await openPreviewFromSearch(page, "note-plan");

    await expect(preview).toHaveTitle("Note Preview · Quick Note");
    await expect(preview).toHaveURL(/[?&]window=note-preview/);
    await expect(preview).toHaveURL(/[?&]noteId=note-plan/);
    await expect(preview.getByTestId("note-preview-window")).toBeVisible();
    await expect(preview.getByTestId("preview-card")).toBeVisible();
    await expect(preview.locator(".preview-title")).toHaveText("Project plan");

    const tags = preview.getByTestId("preview-tags");

    await expect(tags.locator(".tag-chip")).toHaveText(["#work", "#ideas"]);

    const updated = preview.getByTestId("preview-updated");

    await expect(updated).toContainText("Updated");
    await expect(updated.locator("time")).toHaveAttribute(
      "datetime",
      plan.updatedAt,
    );
    await expect(updated.locator("time")).not.toHaveText("");

    const content = preview.getByTestId("preview-content");

    // The CSS uses white-space: pre-wrap, so innerText keeps the real line breaks.
    expect(await content.innerText()).toBe(
      "Alpha beta\nSecond line\nMilk and honey",
    );
    await expect(preview.getByTestId("preview-edit")).toBeEnabled();
    await expect(preview.getByTestId("preview-empty")).toHaveCount(0);

    await clickAndWaitForClose(preview, preview.getByTestId("preview-close"));
    expect(preview.isClosed()).toBe(true);
  });

  test("reuses a single preview window when another note is opened", async ({
    page,
  }) => {
    await openSeededApp(page);
    const preview = await openPreviewFromSearch(page, "note-plan");

    await expect(preview.locator(".preview-title")).toHaveText("Project plan");
    await expect(preview.getByTestId("preview-content")).toContainText(
      "Milk and honey",
    );

    // Open Quick Search again from the main window while the preview stays open.
    await page.bringToFront();
    const searchWindow = await openQuickSearch(page);

    await expectResultIds(searchWindow, STANDARD_NOTE_IDS);

    const searchClosed = searchWindow.waitForEvent("close");

    // Clicking another result must navigate the existing preview window
    // instead of opening a second preview window.
    await searchResult(searchWindow, "note-shopping")
      .click({ timeout: 5_000 })
      .catch(() => undefined);
    await searchClosed;

    await expect(preview.locator(".preview-title")).toHaveText("Shopping list");
    await expect(preview.getByTestId("preview-content")).toHaveText(
      "Milk, eggs and bread",
    );
    await expect(
      preview.getByTestId("preview-tags").locator(".tag-chip"),
    ).toHaveText(["#personal", "#todo"]);
    await expect(preview).toHaveURL(/[?&]noteId=note-shopping/);
    await expect(preview.locator(".preview-title")).not.toHaveText(
      "Project plan",
    );

    const previewPages = page
      .context()
      .pages()
      .filter((candidate) => candidate.url().includes("window=note-preview"));

    expect(previewPages).toHaveLength(1);
    expect(previewPages[0]).toBe(preview);
    expect(preview.isClosed()).toBe(false);

    await clickAndWaitForClose(preview, preview.getByTestId("preview-close"));
  });

  test("refreshes automatically when the note is edited in the main window", async ({
    page,
  }) => {
    await openSeededApp(page);
    const preview = await openPreviewFromSearch(page, "note-plan");

    await expect(preview.locator(".preview-title")).toHaveText("Project plan");
    await expect(
      preview.getByTestId("preview-tags").locator(".tag-chip"),
    ).toHaveText(["#work", "#ideas"]);

    await page.bringToFront();
    await expect(page.getByTestId("note-title-input")).toHaveValue(
      "Project plan",
    );

    await page
      .getByTestId("note-title-input")
      .fill("Project plan — updated");
    await page.getByTestId("note-content-input").click();
    await page
      .getByTestId("note-content-input")
      .fill("Alpha beta\nSecond line\nMilk and honey\nFourth line");
    await page.getByTestId("note-tags-input").click();
    await page.getByTestId("note-tags-input").fill("work, ideas, urgent");
    await page.getByTestId("note-tags-input").press("Enter");

    const expectedContent =
      "Alpha beta\nSecond line\nMilk and honey\nFourth line";

    await expect
      .poll(async () => {
        const note = (await readStoredNotes(page)).find(
          (candidate) => candidate.id === "note-plan",
        );

        return note
          ? { title: note.title, content: note.content, tags: note.tags }
          : null;
      })
      .toEqual({
        title: "Project plan — updated",
        content: expectedContent,
        tags: ["work", "ideas", "urgent"],
      });

    // The preview window (opened from Quick Search) picks up the changes
    // through the notes-changed broadcast without any manual refresh.
    await expect(preview.locator(".preview-title")).toHaveText(
      "Project plan — updated",
    );
    await expect(
      preview.getByTestId("preview-tags").locator(".tag-chip"),
    ).toHaveText(["#work", "#ideas", "#urgent"]);
    expect(
      await preview.getByTestId("preview-content").innerText(),
    ).toBe(expectedContent);

    const stored = (await readStoredNotes(page)).find(
      (note) => note.id === "note-plan",
    )!;

    await expect(
      preview.getByTestId("preview-updated").locator("time"),
    ).toHaveAttribute("datetime", stored.updatedAt);

    await clickAndWaitForClose(preview, preview.getByTestId("preview-close"));
  });

  test("shows an unavailable state after the note is deleted and can be closed from it", async ({
    page,
  }) => {
    await openSeededApp(page);
    const preview = await openPreviewFromSearch(page, "note-plan");

    await expect(preview.locator(".preview-title")).toHaveText("Project plan");

    await page.bringToFront();
    await expect(
      page.locator(
        '[data-testid="note-list-item"][data-note-id="note-plan"]',
      ),
    ).toHaveAttribute("aria-current", "true");

    await page.getByTestId("delete-note").click();
    await expect
      .poll(async () => (await readStoredNotes(page)).map((note) => note.id))
      .toEqual(["note-shopping", "note-reading", "note-workout"]);

    // Main window selects the next note.
    await expect(
      page.locator(
        '[data-testid="note-list-item"][data-note-id="note-shopping"]',
      ),
    ).toHaveAttribute("aria-current", "true");
    await expect(page.getByTestId("note-title-input")).toHaveValue(
      "Shopping list",
    );

    // Preview switches to the missing-note state.
    const empty = preview.getByTestId("preview-empty");

    await expect(empty).toBeVisible();
    await expect(empty).toHaveAttribute("data-empty-kind", "missing");
    await expect(empty).toContainText("This note is no longer available.");
    await expect(preview.getByTestId("preview-card")).toHaveCount(0);
    await expect(preview.getByTestId("preview-edit")).toBeDisabled();

    // The empty state's close button closes the script-opened popup.
    await clickAndWaitForClose(
      preview,
      preview.getByTestId("preview-empty-close"),
    );
    expect(preview.isClosed()).toBe(true);
  });

  test("Edit in main window selects the note and clears an active search", async ({
    page,
  }) => {
    await openSeededApp(page);
    const preview = await openPreviewFromSearch(page, "note-plan");

    await expect(preview.locator(".preview-title")).toHaveText("Project plan");

    // Put an active search on the main window before jumping back to it.
    await page.bringToFront();
    await page.getByTestId("note-search").fill("milk");
    await expect(page.getByTestId("note-list-item")).toHaveCount(2);

    await preview.bringToFront();
    await preview.getByTestId("preview-edit").click();

    // Browser fallback reuses the existing main window: it navigates to
    // /?window=main&editNote=<id> and then clears the editNote parameter.
    await expect(page).toHaveURL(/[?&]window=main/);
    await expect(page).not.toHaveURL(/editNote=/);
    await waitForReady(page);

    await expect(page.getByTestId("note-search")).toHaveValue("");
    await expect(page.getByTestId("note-list-item")).toHaveCount(4);
    await expect(
      page.locator(
        '[data-testid="note-list-item"][data-note-id="note-plan"]',
      ),
    ).toHaveAttribute("aria-current", "true");
    await expect(page.getByTestId("note-title-input")).toHaveValue(
      "Project plan",
    );
    await expect(page.getByTestId("note-content-input")).toHaveValue(
      "Alpha beta\nSecond line\nMilk and honey",
    );

    // No extra main window was created; the preview remains open on the note.
    expect(page.context().pages()).toHaveLength(2);
    expect(
      page
        .context()
        .pages()
        .filter((candidate) => candidate.url().includes("window=main")),
    ).toHaveLength(1);
    await expect(preview.getByTestId("preview-card")).toBeVisible();
    await expect(preview.locator(".preview-title")).toHaveText("Project plan");
  });
});
