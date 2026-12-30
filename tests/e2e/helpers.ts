import { expect, type Locator, type Page } from "@playwright/test";
import type { Note } from "../../src/types/note";

export const NOTES_STORAGE_KEY = "quick-note.notes.v1";
export const SCHEMA_VERSION_KEY = "quick-note.notes.schema-version";
export const CURRENT_SCHEMA_VERSION = "2";
export const SETTINGS_STORAGE_KEY = "quick-note.settings.v1";
export const DEFAULT_SHORTCUT = "Ctrl+Alt+Space";

export type StoredSettings = {
  shortcut: string;
  theme: "system" | "light" | "dark";
  closeBehavior: "tray" | "quit";
  searchPositionMode: "center" | "remembered";
  searchWindowPosition: { x: number; y: number } | null;
};

export function minutesAgo(minutes: number, now: number = Date.now()): string {
  return new Date(now - minutes * 60_000).toISOString();
}

type NoteInput = Pick<Note, "id" | "title" | "content"> &
  Partial<Omit<Note, "id" | "title" | "content">>;

/** Build a v0.2 Markdown note whose default timestamps are relative to "now". */
export function makeNote(input: NoteInput, now: number = Date.now()): Note {
  return {
    id: input.id,
    title: input.title,
    content: input.content,
    tags: input.tags ?? [],
    createdAt: input.createdAt ?? minutesAgo(60, now),
    updatedAt: input.updatedAt ?? minutesAgo(1, now),
  };
}

/** Deterministic v0.2 seed data, ordered from newest to oldest. */
export function makeStandardNotes(): Note[] {
  const now = Date.now();

  return [
    makeNote(
      {
        id: "note-plan",
        title: "Project plan",
        content:
          "# Project plan\n\nAlpha **beta**\nSecond line\nMilk and honey",
        tags: ["work", "ideas"],
        createdAt: minutesAgo(30, now),
        updatedAt: minutesAgo(1, now),
      },
      now,
    ),
    makeNote(
      {
        id: "note-shopping",
        title: "Shopping list",
        content: "# Shopping list\n\nMilk, eggs and bread",
        tags: ["personal", "todo"],
        createdAt: minutesAgo(40, now),
        updatedAt: minutesAgo(2, now),
      },
      now,
    ),
    makeNote(
      {
        id: "note-reading",
        title: "读书笔记",
        content: "# 读书笔记\n\n今天读完了一本书，记录几个想法。",
        tags: ["reading", "生活"],
        createdAt: minutesAgo(50, now),
        updatedAt: minutesAgo(3, now),
      },
      now,
    ),
    makeNote(
      {
        id: "note-workout",
        title: "Workout log",
        content: "# Workout log\n\nRan five kilometers before breakfast.",
        tags: ["workout"],
        createdAt: minutesAgo(60, now),
        updatedAt: minutesAgo(4, now),
      },
      now,
    ),
  ];
}

export const STANDARD_NOTE_IDS = [
  "note-plan",
  "note-shopping",
  "note-reading",
  "note-workout",
];

/**
 * Tag-tree fixture: nested tags, a parent/child overlap on the same note and
 * a `workout` tag that must never match the `work` filter.
 *
 * Tree: work(3) -> projects(1), urgent(2); ideas(2); personal(1); workout(1).
 */
