import { expect, test } from "@playwright/test";
import {
  NOTES_STORAGE_KEY,
  STANDARD_NOTE_IDS,
  appendToEditor,
  clickAndWaitForClose,
  editorText,
  expectQuickNoteSaved,
  expectResultIds,
  openQuickNoteFromSearch,
  openQuickNoteReusingWindow,
  openQuickSearch,
  openSeededApp,
  pressAndWaitForClose,
  readStoredNotes,
  searchResult,
  waitForReady,
  waitForStoredNotes,
} from "./helpers";

test.describe("quick note capture window", () => {
  test("opens from an empty query with Enter, writes Markdown, autosaves, and syncs to main and search", async ({
    page,
  }) => {
    const seeded = await openSeededApp(page);
    const quickNote = await openQuickNoteFromSearch(page);

    await expect(quickNote).toHaveTitle("New Note · Quick Note");
    await expect(quickNote.getByTestId("quick-note-window")).toBeVisible();
    await expect(quickNote.getByTestId("quick-note-editor")).toBeVisible();
    await expect(quickNote.locator(".md-toolbar")).toHaveCount(0);
    await expect(quickNote.getByTestId("markdown-editor-input")).toBeFocused();
    await expect(
      quickNote.getByTestId("quick-note-save-status"),
    ).toHaveAttribute("data-state", "idle");
    expect(await readStoredNotes(page)).toHaveLength(seeded.length);

    const content = "# Quick capture\n\nA **short** Markdown note.";

    await appendToEditor(quickNote, content);
    await expectQuickNoteSaved(quickNote);

    const stored = await waitForStoredNotes(
      page,
      (notes) =>
        notes.length === seeded.length + 1 &&
        notes.some((note) => note.content === content),
    );
    const created = stored.find((note) => note.content === content)!;

    expect(created.title).toBe("Quick capture");
    expect(created.tags).toEqual([]);
    await expect(quickNote.getByTestId("quick-note-save-status")).toContainText(
      "Saved",
    );

    // The main window refreshes for external quick-note writes without
    // changing which existing note is selected.
    await expect(
      page.getByTestId("note-list-item").filter({ hasText: "Quick capture" }),
    ).toHaveCount(1);
    await expect(
      page.locator(
        '[data-testid="note-list-item"][data-note-id="note-plan"]',
      ),
    ).toHaveAttribute("data-active", "true");

    await clickAndWaitForClose(
      quickNote,
      quickNote.getByTestId("quick-note-close"),
    );
    expect(quickNote.isClosed()).toBe(true);

    // A reopened Quick Search picks up the new note as the newest recent item.
    const searchWindow = await openQuickSearch(page);

    await expectResultIds(searchWindow, [created.id, ...STANDARD_NOTE_IDS]);
    await expect(searchResult(searchWindow, created.id)).toContainText(
      "Quick capture",
    );
    await pressAndWaitForClose(searchWindow, "Escape");
  });

  test("closes an untouched quick note without creating anything and starts a fresh draft next time", async ({
    page,
  }) => {
    await openSeededApp(page);
    let quickNote = await openQuickNoteFromSearch(page);

    await expect(quickNote.getByTestId("markdown-editor-input")).toBeFocused();
    await expect(
      quickNote.getByTestId("quick-note-save-status"),
    ).toHaveAttribute("data-state", "idle");
    await pressAndWaitForClose(quickNote, "Escape");
    expect(quickNote.isClosed()).toBe(true);
    expect(await readStoredNotes(page)).toHaveLength(STANDARD_NOTE_IDS.length);

    // Whitespace alone is still a blank draft and must not create a note.
    quickNote = await openQuickNoteFromSearch(page);
    await appendToEditor(quickNote, "   \n");
    await expect(
      quickNote.getByTestId("quick-note-save-status"),
    ).toHaveAttribute("data-state", "idle");
    expect(await readStoredNotes(page)).toHaveLength(STANDARD_NOTE_IDS.length);

    await clickAndWaitForClose(
      quickNote,
      quickNote.getByTestId("quick-note-close"),
    );
    expect(await readStoredNotes(page)).toHaveLength(STANDARD_NOTE_IDS.length);
  });

  test("flushes pending edits on Escape and makes the note available to search", async ({
    page,
  }) => {
    const seeded = await openSeededApp(page);
    const quickNote = await openQuickNoteFromSearch(page);
    const content = "# Escape flush\n\nSaved while closing";

    await appendToEditor(quickNote, content);
    await pressAndWaitForClose(quickNote, "Escape");
    expect(quickNote.isClosed()).toBe(true);

    const stored = await waitForStoredNotes(
      page,
      (notes) => notes.some((note) => note.content === content),
    );
    const created = stored.find((note) => note.content === content)!;

    expect(stored).toHaveLength(seeded.length + 1);
    expect(created.title).toBe("Escape flush");

    const searchWindow = await openQuickSearch(page);

    await expectResultIds(searchWindow, [created.id, ...STANDARD_NOTE_IDS]);
    await pressAndWaitForClose(searchWindow, "Escape");
  });

  test("reuses the quick-note window and resets to a new blank draft", async ({
    page,
  }) => {
    await openSeededApp(page);
    const quickNote = await openQuickNoteFromSearch(page);
    const firstContent = "# First capture\n\nKeep this note";

    await appendToEditor(quickNote, firstContent);
    await expectQuickNoteSaved(quickNote);

    // Open Quick Search again while the quick-note popup is still alive.
    await openQuickNoteReusingWindow(page, quickNote);

    await expect(
      quickNote.getByTestId("quick-note-save-status"),
    ).toHaveAttribute("data-state", "idle");
    await expect.poll(() => editorText(quickNote)).toBe("");
    await expect(quickNote.getByTestId("markdown-editor-input")).toBeFocused();

    expect(
      (await readStoredNotes(page)).some(
        (note) => note.content === firstContent,
      ),
    ).toBe(true);

    const secondContent = "# Second capture\n\nA separate blank draft";

    await appendToEditor(quickNote, secondContent);
    await expectQuickNoteSaved(quickNote);

    const stored = await waitForStoredNotes(
      page,
      (notes) =>
        notes.some((note) => note.content === firstContent) &&
        notes.some((note) => note.content === secondContent),
    );

    expect(
      stored.filter(
        (note) =>
          note.content === firstContent || note.content === secondContent,
      ),
    ).toHaveLength(2);

    await clickAndWaitForClose(
      quickNote,
      quickNote.getByTestId("quick-note-close"),
    );
    expect(await readStoredNotes(page)).toHaveLength(
      STANDARD_NOTE_IDS.length + 2,
    );
  });

  test("shows a save failure without losing the draft and Retry stores it", async ({
    page,
  }) => {
    await openSeededApp(page);
    const quickNote = await openQuickNoteFromSearch(page);

    // Simulate a full/blocked localStorage for note writes only in this window.
    await quickNote.evaluate((notesKey) => {
      const original = Storage.prototype.setItem;
      const testWindow = window as unknown as {
        __restoreStorage?: () => void;
      };

      testWindow.__restoreStorage = () => {
        Storage.prototype.setItem = original;
      };
      Storage.prototype.setItem = function patchedSetItem(
        key: string,
        value: string,
      ) {
        if (key === notesKey) {
          throw new Error("QuotaExceededError (simulated)");
        }

        return original.call(this, key, value);
      };
    }, NOTES_STORAGE_KEY);

    const draft = "# Offline capture\n\nUnlost Markdown draft";

    await appendToEditor(quickNote, draft);

    await expect(quickNote.getByTestId("quick-note-save-status")).toHaveAttribute(
      "data-state",
      "error",
      { timeout: 8_000 },
    );
    await expect(quickNote.getByTestId("quick-note-error")).toContainText(
      "Couldn't save this note. Your draft is still here.",
    );
    await expect(quickNote.getByTestId("quick-note-retry")).toBeVisible();
    await expect.poll(() => editorText(quickNote)).toContain("Offline capture");
    expect(
      (await readStoredNotes(page)).some((note) => note.content === draft),
    ).toBe(false);

    await quickNote.evaluate(() => {
      (
        window as unknown as { __restoreStorage?: () => void }
      ).__restoreStorage?.();
    });

    await quickNote.getByTestId("quick-note-retry").click();
    await expectQuickNoteSaved(quickNote);
    await expect(quickNote.getByTestId("quick-note-error")).toHaveCount(0);

    const stored = await waitForStoredNotes(
      page,
      (notes) => notes.some((note) => note.content === draft),
    );

    expect(stored.find((note) => note.content === draft)?.title).toBe(
      "Offline capture",
    );

    await clickAndWaitForClose(
      quickNote,
      quickNote.getByTestId("quick-note-close"),
    );
  });

  test("updates an existing capture in place, preserves tags, and recovers from an update failure", async ({
    page,
  }) => {
    await openSeededApp(page);
    const quickNote = await openQuickNoteFromSearch(page);
    const initial = "# Evolving capture\n\nVersion one.";

    await appendToEditor(quickNote, initial);
    await expectQuickNoteSaved(quickNote);

    let stored = await waitForStoredNotes(
      page,
      (notes) => notes.some((note) => note.content === initial),
    );
    const created = stored.find((note) => note.content === initial)!;

    expect(stored).toHaveLength(STANDARD_NOTE_IDS.length + 1);

    // Tag the note from the main window while the quick-note window is alive.
    await page
      .locator(`[data-testid="note-list-item"][data-note-id="${created.id}"]`)
      .click();
    await expect(page.getByTestId("workspace-title")).toHaveText(
      "Evolving capture",
    );

    const tagInput = page.getByTestId("tag-input");

    await tagInput.fill("quick");
    await tagInput.press("Enter");
    await waitForStoredNotes(
      page,
      (notes) =>
        notes.find((note) => note.id === created.id)?.tags.includes("quick") ===
        true,
      "tag added from the main window should persist",
    );

    // Block storage in the quick-note window, then save a second version.
    await quickNote.evaluate((notesKey) => {
      const original = Storage.prototype.setItem;
      const testWindow = window as unknown as {
        __restoreStorage?: () => void;
      };

      testWindow.__restoreStorage = () => {
        Storage.prototype.setItem = original;
      };
      Storage.prototype.setItem = function patchedSetItem(
        key: string,
        value: string,
      ) {
        if (key === notesKey) {
          throw new Error("QuotaExceededError (simulated)");
        }

        return original.call(this, key, value);
      };
    }, NOTES_STORAGE_KEY);

    const updated = `${initial}\n\nVersion two.`;

    await appendToEditor(quickNote, "\n\nVersion two.");

    await expect(quickNote.getByTestId("quick-note-save-status")).toHaveAttribute(
      "data-state",
      "error",
      { timeout: 8_000 },
    );
    await expect(quickNote.getByTestId("quick-note-error")).toContainText(
      "Couldn't save this note",
    );
    await expect.poll(() => editorText(quickNote)).toContain("Version two.");

    stored = await readStoredNotes(page);
    expect(stored.find((note) => note.id === created.id)?.content).toBe(initial);
    expect(stored).toHaveLength(STANDARD_NOTE_IDS.length + 1);

    // Closing while the save is still failing must keep the window and draft.
    await quickNote.keyboard.press("Escape");
    await expect(quickNote.getByTestId("quick-note-error")).toBeVisible();
    await expect.poll(() => quickNote.isClosed()).toBe(false);
    await expect.poll(() => editorText(quickNote)).toContain("Version two.");

    // Restore storage and retry: content updates in place and tags stay intact.
    await quickNote.evaluate(() => {
      (
        window as unknown as { __restoreStorage?: () => void }
      ).__restoreStorage?.();
    });

    await quickNote.getByTestId("quick-note-retry").click();
    await expectQuickNoteSaved(quickNote);
    await expect(quickNote.getByTestId("quick-note-error")).toHaveCount(0);

    stored = await waitForStoredNotes(
      page,
      (notes) =>
        notes.find((note) => note.id === created.id)?.content === updated,
      "second version should update the same note",
    );

    const persisted = stored.find((note) => note.id === created.id)!;

    expect(persisted.tags).toEqual(["quick"]);
    expect(persisted.title).toBe("Evolving capture");
    expect(stored).toHaveLength(STANDARD_NOTE_IDS.length + 1);
    await expect(page.getByTestId("tag-chip")).toHaveCount(1);
    await expect(
      page.locator(`[data-testid="note-list-item"][data-note-id="${created.id}"]`),
    ).toHaveAttribute("data-active", "true");

    await clickAndWaitForClose(
      quickNote,
      quickNote.getByTestId("quick-note-close"),
    );
  });

  test("Open in main saves and selects the quick note in the main window", async ({
    page,
  }) => {
    await openSeededApp(page);
    const quickNote = await openQuickNoteFromSearch(page);
    const content =
      "# Capture then continue\n\nOpened from the quick note window";

    await appendToEditor(quickNote, content);
    await expectQuickNoteSaved(quickNote);

    const quickClosed = quickNote.waitForEvent("close");

    await quickNote
      .getByTestId("quick-note-open-main")
      .click({ timeout: 5_000 })
      .catch(() => undefined);
    await quickClosed;

    await expect(page).toHaveURL(/[?&]window=main/);
    await waitForReady(page);
    await expect(page).not.toHaveURL(/editNote=/);
    await expect(page.getByTestId("workspace-title")).toHaveText(
      "Capture then continue",
    );
    await expect.poll(() => editorText(page)).toContain(content);

    const created = (await readStoredNotes(page)).find(
      (note) => note.content === content,
    )!;

    await expect(
      page.locator(
        `[data-testid="note-list-item"][data-note-id="${created.id}"]`,
      ),
    ).toHaveAttribute("data-active", "true");
  });
});
