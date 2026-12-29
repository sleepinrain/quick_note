import { expect, test } from "@playwright/test";
import {
  STANDARD_NOTE_IDS,
  expectListOrder,
  openApp,
  openSeededApp,
  readStoredNotes,
  waitForReady,
} from "./helpers";

test.describe("main window", () => {
  test("creates a note, saves title/content/tags on blur and keeps it after reload", async ({
    page,
  }) => {
    await openApp(page);

    await expect(page.getByTestId("database-status")).toContainText(
      "Local storage: ready",
    );
    await expect(page.getByTestId("note-list-item")).toHaveCount(0);
    await expect(page.getByTestId("note-list-empty")).toHaveText(
      "No notes yet.",
    );
    await expect(page.getByTestId("empty-state")).toHaveAttribute(
      "data-empty-mode",
      "no-notes",
    );
    await expect(page.getByTestId("note-editor")).toHaveCount(0);

    await page.getByTestId("new-note").click();
    await expect(page.getByTestId("note-editor")).toBeVisible();
    await expect(page.getByTestId("note-list-item")).toHaveCount(1);
    await expect(page.getByTestId("note-title-input")).toHaveValue("");

    await page.getByTestId("note-title-input").fill("Project plan");
    // Clicking the next field blurs the title and triggers the save.
    await page.getByTestId("note-content-input").click();
    await page
      .getByTestId("note-content-input")
      .fill("Alpha beta\nSecond line\nMilk and honey");
    await page.getByTestId("note-tags-input").click();
    await page.getByTestId("note-tags-input").fill("abc, #ABC, abc, Work, 工作");
    // Enter blurs the tag field, which normalizes and commits the tags.
    await page.getByTestId("note-tags-input").press("Enter");

    const expectedContent = "Alpha beta\nSecond line\nMilk and honey";

    await expect
      .poll(async () =>
        (await readStoredNotes(page)).map(({ title, content, tags }) => ({
          title,
          content,
          tags,
        })),
      )
      .toEqual([
        {
          title: "Project plan",
          content: expectedContent,
          tags: ["abc", "work", "工作"],
        },
      ]);

    await expect(page.getByTestId("note-title-input")).toHaveValue(
      "Project plan",
    );
    await expect(page.getByTestId("note-content-input")).toHaveValue(
      expectedContent,
    );
    await expect(page.getByTestId("note-tags-input")).toHaveValue(
      "abc, work, 工作",
    );
    await expect(page.getByTestId("editor-save-status")).toContainText(
      "Up to date",
    );

    const item = page.getByTestId("note-list-item");

    await expect(item).toHaveCount(1);
    await expect(item).toHaveAttribute("aria-current", "true");
    await expect(item.locator(".note-item-title")).toHaveText("Project plan");
    await expect(item.locator(".note-item-tags .tag-chip")).toHaveText([
      "#abc",
      "#work",
      "#工作",
    ]);
    await expect(item.locator(".note-item-excerpt")).toHaveText(
      "Alpha beta Second line Milk and honey",
    );

    // A full reload must restore the note from localStorage.
    await page.reload();
    await waitForReady(page);

    await expect(page.getByTestId("note-list-item")).toHaveCount(1);
    await expect(
      page.getByTestId("note-list-item").locator(".note-item-title"),
    ).toHaveText("Project plan");
    await expect(page.getByTestId("note-title-input")).toHaveValue(
      "Project plan",
    );
    await expect(page.getByTestId("note-content-input")).toHaveValue(
      expectedContent,
    );
    await expect(page.getByTestId("note-tags-input")).toHaveValue(
      "abc, work, 工作",
    );
    await expect(page.getByTestId("empty-state")).toHaveCount(0);
  });

  test("searches title, content and exact #tags, and shows a no-results state", async ({
    page,
  }) => {
    await openSeededApp(page);

    await expectListOrder(page, STANDARD_NOTE_IDS);
    await expect(page.getByTestId("note-title-input")).toHaveValue(
      "Project plan",
    );

    const search = page.getByTestId("note-search");

    // Plain text matches title and content case-insensitively.
    await search.fill("MILK");
    await expectListOrder(page, ["note-plan", "note-shopping"]);
    await search.fill("plan");
    await expectListOrder(page, ["note-plan"]);
    await search.fill("bread");
    await expectListOrder(page, ["note-shopping"]);
    await search.fill("读书");
    await expectListOrder(page, ["note-reading"]);

    // #tag searches match the exact tag only, case-insensitively.
    await search.fill("#work");
    await expectListOrder(page, ["note-plan"]);
    await search.fill("#WORK");
    await expectListOrder(page, ["note-plan"]);
    await search.fill("#生活");
    await expectListOrder(page, ["note-reading"]);
    await search.fill("#workout");
    await expectListOrder(page, ["note-workout"]);

    // No matches: the list empties, the editor disappears and a clear action appears.
    await search.fill("zzz");
    await expect(page.getByTestId("note-list-item")).toHaveCount(0);
    await expect(page.getByTestId("note-list-empty")).toContainText(
      "No notes match “zzz”.",
    );
    await expect(page.getByTestId("empty-state")).toHaveAttribute(
      "data-empty-mode",
      "no-results",
    );
    await expect(page.getByTestId("note-editor")).toHaveCount(0);

    await page.getByTestId("clear-search-empty").click();

    await expect(search).toHaveValue("");
    await expect(search).toBeFocused();
    await expectListOrder(page, STANDARD_NOTE_IDS);
    await expect(page.getByTestId("note-title-input")).toHaveValue(
      "Project plan",
    );
    await expect(page.getByTestId("empty-state")).toHaveCount(0);
  });

  test("edits a note, saves tags on blur and moves the updated note to the top", async ({
    page,
  }) => {
    await openSeededApp(page);
    await expectListOrder(page, STANDARD_NOTE_IDS);

    await page
      .locator('[data-testid="note-list-item"][data-note-id="note-workout"]')
      .click();
    await expect(page.getByTestId("note-title-input")).toHaveValue(
      "Workout log",
    );
    await expect(page.getByTestId("note-content-input")).toHaveValue(
      "Ran five kilometers before breakfast.",
    );

    await page.getByTestId("note-title-input").fill("Workout log v2");
    // Blur title -> save.
    await page.getByTestId("note-content-input").click();
    await page
      .getByTestId("note-content-input")
      .fill("Ran five kilometers\nBefore breakfast");
    // Blur content -> save; focus moves into the tag field.
    await page.getByTestId("note-tags-input").click();
    await page
      .getByTestId("note-tags-input")
      .fill("#Workout, cardio, 运动, workout");
    // Blur tags -> normalize and save, without pressing Enter.
    await page.getByTestId("note-title-input").click();

    await expect
      .poll(async () => {
        const note = (await readStoredNotes(page)).find(
          (candidate) => candidate.id === "note-workout",
        );

        return note
          ? { title: note.title, content: note.content, tags: note.tags }
          : null;
      })
      .toEqual({
        title: "Workout log v2",
        content: "Ran five kilometers\nBefore breakfast",
        tags: ["workout", "cardio", "运动"],
      });

    await expect(page.getByTestId("note-tags-input")).toHaveValue(
      "workout, cardio, 运动",
    );
    // The just-updated note becomes the most recent one.
    await expectListOrder(page, [
      "note-workout",
      "note-plan",
      "note-shopping",
      "note-reading",
    ]);

    const edited = page.locator(
      '[data-testid="note-list-item"][data-note-id="note-workout"]',
    );

    await expect(edited).toHaveAttribute("aria-current", "true");
    await expect(edited.locator(".note-item-title")).toHaveText(
      "Workout log v2",
    );
    await expect(edited.locator(".note-item-tags .tag-chip")).toHaveText([
      "#workout",
      "#cardio",
      "#运动",
    ]);
    await expect(edited.locator(".note-item-excerpt")).toHaveText(
      "Ran five kilometers Before breakfast",
    );
    await expect(page.getByTestId("note-title-input")).toHaveValue(
      "Workout log v2",
    );
    await expect(page.getByTestId("note-content-input")).toHaveValue(
      "Ran five kilometers\nBefore breakfast",
    );
  });

  test("deletes the selected note, selects the next one, and ends in the empty state", async ({
    page,
  }) => {
    await openSeededApp(page);
    await expectListOrder(page, STANDARD_NOTE_IDS);
    await expect(page.getByTestId("note-title-input")).toHaveValue(
      "Project plan",
    );

    // Delete the first (selected) note -> the next note becomes selected.
    await page.getByTestId("delete-note").click();
    await expect
      .poll(async () => (await readStoredNotes(page)).map((note) => note.id))
      .toEqual(["note-shopping", "note-reading", "note-workout"]);
    await expectListOrder(page, ["note-shopping", "note-reading", "note-workout"]);
    await expect(
      page.locator(
        '[data-testid="note-list-item"][data-note-id="note-shopping"]',
      ),
    ).toHaveAttribute("aria-current", "true");
    await expect(page.getByTestId("note-title-input")).toHaveValue(
      "Shopping list",
    );
    await expect(page.getByTestId("note-content-input")).toHaveValue(
      "Milk, eggs and bread",
    );

    await page.getByTestId("delete-note").click();
    await expect
      .poll(async () => (await readStoredNotes(page)).map((note) => note.id))
      .toEqual(["note-reading", "note-workout"]);
    await expectListOrder(page, ["note-reading", "note-workout"]);
    await expect(
      page.locator(
        '[data-testid="note-list-item"][data-note-id="note-reading"]',
      ),
    ).toHaveAttribute("aria-current", "true");
    await expect(page.getByTestId("note-title-input")).toHaveValue("读书笔记");

    await page.getByTestId("delete-note").click();
    await expectListOrder(page, ["note-workout"]);
    await expect(page.getByTestId("note-title-input")).toHaveValue(
      "Workout log",
    );

    await page.getByTestId("delete-note").click();
    await expect.poll(async () => readStoredNotes(page)).toEqual([]);
    await expect(page.getByTestId("note-list-item")).toHaveCount(0);
    await expect(page.getByTestId("note-list-empty")).toHaveText(
      "No notes yet.",
    );
    await expect(page.getByTestId("empty-state")).toHaveAttribute(
      "data-empty-mode",
      "no-notes",
    );
    await expect(page.getByTestId("empty-create-note")).toBeVisible();
    await expect(page.getByTestId("note-editor")).toHaveCount(0);
    await expect(page.getByTestId("delete-note")).toHaveCount(0);

    // The deletions persist across a reload too.
    await page.reload();
    await waitForReady(page);
    await expect(page.getByTestId("note-list-item")).toHaveCount(0);
    await expect(page.getByTestId("note-list-empty")).toHaveText(
      "No notes yet.",
    );
    await expect(page.getByTestId("empty-state")).toHaveAttribute(
      "data-empty-mode",
      "no-notes",
    );
  });
});