export function makeTagNotes(): Note[] {
  const now = Date.now();

  return [
    makeNote(
      {
        id: "tag-plan",
        title: "Work plan",
        content: "# Work plan\n\nPlan the quarter.",
        tags: ["work", "work/urgent", "ideas"],
        createdAt: minutesAgo(30, now),
        updatedAt: minutesAgo(1, now),
      },
      now,
    ),
    makeNote(
      {
        id: "tag-urgent",
        title: "Urgent fix",
        content: "# Urgent fix\n\nShip the fix today.",
        tags: ["work/urgent"],
        createdAt: minutesAgo(40, now),
        updatedAt: minutesAgo(2, now),
      },
      now,
    ),
    makeNote(
      {
        id: "tag-projects",
        title: "Project ideas",
        content: "# Project ideas\n\nCollect ideas for Q2.",
        tags: ["work/projects", "ideas"],
        createdAt: minutesAgo(50, now),
        updatedAt: minutesAgo(3, now),
      },
      now,
    ),
    makeNote(
      {
        id: "tag-personal",
        title: "Personal note",
        content: "# Personal note\n\nBuy groceries.",
        tags: ["personal"],
        createdAt: minutesAgo(60, now),
        updatedAt: minutesAgo(4, now),
      },
      now,
    ),
    makeNote(
      {
        id: "tag-workout",
        title: "Workout log",
        content: "# Workout log\n\nRun five kilometers.",
        tags: ["workout"],
        createdAt: minutesAgo(70, now),
        updatedAt: minutesAgo(5, now),
      },
      now,
    ),
  ];
}

export const TAG_NOTE_IDS = [
  "tag-plan",
  "tag-urgent",
  "tag-projects",
  "tag-personal",
  "tag-workout",
];

/** A Markdown-heavy note used by preview rendering tests. */
export function makeRichNote(): Note {
  const now = Date.now();
  const content = [
    "# Rich note",
    "",
    "A **bold** line with *italic* and `inline code`.",
    "",
    "## Details",
    "",
    "- [x] done task",
    "- [ ] open task",
    "",
    "| Name | Align |",
    "| --- | :---: |",
    "| A | 1 |",
    "",
    "```js",
    "const answer = 42;",
    "```",
    "",
    "> A quote",
    "",
    "---",
    "",
    "[External](https://example.com/docs)",
  ].join("\n");

  return makeNote(
    {
      id: "note-rich",
      title: "Rich note",
      content,
      tags: ["docs", "markdown"],
      createdAt: minutesAgo(35, now),
      updatedAt: minutesAgo(5, now),
    },
    now,
  );
}

/** Legacy v0.1 notes: plain title + plain content, no Markdown H1 yet. */
export function makeLegacyNotes(): Note[] {
  const now = Date.now();

  return [
    makeNote(
      {
        id: "legacy-plan",
        title: "Legacy plan",
        content: "Body line\nSecond line",
        tags: ["legacy", "中文"],
        createdAt: minutesAgo(30, now),
        updatedAt: minutesAgo(2, now),
      },
      now,
    ),
    makeNote(
      {
        id: "legacy-empty",
        title: "Only title",
        content: "",
        tags: ["archive"],
        createdAt: minutesAgo(40, now),
        updatedAt: minutesAgo(3, now),
      },
      now,
    ),
    makeNote(
      {
        id: "legacy-same",
        title: "2",
        content: "2",
        tags: [],
        createdAt: minutesAgo(50, now),
        updatedAt: minutesAgo(4, now),
      },
      now,
    ),
    makeNote(
      {
        id: "legacy-bold",
        title: "Plain title",
        content: "**Bold** body\nMore text",
        tags: ["archive"],
        createdAt: minutesAgo(60, now),
        updatedAt: minutesAgo(5, now),
      },
      now,
    ),
  ];
}

export const LEGACY_NOTE_IDS = [
  "legacy-plan",
  "legacy-empty",
  "legacy-same",
  "legacy-bold",
];

/**
 * Seed v0.2 (already migrated) notes: the Markdown fixtures are written
 * together with the current schema version so the app does not migrate them.
 */
export async function seedNotes(page: Page, notes: Note[]): Promise<void> {
  await page.addInitScript(
    ({ notesKey, versionKey, notesJson, version }) => {
      if (window.localStorage.getItem(notesKey) === null) {
        window.localStorage.setItem(notesKey, notesJson);
        window.localStorage.setItem(versionKey, version);
      }
    },
    {
      notesKey: NOTES_STORAGE_KEY,
      versionKey: SCHEMA_VERSION_KEY,
      notesJson: JSON.stringify(notes),
      version: CURRENT_SCHEMA_VERSION,
    },
  );
}

