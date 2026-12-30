import { expect, test } from "@playwright/test";
import type { Note } from "../../src/types/note";
import {
  STANDARD_NOTE_IDS,
  clickAndWaitForClose,
  editorText,
  expectListOrder,
  expectStoredNote,
  makeNote,
  makeRichNote,
  makeStandardNotes,
  minutesAgo,
  openPreviewFromSearch,
  openQuickSearch,
  openSeededApp,
  readStoredNotes,
  searchResult,
  setEditorContent,
  waitForReady,
  waitForStoredNotes,
} from "./helpers";

function makePreviewNotes(): Note[] {
  return [
    ...makeStandardNotes(),
    makeRichNote(),
    makeNote({
      id: "note-title-only",
      title: "Just a title",
      content: "# Just a title",
      tags: [],
      createdAt: minutesAgo(70),
      updatedAt: minutesAgo(6),
    }),
  ];
}

const PREVIEW_NOTE_IDS = [
  ...STANDARD_NOTE_IDS,
  "note-rich",
  "note-title-only",
];

test.describe("note preview window (v0.2)", () => {
  test("opens from a search result with derived title, tags, updated time and rendered Markdown (leading H1 hidden)", async ({
    page,
  }) => {
    const notes = makePreviewNotes();
    const plan = notes.find((note) => note.id === "note-plan")!;

    await openSeededApp(page, notes);
    const preview = await openPreviewFromSearch(page, "note-plan");

    await expect(preview).toHaveTitle("Note Preview · Quick Note");
    await expect(preview).toHaveURL(/[?&]window=note-preview/);
    await expect(preview).toHaveURL(/[?&]noteId=note-plan/);
    await expect(preview.getByTestId("note-preview-window")).toBeVisible();
    await expect(preview.getByTestId("preview-card")).toBeVisible();
    await expect(preview.getByTestId("preview-title")).toHaveText(
      "Project plan",
    );
    await expect(
      preview.getByTestId("preview-tags").locator(".tag-chip"),
    ).toHaveText(["#work", "#ideas"]);

    const updated = preview.getByTestId("preview-updated");

    await expect(updated).toContainText("Updated");
    await expect(updated.locator("time")).toHaveAttribute(
      "datetime",
      plan.updatedAt,
    );
    await expect(updated.locator("time")).not.toHaveText("");

    const content = preview.getByTestId("preview-content");

    await expect(content).toHaveAttribute("data-empty", "false");
    await expect(content.locator(".markdown-body h1")).toHaveCount(0);
    await expect(content.locator(".markdown-body strong")).toHaveText("beta");

    const rendered = await content.innerText();

    expect(rendered).toContain("Alpha beta");
    expect(rendered).toContain("Second line");
    expect(rendered).toContain("Milk and honey");
    // The title heading is hidden because the preview header already shows it.
    expect(rendered).not.toContain("Project plan");

    await expect(preview.getByTestId("preview-edit")).toBeEnabled();
    await expect(preview.getByTestId("preview-empty")).toHaveCount(0);

    await clickAndWaitForClose(preview, preview.getByTestId("preview-close"));
    expect(preview.isClosed()).toBe(true);
  });

  test("renders Markdown features and hands external link clicks to the OS browser", async ({
    page,
  }) => {
    await openSeededApp(page, makePreviewNotes());
    const preview = await openPreviewFromSearch(page, "note-rich");

    await expect(preview.getByTestId("preview-title")).toHaveText("Rich note");

    const content = preview.getByTestId("preview-content");

    await expect(content).toHaveAttribute("data-empty", "false");
    await expect(content.locator(".markdown-body h1")).toHaveCount(0);

    const heading = content.locator(".markdown-body h2");

    await expect(heading).toHaveText("Details");
    await expect(heading).toHaveAttribute("id", "details");
    await expect(content.locator(".markdown-body strong")).toHaveText("bold");
    await expect(content.locator(".markdown-body em")).toHaveText("italic");
    await expect(content.locator(".markdown-body p code")).toHaveText(
      "inline code",
    );

    const checkboxes = content.locator(".task-list-item-checkbox");

    await expect(checkboxes).toHaveCount(2);
    expect(await checkboxes.nth(0).isChecked()).toBe(true);
    expect(await checkboxes.nth(0).isDisabled()).toBe(true);
    expect(await checkboxes.nth(1).isChecked()).toBe(false);
    expect(await checkboxes.nth(1).isDisabled()).toBe(true);

    await expect(content.locator(".md-table-scroll table")).toHaveCount(1);
    await expect(
      content.locator(".md-table-scroll .md-align-center"),
    ).toHaveCount(2);

    const code = content.locator(".md-code-block code.hljs.language-js");

    await expect(code).toHaveCount(1);
    await expect(code.locator(".hljs-keyword")).toContainText("const");
    await expect(content.locator(".markdown-body blockquote")).toContainText(
      "A quote",
    );
    await expect(content.locator(".markdown-body hr")).toHaveCount(1);

    const link = content.locator(
      '.markdown-body a[href="https://example.com/docs"]',
    );

    await expect(link).toHaveText("External");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer nofollow");

    // External link clicks are intercepted and opened through window.open
    // (the browser fallback of openExternalUrl); no navigation/popup occurs.
    await preview.evaluate(() => {
      const testWindow = window as unknown as { __opened?: string[] };

      testWindow.__opened = [];
      window.open = ((url?: string | URL) => {
        testWindow.__opened?.push(String(url));
        return null;
      }) as typeof window.open;
    });

    const pagesBefore = page.context().pages().length;

    await link.click();
    await expect
      .poll(() =>
        preview.evaluate(
          () => (window as unknown as { __opened?: string[] }).__opened,
        ),
      )
      .toEqual(["https://example.com/docs"]);
    expect(page.context().pages()).toHaveLength(pagesBefore);
    await expect(preview).toHaveURL(/[?&]noteId=note-rich/);

    await clickAndWaitForClose(preview, preview.getByTestId("preview-close"));
  });

  test("shows the empty preview placeholder for a title-only note while keeping the title", async ({
    page,
  }) => {
    await openSeededApp(page, makePreviewNotes());
    const preview = await openPreviewFromSearch(page, "note-title-only");

    await expect(preview.getByTestId("preview-title")).toHaveText(
      "Just a title",
    );

    const content = preview.getByTestId("preview-content");

    await expect(content).toHaveAttribute("data-empty", "true");
    await expect(content.getByTestId("markdown-preview-empty")).toHaveText(
      "Nothing to preview yet.",
    );
    await expect(content.locator(".markdown-body")).toHaveCount(0);
    await expect(preview.getByTestId("preview-edit")).toBeEnabled();
    await expect(preview.getByTestId("preview-empty")).toHaveCount(0);

    await clickAndWaitForClose(preview, preview.getByTestId("preview-close"));
  });

  test("reuses a single preview window when another note is opened", async ({
    page,
  }) => {
    await openSeededApp(page, makePreviewNotes());
    const preview = await openPreviewFromSearch(page, "note-plan");

    await expect(preview.getByTestId("preview-title")).toHaveText(
      "Project plan",
    );
    await expect(preview.getByTestId("preview-content")).toContainText(
      "Milk and honey",
    );

    // Open Quick Search again from the main window while the preview stays open.
    await page.bringToFront();
    const searchWindow = await openQuickSearch(page);

    await expect(
      searchResult(searchWindow, "note-shopping"),
    ).toBeVisible();

    const searchClosed = searchWindow.waitForEvent("close");

    // Clicking another result must navigate the existing preview window
    // instead of opening a second preview window.
    await searchResult(searchWindow, "note-shopping")
      .click({ timeout: 5_000 })
      .catch(() => undefined);
    await searchClosed;

    await expect(preview.getByTestId("preview-title")).toHaveText(
      "Shopping list",
    );
    await expect(preview.getByTestId("preview-content")).toContainText(
      "Milk, eggs and bread",
    );
    await expect(
      preview.getByTestId("preview-tags").locator(".tag-chip"),
    ).toHaveText(["#personal", "#todo"]);
    await expect(preview).toHaveURL(/[?&]noteId=note-shopping/);
    await expect(preview.getByTestId("preview-title")).not.toHaveText(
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

  test("refreshes automatically when the note is edited or tagged in the main window", async ({
    page,
  }) => {
    await openSeededApp(page, makePreviewNotes());
    const preview = await openPreviewFromSearch(page, "note-plan");

    await expect(preview.getByTestId("preview-title")).toHaveText(
      "Project plan",
    );
    await expect(
      preview.getByTestId("preview-tags").locator(".tag-chip"),
    ).toHaveText(["#work", "#ideas"]);

    await page.bringToFront();
    await expect(page.getByTestId("workspace-title")).toHaveText(
      "Project plan",
    );

    const newContent = "# Project plan updated\n\nNew **strong** body";

    await setEditorContent(page, newContent);
    await expect(page.getByTestId("workspace-title")).toHaveText(
      "Project plan updated",
    );

    const tagInput = page.getByTestId("tag-input");

    await tagInput.fill("urgent");
    await tagInput.press("Enter");
    await expect(
      page.locator('[data-testid="tag-chip"][data-tag="urgent"]'),
    ).toBeVisible();

    await waitForStoredNotes(
      page,
      (notes) => {
        const note = notes.find((item) => item.id === "note-plan");
        return (
          note !== undefined &&
          note.content === newContent &&
          note.tags.join("|") === "work|ideas|urgent"
        );
      },
      "edited content and tags should be persisted",
    );
    await expectStoredNote(page, "note-plan", {
      title: "Project plan updated",
    });

    const stored = (await readStoredNotes(page)).find(
      (note) => note.id === "note-plan",
    )!;

    // The preview window picks up the changes through notes-changed.
    await expect(preview.getByTestId("preview-title")).toHaveText(
      "Project plan updated",
    );
    await expect(
      preview.getByTestId("preview-tags").locator(".tag-chip"),
    ).toHaveText(["#work", "#ideas", "#urgent"]);

    const content = preview.getByTestId("preview-content");

    await expect(content.locator(".markdown-body strong")).toHaveText("strong");
    await expect(content).toContainText("New strong body");
    await expect(content).not.toContainText("Milk and honey");
    await expect(preview.getByTestId("preview-updated").locator("time")).toHaveAttribute(
      "datetime",
      stored.updatedAt,
    );

    await clickAndWaitForClose(preview, preview.getByTestId("preview-close"));
  });

  test("shows an unavailable state after the note is deleted and can be closed from it", async ({
    page,
  }) => {
    await openSeededApp(page, makePreviewNotes());
    const preview = await openPreviewFromSearch(page, "note-plan");

    await expect(preview.getByTestId("preview-title")).toHaveText(
      "Project plan",
    );

    await page.bringToFront();
    await expect(page.getByTestId("workspace-title")).toHaveText(
      "Project plan",
    );
    await page.getByTestId("delete-note").click();
    await waitForStoredNotes(
      page,
      (notes) => !notes.some((note) => note.id === "note-plan"),
      "the note should be deleted from storage",
    );

    // Main window selects the next note.
    await expect(page.getByTestId("workspace-title")).toHaveText(
      "Shopping list",
    );

    // Preview switches to the missing-note state.
    const empty = preview.getByTestId("preview-empty");

    await expect(empty).toBeVisible();
    await expect(empty).toHaveAttribute("data-empty-kind", "missing");
    await expect(empty).toContainText("This note is no longer available.");
    await expect(preview.getByTestId("preview-card")).toHaveCount(0);
    await expect(preview.getByTestId("preview-edit")).toBeDisabled();

    await clickAndWaitForClose(
      preview,
      preview.getByTestId("preview-empty-close"),
    );
    expect(preview.isClosed()).toBe(true);
  });

  test("Edit in main window selects the note and clears search and tag filters", async ({
    page,
  }) => {
    await openSeededApp(page, makePreviewNotes());
    const preview = await openPreviewFromSearch(page, "note-plan");

    await expect(preview.getByTestId("preview-title")).toHaveText(
      "Project plan",
    );

    // Put a search + tag filter on the main window before jumping back to it.
    await page.bringToFront();
    await page.getByTestId("note-search").fill("milk");
    await expectListOrder(page, ["note-plan", "note-shopping"]);
    await page
      .locator('[data-testid="tag-sidebar-item"][data-tag="work"]')
      .click();
    await expectListOrder(page, ["note-plan"]);
    await expect(page.getByTestId("note-search")).toHaveValue("milk");
    await expect(page.getByTestId("active-tag-filters")).toBeVisible();

    await preview.bringToFront();
    await preview.getByTestId("preview-edit").click();

    // Browser fallback reuses the existing main window: it navigates to
    // /?window=main&editNote=<id> and then clears the editNote parameter.
    await expect(page).toHaveURL(/[?&]window=main/);
    await expect(page).not.toHaveURL(/editNote=/);
    await waitForReady(page);

    await expect(page.getByTestId("note-search")).toHaveValue("");
    await expect(page.getByTestId("active-tag-filters")).toHaveCount(0);
    await expect(page.getByTestId("note-list-item")).toHaveCount(
      PREVIEW_NOTE_IDS.length,
    );
    await expectListOrder(page, PREVIEW_NOTE_IDS);
    await expect(
      page.locator('[data-testid="note-list-item"][data-note-id="note-plan"]'),
    ).toHaveAttribute("aria-current", "true");
    await expect(page.getByTestId("workspace-title")).toHaveText(
      "Project plan",
    );
    await expect.poll(() => editorText(page)).toContain("# Project plan");

    // No extra main window was created; the preview remains open on the note.
    expect(page.context().pages()).toHaveLength(2);
    expect(
      page
        .context()
        .pages()
        .filter((candidate) => candidate.url().includes("window=main")),
    ).toHaveLength(1);
    await expect(preview.getByTestId("preview-card")).toBeVisible();
    await expect(preview.getByTestId("preview-title")).toHaveText(
      "Project plan",
    );
  });
});
