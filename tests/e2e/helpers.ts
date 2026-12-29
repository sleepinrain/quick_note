import { expect, type Locator, type Page } from "@playwright/test";
import type { Note } from "../../src/types/note";

export const NOTES_STORAGE_KEY = "quick-note.notes.v1";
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

type NoteInput = Pick<Note, "id" | "title"> &
  Partial<Omit<Note, "id" | "title">>;

/** Build a note whose default timestamps are relative to "now". */
export function makeNote(input: NoteInput, now: number = Date.now()): Note {
  return {
    id: input.id,
    title: input.title,
    content: input.content ?? "",
    tags: input.tags ?? [],
    createdAt: input.createdAt ?? minutesAgo(60, now),
    updatedAt: input.updatedAt ?? minutesAgo(1, now),
  };
}

/** Deterministic seed data, ordered from newest to oldest. */
export function makeStandardNotes(): Note[] {
  const now = Date.now();

  return [
    makeNote(
      {
        id: "note-plan",
        title: "Project plan",
        content: "Alpha beta\nSecond line\nMilk and honey",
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
        content: "Milk, eggs and bread",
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
        content: "今天读完了一本书，记录几个想法。",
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
        content: "Ran five kilometers before breakfast.",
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
 * Seed the browser-fallback store once per context. The init script only fills
 * localStorage when the key is absent, so reloads and edits are never clobbered.
 */
export async function seedNotes(page: Page, notes: Note[]): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => {
      if (window.localStorage.getItem(key) === null) {
        window.localStorage.setItem(key, value);
      }
    },
    { key: NOTES_STORAGE_KEY, value: JSON.stringify(notes) },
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

export async function readStoredNotes(page: Page): Promise<Note[]> {
  return page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Note[]) : [];
  }, NOTES_STORAGE_KEY);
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