/**
 * Seed legacy v0.1 notes: no schema version key, so the browser fallback runs
 * its v1 -> v2 migration on first read (title -> leading H1, tags untouched).
 */
export async function seedLegacyNotes(
  page: Page,
  notes: Note[],
): Promise<void> {
  await page.addInitScript(
    ({ notesKey, versionKey, notesJson }) => {
      if (window.localStorage.getItem(notesKey) === null) {
        window.localStorage.setItem(notesKey, notesJson);
        window.localStorage.removeItem(versionKey);
      }
    },
    {
      notesKey: NOTES_STORAGE_KEY,
      versionKey: SCHEMA_VERSION_KEY,
      notesJson: JSON.stringify(notes),
    },
  );
}

export async function waitForReady(page: Page): Promise<void> {
  await expect(page.getByTestId("database-status")).toHaveAttribute(
    "data-status",
    "ready",
  );
}

export async function openApp(page: Page): Promise<void> {
  await page.goto("/");
  await waitForReady(page);
}

export async function openSeededApp(
  page: Page,
  notes: Note[] = makeStandardNotes(),
): Promise<Note[]> {
  await seedNotes(page, notes);
  await openApp(page);
  return notes;
}

export async function openLegacyApp(
  page: Page,
  notes: Note[] = makeLegacyNotes(),
): Promise<Note[]> {
  await seedLegacyNotes(page, notes);
  await openApp(page);
  return notes;
}

export async function readStoredNotes(page: Page): Promise<Note[]> {
  return page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Note[]) : [];
  }, NOTES_STORAGE_KEY);
}

export async function readStoredSchemaVersion(
  page: Page,
): Promise<string | null> {
  return page.evaluate((key) => window.localStorage.getItem(key), SCHEMA_VERSION_KEY);
}

export async function readStoredSettings(
  page: Page,
): Promise<StoredSettings | null> {
  return page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as StoredSettings) : null;
  }, SETTINGS_STORAGE_KEY);
}

/** Wait until the stored settings contain the expected subset of fields. */
export async function expectStoredSettings(
  page: Page,
  expected: Partial<StoredSettings>,
): Promise<void> {
  await expect
    .poll(
      async () => {
        const settings = await readStoredSettings(page);

        if (!settings) {
          return null;
        }

        return Object.fromEntries(
          Object.keys(expected).map((key) => [
            key,
            settings[key as keyof StoredSettings],
          ]),
        );
      },
      {
        message: `stored settings should match ${JSON.stringify(expected)}`,
        timeout: 10_000,
      },
    )
    .toEqual(expected);
}

export async function expectSaved(page: Page): Promise<void> {
  await expect(page.getByTestId("settings-save-status")).toHaveAttribute(
    "data-save-state",
    "saved",
  );
}

export async function expectListOrder(
  page: Page,
  expectedIds: string[],
): Promise<void> {
  await expect
    .poll(
      async () =>
        page
          .getByTestId("note-list-item")
          .evaluateAll((elements) =>
            elements.map((element) => element.getAttribute("data-note-id")),
          ),
      {
        message: `note list should be [${expectedIds.join(", ")}]`,
        timeout: 10_000,
      },
    )
    .toEqual(expectedIds);
}

/**
 * Wait until the browser-fallback notes in localStorage satisfy a predicate.
 * Returns the matching stored notes.
 */
export async function waitForStoredNotes(
  page: Page,
  predicate: (notes: Note[]) => boolean,
  message = "stored notes should match the predicate",
  timeout = 10_000,
): Promise<Note[]> {
  let matched: Note[] = [];

  await expect
    .poll(
      async () => {
        matched = await readStoredNotes(page);
        return predicate(matched);
      },
      { message, timeout },
    )
    .toBe(true);

  return matched;
}

