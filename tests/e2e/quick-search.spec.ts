import { expect, test } from "@playwright/test";
import {
  STANDARD_NOTE_IDS,
  clickAndWaitForClose,
  expectResultIds,
  makeNote,
  minutesAgo,
  openApp,
  openQuickSearch,
  openSeededApp,
  pressAndWaitForClose,
  searchResult,
} from "./helpers";

test.describe("quick search window (v0.2)", () => {
  test("shows recent notes with derived title, tags, time and title-stripped plain-text excerpts", async ({
    page,
  }) => {
    const notes = await openSeededApp(page);
    const plan = notes.find((note) => note.id === "note-plan")!;
    const searchWindow = await openQuickSearch(page);

    await expect(searchWindow).toHaveTitle("Quick Search · Quick Note");
    await expectResultIds(searchWindow, STANDARD_NOTE_IDS);

    const input = searchWindow.getByTestId("quick-search-input");
    const newNoteRow = searchWindow.getByTestId("quick-search-new-note");

    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
    await expect(searchWindow.getByTestId("quick-search-clear")).toHaveCount(0);
    await expect(newNoteRow).toBeVisible();
    await expect(newNoteRow).toContainText("New note");
    await expect(newNoteRow).toHaveAttribute("data-selected", "true");
    await expect(newNoteRow).toHaveAttribute("aria-selected", "true");
    await expect(input).toHaveAttribute(
      "aria-activedescendant",
      "quick-search-new-note",
    );
    await expect(
      searchWindow.getByTestId("quick-search-enter-hint"),
    ).toContainText("New note");

    const first = searchWindow.getByTestId("quick-search-result").first();

    await expect(first).toHaveAttribute("data-note-id", "note-plan");
    await expect(first).toHaveAttribute("data-selected", "false");
    await expect(first).toHaveAttribute("aria-selected", "false");
    await expect(first.locator(".qs-result-title")).toHaveText("Project plan");
    await expect(first.locator(".qs-result-tags .tag-chip")).toHaveText([
      "#work",
      "#ideas",
    ]);
    // Title line is removed and Markdown markers are stripped from the excerpt.
    await expect(first.locator(".qs-result-excerpt")).toHaveText(
      "Alpha beta Second line Milk and honey",
    );

    const time = first.locator("time");

    await expect(time).toBeVisible();
    await expect(time).toHaveAttribute("datetime", plan.updatedAt);
    expect((await time.innerText()).trim().length).toBeGreaterThan(0);

    const second = searchResult(searchWindow, "note-shopping");

    await expect(second).toHaveAttribute("data-selected", "false");
    await expect(second.locator(".qs-result-title")).toHaveText(
      "Shopping list",
    );
    await expect(second.locator(".qs-result-tags .tag-chip")).toHaveText([
      "#personal",
      "#todo",
    ]);
    await expect(second.locator(".qs-result-excerpt")).toHaveText(
      "Milk, eggs and bread",
    );

    const hint = searchWindow.getByTestId("quick-search-shortcut-hint");

    await expect(hint).toContainText("Ctrl + Alt + Space");
    await expect(hint).toContainText("opens Quick Search");
  });

  test("shows the derived Markdown title even when the cached title is stale", async ({
    page,
  }) => {
    const notes = [
      makeNote({
        id: "note-stale",
        title: "Stale cached title",
        content: "# Derived title\n\nBody text",
        tags: [],
        createdAt: minutesAgo(20),
        updatedAt: minutesAgo(1),
      }),
    ];

    await openSeededApp(page, notes);
    const searchWindow = await openQuickSearch(page);

    await expectResultIds(searchWindow, ["note-stale"]);
    await expect(searchWindow.locator(".qs-result-title")).toHaveText(
      "Derived title",
    );
    await expect(searchWindow.locator(".qs-result-excerpt")).toHaveText(
      "Body text",
    );
  });

  test("filters by title/content and exact #tag, shows no results, and clears", async ({
    page,
  }) => {
    await openSeededApp(page);
    const searchWindow = await openQuickSearch(page);
    const input = searchWindow.getByTestId("quick-search-input");

    await expectResultIds(searchWindow, STANDARD_NOTE_IDS);

    await input.fill("milk");
    await expectResultIds(searchWindow, ["note-plan", "note-shopping"]);
    await expect(searchWindow.getByTestId("quick-search-clear")).toBeVisible();

    await input.fill("PLAN");
    await expectResultIds(searchWindow, ["note-plan"]);

    await input.fill("bread");
    await expectResultIds(searchWindow, ["note-shopping"]);

    await input.fill("kilometers");
    await expectResultIds(searchWindow, ["note-workout"]);

    // #tag is an exact, case-insensitive tag match ("workout" must not match).
    await input.fill("#work");
    await expectResultIds(searchWindow, ["note-plan"]);

    await input.fill("#WORK");
    await expectResultIds(searchWindow, ["note-plan"]);

    await input.fill("#生活");
    await expectResultIds(searchWindow, ["note-reading"]);

    await input.fill("#workout");
    await expectResultIds(searchWindow, ["note-workout"]);

    // A "#..." query searches tags, not Markdown heading text.
    await input.fill("#读书笔记");
    await expect(
      searchWindow.getByTestId("quick-search-no-results"),
    ).toBeVisible();
    await expect(searchWindow.getByTestId("quick-search-result")).toHaveCount(0);

    // No match: the results container is replaced by the no-results state.
    await input.fill("zzz");
    await expect(
      searchWindow.getByTestId("quick-search-no-results"),
    ).toBeVisible();
    await expect(
      searchWindow.getByTestId("quick-search-no-results"),
    ).toContainText("No results found");
    await expect(
      searchWindow.getByTestId("quick-search-no-results"),
    ).toContainText("zzz");
    await expect(
      searchWindow.getByTestId("quick-search-results"),
    ).toHaveCount(0);
    await expect(searchWindow.getByTestId("quick-search-result")).toHaveCount(0);
    await expect(input).toHaveValue("zzz");

    // Clearing restores the recent list and refocuses the input.
    await searchWindow.getByTestId("quick-search-clear").click();
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    await expectResultIds(searchWindow, STANDARD_NOTE_IDS);
    await expect(searchWindow.getByTestId("quick-search-clear")).toHaveCount(0);
    await expect(
      searchWindow.getByTestId("quick-search-no-results"),
    ).toHaveCount(0);
    await expect(
      searchWindow.getByTestId("quick-search-new-note"),
    ).toHaveAttribute("data-selected", "true");
  });

  test("highlights New note on an empty query, moves with arrow keys (wrapping), and Enter opens a rendered preview", async ({
    page,
  }) => {
    await openSeededApp(page);
    const searchWindow = await openQuickSearch(page);
    const input = searchWindow.getByTestId("quick-search-input");
    const newNoteRow = searchWindow.getByTestId("quick-search-new-note");

    await expectResultIds(searchWindow, STANDARD_NOTE_IDS);

    const selected = searchWindow.locator(
      '[data-testid="quick-search-result"][data-selected="true"]',
    );

    await expect(input).toBeFocused();
    await expect(newNoteRow).toHaveAttribute("data-selected", "true");
    await expect(input).toHaveAttribute(
      "aria-activedescendant",
      "quick-search-new-note",
    );
    await expect(selected).toHaveCount(0);

    // The create row is the first option; ArrowDown enters the recent list.
    await searchWindow.keyboard.press("ArrowDown");
    await expect(selected).toHaveAttribute("data-note-id", "note-plan");
    await expect(newNoteRow).toHaveAttribute("data-selected", "false");
    await expect(input).toHaveAttribute(
      "aria-activedescendant",
      "quick-search-option-note-plan",
    );

    await searchWindow.keyboard.press("ArrowDown");
    await expect(selected).toHaveAttribute("data-note-id", "note-shopping");

    await searchWindow.keyboard.press("ArrowUp");
    await expect(selected).toHaveAttribute("data-note-id", "note-plan");

    await searchWindow.keyboard.press("ArrowUp");
    await expect(newNoteRow).toHaveAttribute("data-selected", "true");
    await expect(selected).toHaveCount(0);
    await expect(
      searchWindow.getByTestId("quick-search-enter-hint"),
    ).toContainText("New note");

    // ArrowUp from the first option wraps around to the last recent note.
    await searchWindow.keyboard.press("ArrowUp");
    await expect(selected).toHaveAttribute("data-note-id", "note-workout");

    // ArrowDown from the last note wraps back to the create row.
    await searchWindow.keyboard.press("ArrowDown");
    await expect(newNoteRow).toHaveAttribute("data-selected", "true");
    await expect(selected).toHaveCount(0);

    // Continuing down enters the recent notes again.
    await searchWindow.keyboard.press("ArrowDown");
    await expect(selected).toHaveAttribute("data-note-id", "note-plan");

    await searchWindow.keyboard.press("ArrowDown");
    await expect(selected).toHaveAttribute("data-note-id", "note-shopping");

    // Enter opens the highlighted note in the preview and closes Quick Search.
    const searchClosed = searchWindow.waitForEvent("close");
    const [preview] = await Promise.all([
      page.context().waitForEvent("page"),
      // Quick Search closes itself right after opening the preview.
      searchWindow.keyboard.press("Enter").catch(() => undefined),
    ]);

    await searchClosed;
    await expect(preview.getByTestId("note-preview-window")).toBeVisible();
    await expect(preview.getByTestId("preview-title")).toHaveText(
      "Shopping list",
    );
    await expect(preview.getByTestId("preview-content")).toHaveAttribute(
      "data-empty",
      "false",
    );
    await expect(
      preview.getByTestId("preview-content").locator(".markdown-body h1"),
    ).toHaveCount(0);
    await expect(preview.getByTestId("preview-content")).toContainText(
      "Milk, eggs and bread",
    );

    await clickAndWaitForClose(preview, preview.getByTestId("preview-close"));
  });

  test("reuses the open window, keeps the query and selects it on re-invocation", async ({
    page,
  }) => {
    await openSeededApp(page);
    const searchWindow = await openQuickSearch(page);
    const input = searchWindow.getByTestId("quick-search-input");

    await expectResultIds(searchWindow, STANDARD_NOTE_IDS);

    await input.fill("milk");
    await expectResultIds(searchWindow, ["note-plan", "note-shopping"]);

    await searchWindow.keyboard.press("ArrowDown");

    const selected = searchWindow.locator(
      '[data-testid="quick-search-result"][data-selected="true"]',
    );

    await expect(selected).toHaveAttribute("data-note-id", "note-shopping");

    // Click the main window's Quick Search button again while the popup is open.
    await page.bringToFront();

    const pagesBefore = page.context().pages().length;

    await page.getByTestId("open-quick-search").click();

    // The same window is reused: query, selection and result list survive.
    await expect(input).toHaveValue("milk");
    await expect(input).toBeFocused();
    await expect
      .poll(() =>
        input.evaluate((element) => {
          const field = element as HTMLInputElement;

          return [field.selectionStart, field.selectionEnd];
        }),
      )
      .toEqual([0, "milk".length]);
    await expect(selected).toHaveAttribute("data-note-id", "note-shopping");
    await expectResultIds(searchWindow, ["note-plan", "note-shopping"]);

    expect(searchWindow.isClosed()).toBe(false);
    expect(page.context().pages()).toHaveLength(pagesBefore);
  });

  test("closes with Escape and with the close button, and can be reopened", async ({
    page,
  }) => {
    await openSeededApp(page);

    let searchWindow = await openQuickSearch(page);

    await expectResultIds(searchWindow, STANDARD_NOTE_IDS);
    await pressAndWaitForClose(searchWindow, "Escape");
    expect(searchWindow.isClosed()).toBe(true);
    await expect(page.getByTestId("app-shell")).toBeVisible();

    searchWindow = await openQuickSearch(page);
    await expectResultIds(searchWindow, STANDARD_NOTE_IDS);
    await clickAndWaitForClose(
      searchWindow,
      searchWindow.getByTestId("quick-search-close"),
    );
    expect(searchWindow.isClosed()).toBe(true);

    // Reopening after closing still works (the popup is script-opened again).
    searchWindow = await openQuickSearch(page);
    await expectResultIds(searchWindow, STANDARD_NOTE_IDS);
    await expect(
      searchWindow.getByTestId("quick-search-window"),
    ).toBeVisible();
  });

  test("offers New note when there are no notes at all", async ({
    page,
  }) => {
    await openApp(page);
    const searchWindow = await openQuickSearch(page);
    const input = searchWindow.getByTestId("quick-search-input");
    const newNoteRow = searchWindow.getByTestId("quick-search-new-note");

    await expect(newNoteRow).toBeVisible();
    await expect(newNoteRow).toHaveAttribute("data-selected", "true");
    await expect(searchWindow.getByTestId("quick-search-result")).toHaveCount(0);

    await input.fill("anything");
    await expect(
      searchWindow.getByTestId("quick-search-no-results"),
    ).toBeVisible();
    await expect(
      searchWindow.getByTestId("quick-search-no-results"),
    ).toContainText("No results found");
    await expect(input).toBeFocused();
    await expect(newNoteRow).toHaveCount(0);

    await searchWindow.getByTestId("quick-search-clear").click();
    await expect(newNoteRow).toBeVisible();
    await expect(newNoteRow).toHaveAttribute("data-selected", "true");

    await pressAndWaitForClose(searchWindow, "Escape");
  });
});
