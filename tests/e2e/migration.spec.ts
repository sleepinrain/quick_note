import { expect, test } from "@playwright/test";
import {
  LEGACY_NOTE_IDS,
  SCHEMA_VERSION_KEY,
  editorText,
  expectListOrder,
  makeLegacyNotes,
  makeNote,
  minutesAgo,
  openLegacyApp,
  openSeededApp,
  readStoredNotes,
  readStoredSchemaVersion,
  waitForReady,
} from "./helpers";

test.describe("legacy data migration (browser fallback)", () => {
  test("migrates legacy notes without a schema version into Markdown H1 + derived title, keeping tags", async ({
    page,
  }) => {
    const legacy = makeLegacyNotes();

    await openLegacyApp(page, legacy);

    // The v1 -> v2 migration writes the schema version on first read.
    await expect
      .poll(async () => readStoredSchemaVersion(page), {
        message: "schema version should be written as 2",
      })
      .toBe("2");

    const migrated = await readStoredNotes(page);
    const byId = new Map(migrated.map((note) => [note.id, note]));

    expect(migrated).toHaveLength(4);
    expect(byId.get("legacy-plan")).toMatchObject({
      title: "Legacy plan",
      content: "# Legacy plan\n\nBody line\nSecond line",
      tags: ["legacy", "中文"],
    });
    expect(byId.get("legacy-plan")?.createdAt).toBe(legacy[0].createdAt);
    expect(byId.get("legacy-plan")?.updatedAt).toBe(legacy[0].updatedAt);

    // An empty legacy body becomes a title heading only.
    expect(byId.get("legacy-empty")).toMatchObject({
      title: "Only title",
      content: "# Only title",
      tags: ["archive"],
    });

    // Content identical to the legacy title is kept verbatim (no "# 2").
    expect(byId.get("legacy-same")).toMatchObject({
      title: "2",
      content: "2",
      tags: [],
    });

    // A different legacy body keeps its text below the new H1.
    expect(byId.get("legacy-bold")).toMatchObject({
      title: "Plain title",
      content: "# Plain title\n\n**Bold** body\nMore text",
      tags: ["archive"],
    });

    // The list still shows the old titles (now derived from the Markdown).
    await expectListOrder(page, LEGACY_NOTE_IDS);
    const expectedTitles: Array<[string, string]> = [
      ["legacy-plan", "Legacy plan"],
      ["legacy-empty", "Only title"],
      ["legacy-same", "2"],
      ["legacy-bold", "Plain title"],
    ];

    for (const [id, title] of expectedTitles) {
      await expect(
        page.locator(
          `[data-testid="note-list-item"][data-note-id="${id}"] .note-item-title`,
        ),
      ).toHaveText(title);
    }

    // First note (newest): title/heading migrated, body rendered, H1 hidden.
    await expect(page.getByTestId("workspace-title")).toHaveText("Legacy plan");
    await expect
      .poll(() => editorText(page))
      .toBe("# Legacy plan\n\nBody line\nSecond line");
    await expect(
      page.getByTestId("markdown-preview").locator(".markdown-body h1"),
    ).toHaveCount(0);
    await expect(
      page.getByTestId("markdown-preview").locator(".markdown-body"),
    ).toContainText("Body line");

    // Tags survived untouched.
    await expect(page.locator('[data-testid="tag-chip"]')).toHaveCount(2);
    await expect(
      page.locator('[data-testid="tag-chip"][data-tag="legacy"]'),
    ).toBeVisible();
    await expect(
      page.locator('[data-testid="tag-chip"][data-tag="中文"]'),
    ).toBeVisible();
    await expect(
      page.locator('[data-testid="tag-sidebar-item"][data-tag="legacy"]'),
    ).toBeVisible();
    await expect(
      page.locator('[data-testid="tag-sidebar-item"][data-tag="中文"]'),
    ).toBeVisible();
    await expect(
      page
        .locator('[data-testid="tag-sidebar-item"][data-tag="archive"]')
        .locator(".tag-tree-count"),
    ).toHaveText("2");

    // Legacy note with an empty body: title from H1, preview shows the empty placeholder.
    await page
      .locator('[data-testid="note-list-item"][data-note-id="legacy-empty"]')
      .click();
    await expect(page.getByTestId("workspace-title")).toHaveText("Only title");
    await expect(page.getByTestId("markdown-preview")).toHaveAttribute(
      "data-empty",
      "true",
    );
    await expect(page.getByTestId("markdown-preview-empty")).toHaveText(
      "Nothing to preview yet.",
    );

    // Title === content: content is kept as-is and renders as a paragraph.
    await page
      .locator('[data-testid="note-list-item"][data-note-id="legacy-same"]')
      .click();
    await expect(page.getByTestId("workspace-title")).toHaveText("2");
    await expect.poll(() => editorText(page)).toBe("2");
    await expect(
      page.getByTestId("markdown-preview").locator(".markdown-body"),
    ).toContainText("2");

    // Reloading does not migrate a second time: storage stays byte-identical.
    await page.reload();
    await waitForReady(page);
    expect(await readStoredSchemaVersion(page)).toBe("2");
    expect(await readStoredNotes(page)).toEqual(migrated);
    await expectListOrder(page, LEGACY_NOTE_IDS);
    await expect(page.getByTestId("workspace-title")).toHaveText("Legacy plan");
  });

  test("does not migrate v0.2 notes that already carry schema version 2", async ({
    page,
  }) => {
    const now = Date.now();
    const notes = [
      makeNote(
        {
          id: "v2-plain",
          title: "Plain body",
          content: "Plain body\nSecond line",
          tags: ["work"],
          createdAt: minutesAgo(20, now),
          updatedAt: minutesAgo(1, now),
        },
        now,
      ),
      makeNote(
        {
          id: "v2-heading",
          title: "Existing",
          content: "# Existing\n\nBody",
          tags: [],
          createdAt: minutesAgo(30, now),
          updatedAt: minutesAgo(2, now),
        },
        now,
      ),
    ];

    await openSeededApp(page, notes);

    expect(await readStoredSchemaVersion(page)).toBe("2");
    await expectListOrder(page, ["v2-plain", "v2-heading"]);

    // The plain first line stays plain: no H1 is inserted for version-2 data.
    await expect(page.getByTestId("workspace-title")).toHaveText("Plain body");
    await expect
      .poll(() => editorText(page))
      .toBe("Plain body\nSecond line");
    await expect
      .poll(async () => readStoredNotes(page))
      .toEqual(notes);
    await expect(page.getByTestId("workspace-pane")).toContainText("Plain body");

    await page
      .locator('[data-testid="note-list-item"][data-note-id="v2-heading"]')
      .click();
    await expect(page.getByTestId("workspace-title")).toHaveText("Existing");
    await expect.poll(() => editorText(page)).toBe("# Existing\n\nBody");

    await page.reload();
    await waitForReady(page);
    expect(await readStoredSchemaVersion(page)).toBe("2");
    expect(await readStoredNotes(page)).toEqual(notes);
    await expectListOrder(page, ["v2-plain", "v2-heading"]);
  });

  test("uses the current schema-version storage key", async ({ page }) => {
    await openSeededApp(page, []);
    expect(await readStoredSchemaVersion(page)).toBe("2");
    expect(
      await page.evaluate((key) => window.localStorage.getItem(key), SCHEMA_VERSION_KEY),
    ).toBe("2");
  });
});