/** Wait until a stored note contains the expected field values (deep equality). */
export async function expectStoredNote(
  page: Page,
  noteId: string,
  expected: Partial<Pick<Note, "title" | "content" | "tags">>,
): Promise<void> {
  await expect
    .poll(
      async () => {
        const note = (await readStoredNotes(page)).find(
          (candidate) => candidate.id === noteId,
        );

        if (!note) {
          return null;
        }

        return Object.fromEntries(
          Object.keys(expected).map((key) => [key, note[key as keyof Note]]),
        );
      },
      {
        message: `stored note ${noteId} should match ${JSON.stringify(expected)}`,
        timeout: 10_000,
      },
    )
    .toEqual(expected);
}

/* -------------------------------------------------------------------------- */
/* Markdown editor helpers                                                    */
/* -------------------------------------------------------------------------- */

export function editorInput(page: Page): Locator {
  return page.getByTestId("markdown-editor-input");
}

/** Visible CodeMirror document text (lines joined with "\n"). */
export async function editorText(page: Page): Promise<string> {
  return page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        ".markdown-editor .cm-content .cm-line",
      ),
    ]
      .map((line) => {
        const clone = line.cloneNode(true) as HTMLElement;
        clone.querySelectorAll(".cm-placeholder").forEach((node) => node.remove());
        return clone.textContent ?? "";
      })
      .join("\n"),
  );
}

/** Focus the editor at the end of the document. */
export async function focusEditorAtEnd(page: Page): Promise<void> {
  await editorInput(page).click();
  await page.keyboard.press("Control+End");
}

/** Append text at the end of the document (newlines are inserted as text). */
export async function appendToEditor(page: Page, text: string): Promise<void> {
  await focusEditorAtEnd(page);
  await page.keyboard.insertText(text);
}

/** Replace the entire Markdown document with new content. */
export async function setEditorContent(
  page: Page,
  content: string,
): Promise<void> {
  await editorInput(page).click();
  await page.keyboard.press("Control+a");

  if (content.length > 0) {
    await page.keyboard.insertText(content);
  } else {
    await page.keyboard.press("Backspace");
  }
}

export async function expectEditorSaved(
  page: Page,
  timeout = 10_000,
): Promise<void> {
  await expect(page.getByTestId("editor-save-status")).toHaveAttribute(
    "data-state",
    "saved",
    { timeout },
  );
}

/* -------------------------------------------------------------------------- */
/* Quick Search helpers                                                       */
/* -------------------------------------------------------------------------- */

export async function openQuickSearch(main: Page): Promise<Page> {
  const [popup] = await Promise.all([
    main.waitForEvent("popup"),
    main.getByTestId("open-quick-search").click(),
  ]);

  await expect(popup.getByTestId("quick-search-window")).toBeVisible();

  return popup;
}

/** Wait until the quick search window lists exactly the given note ids, in order. */
export async function expectResultIds(
  searchWindow: Page,
  expectedIds: string[],
): Promise<void> {
  await expect
    .poll(
      async () =>
        searchWindow
          .getByTestId("quick-search-result")
          .evaluateAll((elements) =>
            elements.map((element) => element.getAttribute("data-note-id")),
          ),
      {
        message: `quick search results should be [${expectedIds.join(", ")}]`,
        timeout: 10_000,
      },
    )
    .toEqual(expectedIds);

  await expect(searchWindow.getByTestId("quick-search-result")).toHaveCount(
    expectedIds.length,
  );
}

export function searchResult(searchWindow: Page, noteId: string): Locator {
  return searchWindow.locator(
    `[data-testid="quick-search-result"][data-note-id="${noteId}"]`,
  );
}

export async function expectQuickNoteSaved(
  quickNote: Page,
  timeout = 10_000,
): Promise<void> {
  await expect(quickNote.getByTestId("quick-note-save-status")).toHaveAttribute(
    "data-state",
    "saved",
    { timeout },
  );
}

