import { expect, test } from "@playwright/test";
import {
  NOTES_STORAGE_KEY,
  appendToEditor,
  editorInput,
  editorText,
  expectEditorSaved,
  expectListOrder,
  expectStoredNote,
  focusEditorAtEnd,
  makeNote,
  minutesAgo,
  openApp,
  openSeededApp,
  readStoredNotes,
  waitForReady,
  waitForStoredNotes,
} from "./helpers";

test.describe("main window v0.2", () => {
  test("three-column shell, sidebar toggle, no title input; create → Markdown → derived title → live split preview → autosave → reload persistence", async ({
    page,
  }) => {
    await openApp(page);

    // Three columns and collapsible sidebar.
    await expect(page.getByTestId("app-sidebar")).toBeVisible();
    await expect(page.getByTestId("note-column")).toBeVisible();
    await expect(page.getByTestId("workspace-pane")).toBeVisible();
    await expect(page.getByTestId("app-shell")).toHaveAttribute(
      "data-sidebar-collapsed",
      "false",
    );

    await page.getByTestId("toggle-sidebar").click();
    await expect(page.getByTestId("app-shell")).toHaveAttribute(
      "data-sidebar-collapsed",
      "true",
    );
    await expect(page.getByTestId("app-sidebar")).toBeHidden();
    await expect(page.getByTestId("toggle-sidebar")).toHaveAttribute(
      "aria-label",
      "Show sidebar",
    );
    await page.getByTestId("toggle-sidebar").click();
    await expect(page.getByTestId("app-sidebar")).toBeVisible();
    await expect(page.getByTestId("app-shell")).toHaveAttribute(
      "data-sidebar-collapsed",
      "false",
    );

    // v0.1's title/content/tag text inputs no longer exist.
    await expect(
      page.locator(
        '[data-testid="note-title-input"], [data-testid="note-content-input"], [data-testid="note-tags-input"]',
      ),
    ).toHaveCount(0);
    await expect(page.getByTestId("empty-state")).toHaveAttribute(
      "data-empty-mode",
      "no-notes",
    );
    await expect(page.getByTestId("empty-create-note")).toBeVisible();
    await expect(page.getByTestId("note-list-empty")).toHaveText(
      "No notes yet.",
    );

    // New note: derived placeholder title, split view, editor focused, empty preview.
    await page.getByTestId("new-note").click();
    await expect(page.getByTestId("workspace-title")).toHaveText(
      "Untitled note",
    );
    await expect(page.getByTestId("note-list-item")).toHaveCount(1);
    const noteId = await page
      .getByTestId("note-list-item")
      .getAttribute("data-note-id");
    expect(noteId).toBeTruthy();
    await expect(page.getByTestId("note-editor")).toHaveAttribute(
      "data-view",
      "split",
    );
    await expect(page.getByTestId("editor-view-split")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.locator(".markdown-editor .cm-content")).toBeFocused();
    await expect(page.getByTestId("markdown-preview")).toHaveAttribute(
      "data-empty",
      "true",
    );
    await expect(page.getByTestId("markdown-preview-empty")).toHaveText(
      "Nothing to preview yet.",
    );
    await expect(page.getByTestId("markdown-preview")).toHaveAttribute(
      "aria-label",
      "Markdown preview",
    );

    const content = [
      "# Fresh Idea",
      "",
      "Write **bold** text.",
      "",
      "- [ ] task one",
      "- [x] done task",
      "",
      "| Name | Value |",
      "| --- | --- |",
      "| a | 1 |",
      "",
      "```js",
      "const x = 1;",
      "```",
      "",
      "> quote",
    ].join("\n");

    await page.keyboard.insertText(content);

    // Derived title updates immediately in the workspace header and note list.
    await expect(page.getByTestId("workspace-title")).toHaveText("Fresh Idea");
    await expect(
      page.locator('[data-testid="note-list-item"] .note-item-title'),
    ).toHaveText("Fresh Idea");
    await expect(
      page.locator('[data-testid="note-list-item"] .note-item-excerpt'),
    ).toContainText("Write bold text.");

    // Live preview: leading title H1 is hidden, Markdown body is rendered.
    const preview = page.getByTestId("markdown-preview");

    await expect(preview).toHaveAttribute("data-empty", "false");
    await expect(preview.locator(".markdown-body h1")).toHaveCount(0);
    await expect(preview.locator(".markdown-body strong")).toHaveText("bold");
    await expect(preview.locator(".markdown-body blockquote")).toContainText(
      "quote",
    );
    await expect(preview.locator(".md-table-scroll table")).toHaveCount(1);
    await expect(
      preview.locator(".md-code-block code.hljs.language-js"),
    ).toHaveCount(1);
    const checkboxes = preview.locator(".task-list-item-checkbox");

    await expect(checkboxes).toHaveCount(2);
    expect(await checkboxes.nth(0).isChecked()).toBe(false);
    expect(await checkboxes.nth(1).isChecked()).toBe(true);
    expect(await checkboxes.nth(1).isDisabled()).toBe(true);

    // 600ms debounce writes the note; the saved state is reflected in the UI.
    await waitForStoredNotes(
      page,
      (notes) =>
        notes.some(
          (note) =>
            note.id === noteId &&
            note.content === content &&
            note.title === "Fresh Idea",
        ),
      "new note should be persisted with derived title and Markdown content",
    );
    await expectStoredNote(page, noteId!, {
      title: "Fresh Idea",
      content,
      tags: [],
    });
    await expectEditorSaved(page);
    await expect(page.getByTestId("editor-save-status")).toContainText(
      "Up to date",
    );
    await expect(page.getByTestId("database-status")).toHaveAttribute(
      "data-status",
      "ready",
    );

    // Reload: note, title, content and rendered preview all come back.
    await page.reload();
    await waitForReady(page);
    await expect(page.getByTestId("note-list-item")).toHaveCount(1);
    await expect(page.getByTestId("note-list-item")).toHaveAttribute(
      "data-note-id",
      noteId!,
    );
    await expect(
      page.locator('[data-testid="note-list-item"] .note-item-title'),
    ).toHaveText("Fresh Idea");
    await expect(page.getByTestId("workspace-title")).toHaveText("Fresh Idea");
    await expect(page.getByTestId("note-editor")).toHaveAttribute(
      "data-view",
      "split",
    );
    await expect.poll(() => editorText(page)).toBe(content);
    await expect(preview).toHaveAttribute("data-empty", "false");
    await expect(preview.locator(".markdown-body strong")).toHaveText("bold");
    await expect(preview.locator(".task-list-item-checkbox")).toHaveCount(2);
    await expect(page.getByTestId("markdown-preview-empty")).toHaveCount(0);
  });

  test("toolbar and keyboard shortcuts format Markdown and persist", async ({
    page,
  }) => {
    const note = makeNote({
      id: "note-format",
      title: "Formatting",
      content: "# Formatting\n\nhello world\n\n- alpha\n- beta",
      tags: [],
      createdAt: minutesAgo(20),
      updatedAt: minutesAgo(1),
    });

    await openSeededApp(page, [note]);
    await expect(page.getByTestId("workspace-title")).toHaveText("Formatting");
    await expect(page.locator(".md-toolbar-button")).toHaveCount(13);

    const input = editorInput(page);

    // Toolbar bold on a keyboard selection; focus stays in the editor.
    await focusEditorAtEnd(page);
    await page.keyboard.insertText("\n\nboldme");
    for (let index = 0; index < 6; index += 1) {
      await page.keyboard.press("Shift+ArrowLeft");
    }
    await page.getByTestId("format-bold").click();
    await expect.poll(() => editorText(page)).toContain("**boldme**");
    await expect(page.locator(".markdown-body strong")).toHaveText("boldme");
    expect(
      await page.evaluate(() =>
        document.activeElement?.classList.contains("cm-content"),
      ),
    ).toBe(true);

    // Ctrl+I italic on a keyboard selection.
    await page.keyboard.press("Control+End");
    await page.keyboard.insertText("\n\nitalicme");
    for (let index = 0; index < 8; index += 1) {
      await page.keyboard.press("Shift+ArrowLeft");
    }
    await page.keyboard.press("Control+i");
    await expect.poll(() => editorText(page)).toContain("*italicme*");
    await expect(page.locator(".markdown-body em")).toHaveText("italicme");

    // Ctrl+K wraps the selection as a link and selects the "url" placeholder.
    await page.keyboard.press("Control+End");
    await page.keyboard.insertText("\n\nlinkme");
    for (let index = 0; index < 6; index += 1) {
      await page.keyboard.press("Shift+ArrowLeft");
    }
    await page.keyboard.press("Control+k");
    await expect.poll(() => editorText(page)).toContain("[linkme](url)");
    await page.keyboard.insertText("https://example.com");
    await expect
      .poll(() => editorText(page))
      .toContain("[linkme](https://example.com)");
    await expect(
      page.locator('.markdown-body a[href="https://example.com"]'),
    ).toHaveText("linkme");

    // Toolbar H2 on the current line.
    await page.keyboard.press("Control+End");
    await page.keyboard.insertText("\n\nSection title");
    await page.getByTestId("format-h2").click();
    await expect.poll(() => editorText(page)).toContain("## Section title");
    await expect(page.locator(".markdown-body h2")).toHaveText("Section title");

    // Toolbar task list on the current line.
    await page.keyboard.press("Control+End");
    await page.keyboard.insertText("\n\ntask item");
    await page.getByTestId("format-task-list").click();
    await expect.poll(() => editorText(page)).toContain("- [ ] task item");
    await expect(
      page.locator(".markdown-body .task-list-item-checkbox"),
    ).toHaveCount(1);

    // Undo / redo of a typing transaction.
    await page.keyboard.press("Control+End");
    await page.keyboard.insertText(" undome");
    await expect.poll(() => editorText(page)).toContain("undome");
    await page.keyboard.press("Control+z");
    await expect.poll(() => editorText(page)).not.toContain("undome");
    await page.keyboard.press("Control+y");
    await expect.poll(() => editorText(page)).toContain("undome");

    // Ctrl+S flushes immediately (no browser save dialog).
    await page.keyboard.press("Control+s");

    const saved = await waitForStoredNotes(
      page,
      (notes) => {
        const stored = notes.find((item) => item.id === "note-format");
        return (
          stored !== undefined &&
          ["**boldme**", "*italicme*", "[linkme](https://example.com)", "## Section title", "- [ ] task item", "undome"].every(
            (marker) => stored.content.includes(marker),
          )
        );
      },
      "all formatted Markdown should be persisted",
    );

    expect(saved.find((item) => item.id === "note-format")?.title).toBe(
      "Formatting",
    );
    await expectEditorSaved(page);
    await expect(page.getByTestId("database-status")).toHaveAttribute(
      "data-status",
      "ready",
    );
    // Focus remained usable for further typing after all toolbar clicks.
    await input.click();
    await expect(input).toBeFocused();
  });

  test("switches between split, edit-only and preview-only views", async ({
    page,
  }) => {
    const planContent = "# Project plan\n\nAlpha **beta**\nSecond line";
    const notes = [
      makeNote({
        id: "note-plan",
        title: "Project plan",
        content: planContent,
        tags: ["work"],
        createdAt: minutesAgo(20),
        updatedAt: minutesAgo(1),
      }),
    ];

    await openSeededApp(page, notes);

    const noteEditor = page.getByTestId("note-editor");
    const preview = page.getByTestId("markdown-preview");

    await expect(noteEditor).toHaveAttribute("data-view", "split");
    await expect(page.getByTestId("editor-pane")).toBeVisible();
    await expect(page.getByTestId("preview-pane")).toBeVisible();
    await expect(page.getByTestId("markdown-editor")).toBeVisible();
    await expect(preview).toBeVisible();
    await expect(page.getByTestId("editor-view-split")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.getByTestId("editor-view-edit").click();
    await expect(noteEditor).toHaveAttribute("data-view", "edit");
    await expect(page.getByTestId("editor-view-edit")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByTestId("editor-pane")).toBeVisible();
    await expect(page.getByTestId("markdown-editor")).toBeVisible();
    await expect(page.getByTestId("preview-pane")).toHaveCount(0);
    await expect(page.getByTestId("markdown-preview")).toHaveCount(0);
    await expect.poll(() => editorText(page)).toBe(planContent);

    await page.getByTestId("editor-view-preview").click();
    await expect(noteEditor).toHaveAttribute("data-view", "preview");
    await expect(page.getByTestId("editor-view-preview")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByTestId("editor-pane")).toHaveCount(0);
    await expect(page.getByTestId("markdown-editor")).toHaveCount(0);
    await expect(page.getByTestId("preview-pane")).toBeVisible();
    await expect(page.getByTestId("markdown-preview")).toBeVisible();
    await expect(preview.locator(".markdown-body h1")).toHaveCount(0);
    await expect(preview.locator(".markdown-body strong")).toHaveText("beta");
    await expect(preview.locator(".markdown-body")).toContainText(
      "Second line",
    );

    await page.getByTestId("editor-view-split").click();
    await expect(noteEditor).toHaveAttribute("data-view", "split");
    await expect(page.getByTestId("markdown-editor")).toBeVisible();
    await expect(page.getByTestId("markdown-preview")).toBeVisible();
    await expect.poll(() => editorText(page)).toBe(planContent);
  });

  test("flushes pending edits before switching notes and deletes down to the empty state", async ({
    page,
  }) => {
    const now = Date.now();
    const notes = [
      makeNote(
        {
          id: "note-c",
          title: "Gamma",
          content: "# Gamma\n\nGamma body",
          tags: ["work"],
          createdAt: minutesAgo(30, now),
          updatedAt: minutesAgo(1, now),
        },
        now,
      ),
      makeNote(
        {
          id: "note-b",
          title: "Beta",
          content: "# Beta\n\nBeta body",
          tags: [],
          createdAt: minutesAgo(40, now),
          updatedAt: minutesAgo(2, now),
        },
        now,
      ),
      makeNote(
        {
          id: "note-a",
          title: "Alpha",
          content: "# Alpha\n\nAlpha body",
          tags: [],
          createdAt: minutesAgo(50, now),
          updatedAt: minutesAgo(3, now),
        },
        now,
      ),
    ];

    await openSeededApp(page, notes);
    await expectListOrder(page, ["note-c", "note-b", "note-a"]);
    await expect(page.getByTestId("workspace-title")).toHaveText("Gamma");

    // Type, then switch immediately (before the 600ms debounce): blur + switch must flush.
    await appendToEditor(page, "\n\nunsaved-draft");
    await page
      .locator('[data-testid="note-list-item"][data-note-id="note-b"]')
      .click();
    await expect(page.getByTestId("workspace-title")).toHaveText("Beta");
    await waitForStoredNotes(
      page,
      (stored) =>
        stored
          .find((note) => note.id === "note-c")
          ?.content.includes("unsaved-draft") === true,
      "the pending Gamma draft should be flushed before switching notes",
    );

    // Switch back: the flushed draft is still there.
    await page
      .locator('[data-testid="note-list-item"][data-note-id="note-c"]')
      .click();
    await expect(page.getByTestId("workspace-title")).toHaveText("Gamma");
    await expect.poll(() => editorText(page)).toContain("unsaved-draft");

    // Delete the middle note (Beta): the next note (Alpha) becomes selected.
    await page
      .locator('[data-testid="note-list-item"][data-note-id="note-b"]')
      .click();
    await expect(page.getByTestId("workspace-title")).toHaveText("Beta");
    await page.getByTestId("delete-note").click();
    await expect(page.getByTestId("workspace-title")).toHaveText("Alpha");
    await expectListOrder(page, ["note-c", "note-a"]);
    await waitForStoredNotes(
      page,
      (stored) =>
        stored.map((note) => note.id).join(",") === "note-c,note-a",
      "Beta should be removed from storage",
    );

    // Delete the last note (Alpha): the previous note (Gamma) becomes selected.
    await page.getByTestId("delete-note").click();
    await expect(page.getByTestId("workspace-title")).toHaveText("Gamma");
    await expectListOrder(page, ["note-c"]);
    await waitForStoredNotes(
      page,
      (stored) => stored.map((note) => note.id).join(",") === "note-c",
      "Alpha should be removed from storage",
    );

    // Delete the final note: empty state everywhere.
    await page.getByTestId("delete-note").click();
    await expect(page.getByTestId("note-list-item")).toHaveCount(0);
    await expect(page.getByTestId("note-list-empty")).toHaveText(
      "No notes yet.",
    );
    await expect(page.getByTestId("empty-state")).toHaveAttribute(
      "data-empty-mode",
      "no-notes",
    );
    await expect(page.getByTestId("empty-create-note")).toBeVisible();
    await expect(page.getByTestId("workspace-pane")).toContainText(
      "Start with a quick note.",
    );
    await expect(page.getByTestId("note-editor")).toHaveCount(0);
    await expect(page.getByTestId("note-count")).toHaveText("0");
    await expect(page.getByTestId("sidebar-tags-empty")).toBeVisible();
    await waitForStoredNotes(
      page,
      (stored) => stored.length === 0,
      "all notes should be removed from storage",
    );

    // The empty state survives a reload.
    await page.reload();
    await waitForReady(page);
    await expect(page.getByTestId("note-list-item")).toHaveCount(0);
    await expect(page.getByTestId("empty-state")).toHaveAttribute(
      "data-empty-mode",
      "no-notes",
    );
  });

  test("keyboard editing: list continuation, Tab/Shift+Tab indentation and Ctrl+F search panel", async ({
    page,
  }) => {
    const note = makeNote({
      id: "note-keys",
      title: "Keys",
      content: "# Keys\n\nplain line\n\n- item",
      tags: [],
      createdAt: minutesAgo(10),
      updatedAt: minutesAgo(1),
    });

    await openSeededApp(page, [note]);
    await editorInput(page).click();
    await page.keyboard.press("Control+End");

    // Enter continues the bullet list with "- ".
    await page.keyboard.press("Enter");
    await expect
      .poll(() => editorText(page))
      .toMatch(/- item\n- $/);
    await page.keyboard.type("second");
    await expect.poll(() => editorText(page)).toContain("- item\n- second");

    // Tab indents the current line by two spaces; Shift+Tab outdents it again.
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Tab");
    await expect.poll(() => editorText(page)).toContain("\n  plain line\n");
    await page.keyboard.press("Shift+Tab");
    await expect.poll(() => editorText(page)).toContain("\nplain line\n");

    // Ctrl+F opens the CodeMirror search panel, highlights matches and Esc closes it.
    await page.keyboard.press("Control+f");
    await expect(page.locator(".cm-panel.cm-search")).toBeVisible();
    await page.keyboard.type("second");
    await expect(page.locator(".cm-searchMatch").first()).toBeVisible();
    await expect(page.locator(".cm-searchMatch")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.locator(".cm-panel.cm-search")).toHaveCount(0);

    await waitForStoredNotes(
      page,
      (notes) =>
        notes
          .find((item) => item.id === "note-keys")
          ?.content.includes("- item\n- second") === true,
      "keyboard edits should be auto-saved",
    );
  });

  test("save failure surfaces an error state and Retry recovers without losing the draft", async ({
    page,
  }) => {
    const note = makeNote({
      id: "note-retry",
      title: "Stable",
      content: "# Stable\n\nBase body",
      tags: [],
      createdAt: minutesAgo(10),
      updatedAt: minutesAgo(1),
    });

    await openSeededApp(page, [note]);
    await expect(page.getByTestId("workspace-title")).toHaveText("Stable");

    // Simulate a full/blocked localStorage for note writes only.
    await page.evaluate((notesKey) => {
      const original = Storage.prototype.setItem;
      const testWindow = window as unknown as { __restoreStorage?: () => void };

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

    await appendToEditor(page, "\n\nfailed-edit");

    await expect(page.getByTestId("editor-save-status")).toHaveAttribute(
      "data-state",
      "error",
      { timeout: 8_000 },
    );
    await expect(page.getByTestId("editor-save-status")).toContainText(
      "Couldn't save",
    );
    await expect(page.getByTestId("note-editor")).toHaveAttribute(
      "data-save-state",
      "error",
    );
    await expect(page.getByTestId("database-error")).toBeVisible();
    await expect(page.getByTestId("database-status")).toHaveAttribute(
      "data-status",
      "error",
    );
    await expect(page.getByTestId("database-retry")).toBeVisible();

    // The draft stays in the editor even though the write failed.
    await expect.poll(() => editorText(page)).toContain("failed-edit");
    expect(
      (await readStoredNotes(page))[0]?.content.includes("failed-edit"),
    ).toBe(false);

    // Restore storage and retry: the retained draft is saved and errors clear.
    await page.evaluate(() => {
      (
        window as unknown as { __restoreStorage?: () => void }
      ).__restoreStorage?.();
    });
    await page
      .getByTestId("database-retry")
      .click({ timeout: 5_000 })
      .catch(() => undefined);

    await expect(page.getByTestId("database-status")).toHaveAttribute(
      "data-status",
      "ready",
    );
    await expect(page.getByTestId("database-error")).toHaveCount(0);
    await waitForStoredNotes(
      page,
      (notes) =>
        notes
          .find((item) => item.id === "note-retry")
          ?.content.includes("failed-edit") === true,
      "Retry should persist the retained draft",
    );
    await expect(page.getByTestId("editor-save-status")).toHaveAttribute(
      "data-state",
      "saved",
    );
    await expect(page.getByTestId("note-editor")).toHaveAttribute(
      "data-save-state",
      "saved",
    );
    await expect.poll(() => editorText(page)).toContain("failed-edit");
    expect((await readStoredNotes(page))[0]?.title).toBe("Stable");
  });
});
