import { expect, test } from "@playwright/test";
import {
  TAG_NOTE_IDS,
  expectListOrder,
  expectStoredNote,
  makeNote,
  makeTagNotes,
  minutesAgo,
  openSeededApp,
  waitForReady,
  waitForStoredNotes,
} from "./helpers";

function tagChip(page: import("@playwright/test").Page, tag: string) {
  return page.locator(`[data-testid="tag-chip"][data-tag="${tag}"]`);
}

function sidebarTag(page: import("@playwright/test").Page, tag: string) {
  return page.locator(
    `[data-testid="tag-sidebar-item"][data-tag="${tag}"]`,
  );
}

test.describe("tag input and sidebar tag tree (v0.2)", () => {
  test("adds tags via Enter, comma, blur and removes them via Backspace and chip buttons; body #tags are ignored", async ({
    page,
  }) => {
    const note = makeNote({
      id: "note-tag",
      title: "Tag note",
      content: "# Tag note\n\nBody mentions #inline but it is not a tag.",
      tags: [],
      createdAt: minutesAgo(20),
      updatedAt: minutesAgo(1),
    });

    await openSeededApp(page, [note]);

    const tagInput = page.getByTestId("tag-input");

    await expect(page.getByTestId("sidebar-tags-empty")).toBeVisible();
    await expect(page.locator('[data-testid="tag-chip"]')).toHaveCount(0);
    await expect(tagInput).toHaveAttribute("placeholder", "Add tags…");

    // Enter commits the typed tag.
    await tagInput.fill("work");
    await tagInput.press("Enter");
    await expect(tagChip(page, "work")).toBeVisible();
    await expect(tagInput).toHaveValue("");
    await expect(tagInput).toHaveAttribute("placeholder", "Add tag…");

    // A comma commits every comma-separated token at once.
    await tagInput.fill("urgent, ideas");
    await tagInput.press(",");
    expect(
      await page.locator('[data-testid="tag-chip"]').evaluateAll((chips) =>
        chips.map((chip) => chip.getAttribute("data-tag")),
      ),
    ).toEqual(["work", "urgent", "ideas"]);
    await expect(tagInput).toHaveValue("");

    // Blurring commits unfinished input and normalizes it (#, case, whitespace).
    await tagInput.fill("  #Deep Work  ");
    await page.getByTestId("workspace-title").click();
    await expect(tagChip(page, "deep work")).toBeVisible();
    await expect(page.locator('[data-testid="tag-chip"]')).toHaveCount(4);

    await waitForStoredNotes(
      page,
      (notes) =>
        notes
          .find((item) => item.id === "note-tag")
          ?.tags.join("|") === "work|urgent|ideas|deep work",
      "tags should be normalized and auto-saved",
    );

    // The tag tree reflects the chips immediately; the body's #inline is not a tag.
    await expect(sidebarTag(page, "work")).toBeVisible();
    await expect(sidebarTag(page, "urgent")).toBeVisible();
    await expect(sidebarTag(page, "ideas")).toBeVisible();
    await expect(sidebarTag(page, "deep work")).toBeVisible();
    await expect(sidebarTag(page, "inline")).toHaveCount(0);
    await expect(page.getByTestId("sidebar-tags-empty")).toHaveCount(0);
    await expect(
      page.locator('[data-testid="note-list-item"] .note-item-tags .tag-chip'),
    ).toHaveText(["#work", "#urgent", "#ideas", "+1"]);

    // Backspace in an empty input removes the last chip.
    await tagInput.click();
    await page.keyboard.press("Backspace");
    await expect(tagChip(page, "deep work")).toHaveCount(0);
    await expect(page.locator('[data-testid="tag-chip"]')).toHaveCount(3);

    // The chip's remove button deletes a specific tag.
    await page
      .locator('[data-testid="tag-chip-remove"][data-tag="urgent"]')
      .click();
    await expect(tagChip(page, "urgent")).toHaveCount(0);
    expect(
      await page.locator('[data-testid="tag-chip"]').evaluateAll((chips) =>
        chips.map((chip) => chip.getAttribute("data-tag")),
      ),
    ).toEqual(["work", "ideas"]);

    await expectStoredNote(page, "note-tag", { tags: ["work", "ideas"] });
    await expect(page.locator('[data-testid="tag-sidebar-item"]')).toHaveCount(
      2,
    );
    await expect(sidebarTag(page, "inline")).toHaveCount(0);

    // Chips and sidebar tags survive a reload.
    await page.reload();
    await waitForReady(page);
    await expect(tagChip(page, "work")).toBeVisible();
    await expect(tagChip(page, "ideas")).toBeVisible();
    await expect(page.locator('[data-testid="tag-chip"]')).toHaveCount(2);
    await expect(page.locator('[data-testid="tag-sidebar-item"]')).toHaveCount(
      2,
    );
    await expect(sidebarTag(page, "inline")).toHaveCount(0);
  });

  test("autocompletes existing tags with keyboard and click, creates new tags, and closes with Escape", async ({
    page,
  }) => {
    const now = Date.now();
    const notes = [
      makeNote(
        {
          id: "note-auto",
          title: "Autocomplete note",
          content: "# Autocomplete note\n\nType tags here.",
          tags: [],
          createdAt: minutesAgo(30, now),
          updatedAt: minutesAgo(1, now),
        },
        now,
      ),
      makeNote(
        {
          id: "note-w1",
          title: "Work one",
          content: "# Work one\n\nBody",
          tags: ["work", "ideas"],
          createdAt: minutesAgo(40, now),
          updatedAt: minutesAgo(2, now),
        },
        now,
      ),
      makeNote(
        {
          id: "note-w2",
          title: "Work two",
          content: "# Work two\n\nBody",
          tags: ["work", "ideas"],
          createdAt: minutesAgo(50, now),
          updatedAt: minutesAgo(3, now),
        },
        now,
      ),
      makeNote(
        {
          id: "note-w3",
          title: "Work three",
          content: "# Work three\n\nBody",
          tags: ["work", "personal"],
          createdAt: minutesAgo(60, now),
          updatedAt: minutesAgo(4, now),
        },
        now,
      ),
      makeNote(
        {
          id: "note-w4",
          title: "Workout",
          content: "# Workout\n\nBody",
          tags: ["workout"],
          createdAt: minutesAgo(70, now),
          updatedAt: minutesAgo(5, now),
        },
        now,
      ),
    ];

    await openSeededApp(page, notes);
    await expect(page.getByTestId("workspace-title")).toHaveText(
      "Autocomplete note",
    );

    const tagInput = page.getByTestId("tag-input");
    const suggestions = page.locator('[data-testid="tag-suggestion"]');

    // Frequencies: work(3), ideas(2), personal(1), workout(1).
    // Input "r" matches work, personal, workout: equal match index (2),
    // ordered by usage count then name.
    await tagInput.fill("r");
    await expect(suggestions).toHaveCount(3);
    await expect
      .poll(() =>
        suggestions.evaluateAll((items) =>
          items.map((item) => item.getAttribute("data-tag")),
        ),
      )
      .toEqual(["work", "personal", "workout"]);
    await expect(
      page.locator('[data-testid="tag-suggestion"][data-active="true"]'),
    ).toHaveCount(0);

    // ArrowDown activates the first suggestion; hovering another does not move it.
    await page.keyboard.press("ArrowDown");
    await expect(
      page.locator('[data-testid="tag-suggestion"][data-tag="work"]'),
    ).toHaveAttribute("data-active", "true");
    await expect(
      page.locator('[data-testid="tag-suggestion"][data-tag="work"]'),
    ).toHaveAttribute("aria-selected", "true");
    await page
      .locator('[data-testid="tag-suggestion"][data-tag="workout"]')
      .hover();
    await expect(
      page.locator('[data-testid="tag-suggestion"][data-tag="work"]'),
    ).toHaveAttribute("data-active", "true");
    await expect(
      page.locator('[data-testid="tag-suggestion"][data-tag="workout"]'),
    ).toHaveAttribute("data-active", "false");

    // ArrowDown moves through personal to workout; Enter selects the
    // highlighted suggestion.
    await page.keyboard.press("ArrowDown");
    await expect(
      page.locator('[data-testid="tag-suggestion"][data-tag="personal"]'),
    ).toHaveAttribute("data-active", "true");
    await page.keyboard.press("ArrowDown");
    await expect(
      page.locator('[data-testid="tag-suggestion"][data-tag="workout"]'),
    ).toHaveAttribute("data-active", "true");
    await page.keyboard.press("Enter");
    await expect(tagChip(page, "workout")).toBeVisible();
    await expect(tagInput).toHaveValue("");
    await expect(page.getByTestId("tag-suggestions")).toHaveCount(0);

    // "i" matches only ideas; keyboard Enter adds it.
    await tagInput.fill("i");
    await expect(suggestions).toHaveCount(1);
    await expect(suggestions.first()).toHaveAttribute("data-tag", "ideas");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(tagChip(page, "ideas")).toBeVisible();

    // "per" matches personal; clicking the suggestion adds it.
    await tagInput.fill("per");
    await expect(suggestions).toHaveCount(1);
    await expect(suggestions.first()).toHaveAttribute("data-tag", "personal");
    await suggestions.first().click();
    await expect(tagChip(page, "personal")).toBeVisible();
    await expect(tagInput).toHaveValue("");

    // No match: the create hint appears and Enter creates a brand-new tag.
    await tagInput.fill("brand-new");
    await expect(suggestions).toHaveCount(0);
    await expect(page.getByTestId("tag-create-hint")).toBeVisible();
    await expect(page.getByTestId("tag-create-hint")).toContainText(
      "#brand-new",
    );
    await page.keyboard.press("Enter");
    await expect(tagChip(page, "brand-new")).toBeVisible();
    await expect(page.getByTestId("tag-create-hint")).toHaveCount(0);

    // Escape closes the suggestions without committing anything.
    await tagInput.fill("wo");
    await expect(suggestions.first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("tag-suggestions")).toHaveCount(0);
    await expect(tagInput).toHaveValue("wo");
    await tagInput.fill("");
    await expect(page.locator('[data-testid="tag-chip"]')).toHaveCount(4);
    await expect(tagChip(page, "wo")).toHaveCount(0);

    await expectStoredNote(page, "note-auto", {
      tags: ["workout", "ideas", "personal", "brand-new"],
    });
    await expect(sidebarTag(page, "brand-new")).toBeVisible();
  });

  test("sidebar tag tree counts nested tags, supports multi-select AND, combines with search, and All notes clears everything", async ({
    page,
  }) => {
    await openSeededApp(page, makeTagNotes());

    // Tree: 6 items; nested children have depth 1, roots depth 0.
    await expect(page.locator('[data-testid="tag-sidebar-item"]')).toHaveCount(
      6,
    );
    const counts: Array<[string, string]> = [
      ["work", "3"],
      ["work/urgent", "2"],
      ["work/projects", "1"],
      ["ideas", "2"],
      ["personal", "1"],
      ["workout", "1"],
    ];

    for (const [tag, count] of counts) {
      await expect(sidebarTag(page, tag)).toBeVisible();
      await expect(sidebarTag(page, tag).locator(".tag-tree-count")).toHaveText(
        count,
      );
    }

    await expect(sidebarTag(page, "work")).toHaveAttribute("data-depth", "0");
    await expect(sidebarTag(page, "work/urgent")).toHaveAttribute(
      "data-depth",
      "1",
    );
    await expect(sidebarTag(page, "work/projects")).toHaveAttribute(
      "data-depth",
      "1",
    );
    await expect(sidebarTag(page, "ideas")).toHaveAttribute("data-depth", "0");

    const search = page.getByTestId("note-search");

    // Parent filter includes nested tags but never "workout".
    await sidebarTag(page, "work").click();
    await expect(sidebarTag(page, "work")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("active-tag-filters")).toBeVisible();
    await expect(
      page.locator('[data-testid="active-tag-filter"][data-tag="work"]'),
    ).toHaveAttribute("aria-label", "Remove tag filter work");
    await expect(page.getByTestId("sidebar-filter-status")).toHaveText(
      "1 active",
    );
    await expectListOrder(page, ["tag-plan", "tag-urgent", "tag-projects"]);
    await expect(page.getByTestId("note-count")).toHaveText("3");
    await expect(page.getByTestId("all-notes")).not.toHaveAttribute(
      "aria-current",
      "page",
    );

    // Adding ideas switches to AND: only notes tagged both work(/...) and ideas.
    await sidebarTag(page, "ideas").click();
    await expect(sidebarTag(page, "ideas")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expectListOrder(page, ["tag-plan", "tag-projects"]);
    await expect(page.getByTestId("note-count")).toHaveText("2");
    await expect(page.getByTestId("sidebar-filter-status")).toHaveText(
      "2 active",
    );
    await expect(page.locator('[data-testid="active-tag-filter"]')).toHaveCount(
      2,
    );

    // Third AND filter: only tag-plan carries work, ideas and work/urgent.
    await sidebarTag(page, "work/urgent").click();
    await expectListOrder(page, ["tag-plan"]);
    await expect(page.getByTestId("note-count")).toHaveText("1");
    await expect(page.locator('[data-testid="active-tag-filter"]')).toHaveCount(
      3,
    );

    // Removing one active filter chip relaxes the AND again.
    await page
      .locator('[data-testid="active-tag-filter"][data-tag="work/urgent"]')
      .click();
    await expectListOrder(page, ["tag-plan", "tag-projects"]);
    await expect(sidebarTag(page, "work/urgent")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(page.locator('[data-testid="active-tag-filter"]')).toHaveCount(
      2,
    );

    // Search text combines with the active tag filters.
    await search.fill("plan");
    await expectListOrder(page, ["tag-plan"]);
    await expect(page.getByTestId("note-count")).toHaveText("1");
    await expect(page.getByTestId("active-tag-filters")).toBeVisible();
    await expect(page.getByTestId("note-search-clear")).toBeVisible();

    // A tag query that conflicts with the selected tags yields the no-results state.
    await search.fill("#personal");
    await expect(page.getByTestId("note-list-item")).toHaveCount(0);
    await expect(page.getByTestId("note-list-empty")).toHaveText(
      "No notes match your search and tags.",
    );
    await expect(page.getByTestId("empty-state")).toHaveAttribute(
      "data-empty-mode",
      "no-results",
    );
    await expect(page.getByTestId("note-count")).toHaveText("0");
    await expect(page.getByTestId("clear-search-empty")).toBeVisible();

    // Clearing from the empty state resets both search and tag filters.
    await page.getByTestId("clear-search-empty").click();
    await expect(search).toHaveValue("");
    await expect(search).toBeFocused();
    await expect(page.getByTestId("active-tag-filters")).toHaveCount(0);
    await expectListOrder(page, TAG_NOTE_IDS);
    await expect(page.getByTestId("note-count")).toHaveText("5");
    await expect(page.getByTestId("all-notes")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByTestId("workspace-title")).toHaveText("Work plan");

    // Two tags that no single note carries -> empty AND result, with no query.
    await sidebarTag(page, "personal").click();
    await expectListOrder(page, ["tag-personal"]);
    await sidebarTag(page, "workout").click();
    await expect(page.getByTestId("note-list-item")).toHaveCount(0);
    await expect(page.getByTestId("note-list-empty")).toHaveText(
      "No notes match the selected tags.",
    );
    await expect(page.getByTestId("empty-state")).toHaveAttribute(
      "data-empty-mode",
      "no-results",
    );
    await expect(page.getByTestId("note-count")).toHaveText("0");

    // All notes clears tag filters and returns the complete list.
    await page.getByTestId("all-notes").click();
    await expectListOrder(page, TAG_NOTE_IDS);
    await expect(page.getByTestId("active-tag-filters")).toHaveCount(0);
    await expect(page.getByTestId("all-notes")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByTestId("note-count")).toHaveText("5");
    await expect(search).toHaveValue("");
    await expect(page.getByTestId("workspace-title")).toHaveText("Work plan");

    // All notes also clears a non-empty search together with a tag filter.
    await sidebarTag(page, "work").click();
    await search.fill("fix");
    await expectListOrder(page, ["tag-urgent"]);
    await expect(search).toHaveValue("fix");
    await page.getByTestId("all-notes").click();
    await expect(search).toHaveValue("");
    await expect(page.getByTestId("active-tag-filters")).toHaveCount(0);
    await expectListOrder(page, TAG_NOTE_IDS);
    await expect(page.getByTestId("note-count")).toHaveText("5");
  });

  test("removing the actively filtered tag keeps the edited note pinned until filters are cleared", async ({
    page,
  }) => {
    await openSeededApp(page, makeTagNotes());

    // Filter by the nested tag; tag-plan (selected) and tag-urgent match.
    await sidebarTag(page, "work/urgent").click();
    await expectListOrder(page, ["tag-plan", "tag-urgent"]);
    await expect(page.getByTestId("workspace-title")).toHaveText("Work plan");

    // Remove work/urgent from the open note while that tag is the active filter.
    await page
      .locator('[data-testid="tag-chip-remove"][data-tag="work/urgent"]')
      .click();
    await expect(tagChip(page, "work/urgent")).toHaveCount(0);

    // Storage updates; the note no longer matches the filter, so the list drops it.
    await expectStoredNote(page, "tag-plan", {
      tags: ["work", "ideas"],
    });
    await expectListOrder(page, ["tag-urgent"]);
    await expect(page.getByTestId("note-count")).toHaveText("1");

    // The editor stays pinned to the open note (no empty state, no yank).
    await expect(page.getByTestId("workspace-title")).toHaveText("Work plan");
    await expect(page.getByTestId("note-editor")).toBeVisible();
    await expect(page.getByTestId("empty-state")).toHaveCount(0);
    await expect(
      page.locator('[data-testid="note-list-item"][data-note-id="tag-plan"]'),
    ).toHaveCount(0);
    await expect(
      page.locator('[data-testid="active-tag-filter"][data-tag="work/urgent"]'),
    ).toBeVisible();

    // Clearing the filter brings the pinned note back — still selected.
    await page.getByTestId("clear-tag-filters").click();
    await expectListOrder(page, [
      "tag-plan",
      "tag-urgent",
      "tag-projects",
      "tag-personal",
      "tag-workout",
    ]);
    await expect(page.getByTestId("active-tag-filters")).toHaveCount(0);
    await expect(
      page.locator('[data-testid="note-list-item"][data-note-id="tag-plan"]'),
    ).toHaveAttribute("aria-current", "true");
    await expect(page.getByTestId("workspace-title")).toHaveText("Work plan");
  });
});