/**
 * Open a blank quick-note window from the empty Quick Search state using
 * Enter (the default) or the "New note" row. Quick Search closes itself after
 * handing over to the new popup, mirroring the desktop command.
 */
export async function openQuickNoteFromSearch(
  main: Page,
  method: "enter" | "click" = "enter",
): Promise<Page> {
  const searchWindow = await openQuickSearch(main);
  const newNoteRow = searchWindow.getByTestId("quick-search-new-note");

  await expect(newNoteRow).toBeVisible();
  await expect(newNoteRow).toHaveAttribute("data-selected", "true");

  const searchClosed = searchWindow.waitForEvent("close");
  const nextPage = main.context().waitForEvent("page");
  const action =
    method === "enter"
      ? searchWindow.keyboard.press("Enter")
      : newNoteRow.click({ timeout: 5_000 });

  const [quickNote] = await Promise.all([
    nextPage,
    action.catch(() => undefined),
  ]);

  await searchClosed;
  await expect(quickNote.getByTestId("quick-note-window")).toBeVisible();
  await expect(quickNote.getByTestId("quick-note-editor")).toBeVisible();

  return quickNote;
}

/**
 * Open Quick Search while a quick-note popup is still alive and trigger a new
 * note. The existing quick-note window is reused (no extra page) and reset via
 * the same `new-quick-note` event the desktop command emits.
 */
export async function openQuickNoteReusingWindow(
  main: Page,
  existingQuickNote: Page,
): Promise<Page> {
  const searchWindow = await openQuickSearch(main);
  const newNoteRow = searchWindow.getByTestId("quick-search-new-note");

  await expect(newNoteRow).toBeVisible();
  await expect(newNoteRow).toHaveAttribute("data-selected", "true");

  const pagesBefore = main.context().pages().length;
  const searchClosed = searchWindow.waitForEvent("close");

  await Promise.all([
    searchClosed,
    searchWindow.keyboard.press("Enter").catch(() => undefined),
  ]);

  // Search closes itself, leaving the main window and the reused quick note.
  // A new quick-note popup would make the count one higher.
  expect(main.context().pages()).toHaveLength(pagesBefore - 1);
  await expect(existingQuickNote.getByTestId("quick-note-window")).toBeVisible();

  return existingQuickNote;
}

/**
 * Open a note preview from Quick Search through the real UI: the search popup
 * is opened by the main window (so it may close itself) and its result is
 * clicked, which opens (or reuses) the preview window.
 */
export async function openPreviewFromSearch(
  main: Page,
  noteId: string,
): Promise<Page> {
  const searchWindow = await openQuickSearch(main);
  const result = searchResult(searchWindow, noteId);

  await expect(result).toBeVisible();

  const searchClosed = searchWindow.waitForEvent("close");
  const [preview] = await Promise.all([
    main.context().waitForEvent("page"),
    // The search window closes itself right after opening the preview, which
    // can make the click action reject even though the click was delivered.
    result.click({ timeout: 5_000 }).catch(() => undefined),
  ]);

  await searchClosed;
  await expect(preview.getByTestId("note-preview-window")).toBeVisible();

  return preview;
}

/**
 * Click a control that calls `window.close()` on its own page. The click may
 * reject because the page disappears before Playwright finishes the action,
 * so the rejection is intentionally ignored while we wait for the close event.
 */
export async function clickAndWaitForClose(
  page: Page,
  locator: Locator,
): Promise<void> {
  const closed = page.waitForEvent("close");

  await locator.click({ timeout: 5_000 }).catch(() => undefined);
  await closed;
}

export async function pressAndWaitForClose(
  page: Page,
  key: string,
): Promise<void> {
  const closed = page.waitForEvent("close");

  await page.keyboard.press(key).catch(() => undefined);
  await closed;
}

export async function openSettings(page: Page): Promise<void> {
  await page.getByTestId("open-settings").click();
  await expect(page.getByTestId("settings-dialog")).toBeVisible();
}
