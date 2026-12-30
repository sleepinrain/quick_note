import { describe, expect, it } from "vitest";
import {
  migrateLegacyContent,
  migrateLegacyNote,
} from "../../src/markdown/legacyMigration";
import type { Note } from "../../src/types/note";

function makeLegacyNote(overrides: Partial<Note> = {}): Note {
  return {
    id: "legacy-1",
    title: "Legacy title",
    content: "Legacy body",
    tags: ["Work", "#Keep", "中文"],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    ...overrides,
  };
}

describe("migrateLegacyContent", () => {
  it("prepends the legacy title as an H1 and keeps the body", () => {
    expect(migrateLegacyContent("My note", "Body line")).toBe(
      "# My note\n\nBody line",
    );
  });

  it("keeps multi-line Markdown bodies intact below the new H1", () => {
    expect(
      migrateLegacyContent("My note", "First line\nSecond line\n\n- bullet"),
    ).toBe("# My note\n\nFirst line\nSecond line\n\n- bullet");
  });

  it("returns the content unchanged when the title is empty or whitespace", () => {
    expect(migrateLegacyContent("", "Plain body")).toBe("Plain body");
    expect(migrateLegacyContent("   ", "# Already Markdown\n\nBody")).toBe(
      "# Already Markdown\n\nBody",
    );
    expect(migrateLegacyContent("", "")).toBe("");
  });

  it("creates only the H1 when the legacy content is empty or whitespace", () => {
    expect(migrateLegacyContent("Only title", "")).toBe("# Only title");
    expect(migrateLegacyContent("Only title", "  \n\t ")).toBe("# Only title");
    expect(migrateLegacyContent("Only title", "\r\n")).toBe("# Only title");
  });

  it("keeps content verbatim when it is identical to the title", () => {
    expect(migrateLegacyContent("Same title", "Same title")).toBe(
      "Same title",
    );
    expect(migrateLegacyContent("Same title", "  Same title  \n")).toBe(
      "  Same title  \n",
    );
  });

  it("collapses whitespace in the legacy title", () => {
    expect(migrateLegacyContent("  My   note  ", "Body")).toBe(
      "# My note\n\nBody",
    );
    expect(migrateLegacyContent("My   title", "My title")).toBe("My title");
  });

  it("treats a first line whose plain text already equals the title as migrated", () => {
    expect(migrateLegacyContent("Plain", "Plain\nBody")).toBe("Plain\nBody");
    expect(migrateLegacyContent("Plain", "**Plain**\nBody")).toBe(
      "**Plain**\nBody",
    );
    expect(migrateLegacyContent("Plain", "## Plain\nBody")).toBe(
      "## Plain\nBody",
    );
    expect(migrateLegacyContent("Plain", "## Plain #\nBody")).toBe(
      "## Plain #\nBody",
    );
    expect(migrateLegacyContent("Docs guide", "[Docs](https://example.com) guide\nBody")).toBe(
      "[Docs](https://example.com) guide\nBody",
    );
    // Only a full first-line match counts; extra text is real content.
    expect(migrateLegacyContent("Plain", "Plain extra\nBody")).toBe(
      "# Plain\n\nPlain extra\nBody",
    );
  });

  it("treats an empty note titled Untitled note as already migrated", () => {
    expect(migrateLegacyContent("Untitled note", "")).toBe("");
    expect(migrateLegacyContent("Untitled note", "  \n")).toBe("  \n");
    expect(migrateLegacyContent("Untitled note", "Body")).toBe(
      "# Untitled note\n\nBody",
    );
  });

  it("keeps an existing matching H1 instead of duplicating it", () => {
    expect(migrateLegacyContent("My note", "# My note\n\nBody")).toBe(
      "# My note\n\nBody",
    );
    expect(migrateLegacyContent("My note", "# my note\n\nBody")).toBe(
      "# my note\n\nBody",
    );
    expect(migrateLegacyContent("My note", "\n\n# My note\nBody")).toBe(
      "\n\n# My note\nBody",
    );
    expect(migrateLegacyContent("My note", "# My note ##\nBody")).toBe(
      "# My note ##\nBody",
    );
    expect(
      migrateLegacyContent("My title", "#   My   title  ##\nBody"),
    ).toBe("#   My   title  ##\nBody");
  });

  it("prepends a new H1 when the content already starts with a different H1", () => {
    expect(migrateLegacyContent("New title", "# Old title\n\nBody")).toBe(
      "# New title\n\n# Old title\n\nBody",
    );
    expect(migrateLegacyContent("New title", "# Old title\nBody")).toBe(
      "# New title\n\n# Old title\nBody",
    );
    expect(migrateLegacyContent("Title", "# Title extra\nBody")).toBe(
      "# Title\n\n# Title extra\nBody",
    );
  });

  it("does not treat an H2 or lower heading as an existing H1", () => {
    expect(migrateLegacyContent("Title", "## Section\nBody")).toBe(
      "# Title\n\n## Section\nBody",
    );
  });

  it("preserves leading blank lines and multiple lines of opening content", () => {
    expect(
      migrateLegacyContent("Title", "\n\nBody line 1\n\nBody line 2"),
    ).toBe("# Title\n\n\n\nBody line 1\n\nBody line 2");
  });

  it("normalizes CRLF and CR line endings to LF", () => {
    expect(
      migrateLegacyContent("Title", "Line one\r\nLine two\rLine three"),
    ).toBe("# Title\n\nLine one\nLine two\nLine three");
    expect(migrateLegacyContent("Title", "Line one\r\n\r\nLine two")).toBe(
      "# Title\n\nLine one\n\nLine two",
    );
  });

  it("normalizes CRLF even when it keeps an existing matching H1", () => {
    expect(migrateLegacyContent("Title", "\r\n# Title\r\nBody")).toBe(
      "\n# Title\nBody",
    );
  });

  it("is idempotent", () => {
    const cases: Array<[string, string]> = [
      ["My note", "Body line"],
      ["My note", ""],
      ["My note", "My note"],
      ["My note", "# My note\n\nBody"],
      ["New title", "# Old title\n\nBody"],
      ["", "Body"],
      ["Title", "\n\nBody"],
      ["My note", "Line one\r\nLine two"],
    ];

    for (const [title, content] of cases) {
      const once = migrateLegacyContent(title, content);

      expect(migrateLegacyContent(title, once), `${title} / ${content}`).toBe(
        once,
      );
    }
  });
});

describe("migrateLegacyNote", () => {
  it("migrates the title into a leading H1 and keeps tags and metadata", () => {
    const note = makeLegacyNote();
    const snapshot = structuredClone(note);
    const migrated = migrateLegacyNote(note);

    expect(migrated).toEqual({
      id: "legacy-1",
      title: "Legacy title",
      content: "# Legacy title\n\nLegacy body",
      tags: ["Work", "#Keep", "中文"],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
    expect(migrated).not.toBe(note);
    expect(note).toEqual(snapshot);
    expect(migrated.tags).toEqual(["Work", "#Keep", "中文"]);
  });

  it("derives the stored title from the migrated Markdown", () => {
    expect(
      migrateLegacyNote(
        makeLegacyNote({ title: "  Weird   Title  ", content: "Body" }),
      ),
    ).toMatchObject({
      title: "Weird Title",
      content: "# Weird Title\n\nBody",
    });

    expect(
      migrateLegacyNote(
        makeLegacyNote({ title: "**Bold title**", content: "Body" }),
      ),
    ).toMatchObject({
      title: "Bold title",
      content: "# **Bold title**\n\nBody",
    });
  });

  it("truncates very long legacy titles in the derived title but keeps the full H1", () => {
    const longTitle = "T".repeat(100);
    const migrated = migrateLegacyNote(
      makeLegacyNote({ title: longTitle, content: "Body" }),
    );

    expect(migrated.content).toBe(`# ${longTitle}\n\nBody`);
    expect(migrated.title).toBe(`${"T".repeat(79)}…`);
  });

  it("handles empty titles and empty content", () => {
    expect(
      migrateLegacyNote(makeLegacyNote({ title: "", content: "" })),
    ).toMatchObject({ content: "", title: "Untitled note" });

    expect(
      migrateLegacyNote(
        makeLegacyNote({ title: "", content: "Plain body\nSecond" }),
      ),
    ).toMatchObject({
      content: "Plain body\nSecond",
      title: "Plain body",
    });

    expect(
      migrateLegacyNote(
        makeLegacyNote({ title: "Only title", content: "" }),
      ),
    ).toMatchObject({ content: "# Only title", title: "Only title" });

    expect(
      migrateLegacyNote(makeLegacyNote({ title: "   ", content: "  \n" })),
    ).toMatchObject({ content: "  \n", title: "Untitled note" });
  });

  it("migrates notes with an empty legacy title without adding a heading", () => {
    expect(
      migrateLegacyNote(makeLegacyNote({ title: "", content: "Plain body" })),
    ).toMatchObject({ content: "Plain body", title: "Plain body" });

    expect(
      migrateLegacyNote(makeLegacyNote({ title: "", content: "" })),
    ).toMatchObject({ content: "", title: "Untitled note" });

    // A legacy note whose title and content are both "2" keeps "2" verbatim.
    expect(
      migrateLegacyNote(makeLegacyNote({ title: "2", content: "2" })),
    ).toMatchObject({ content: "2", title: "2" });
  });

  it("keeps content that already starts with the same H1", () => {
    const note = makeLegacyNote({
      title: "My note",
      content: "# My note\n\nBody",
    });
    const migrated = migrateLegacyNote(note);

    expect(migrated.content).toBe("# My note\n\nBody");
    expect(migrated.title).toBe("My note");
    expect(migrated).toEqual(note);
  });

  it("prepends the legacy title when the content starts with a different H1", () => {
    const migrated = migrateLegacyNote(
      makeLegacyNote({ title: "New title", content: "# Old title\nBody" }),
    );

    expect(migrated.content).toBe("# New title\n\n# Old title\nBody");
    expect(migrated.title).toBe("New title");
  });

  it("normalizes CRLF content while migrating", () => {
    const migrated = migrateLegacyNote(
      makeLegacyNote({ title: "My note", content: "Line one\r\nLine two" }),
    );

    expect(migrated.content).toBe("# My note\n\nLine one\nLine two");
    expect(migrated.title).toBe("My note");
  });

  it("does not normalize or reorder legacy tags", () => {
    const tags = [" Work ", "#Keep", "work", "", "中文"];
    const migrated = migrateLegacyNote(makeLegacyNote({ tags }));

    expect(migrated.tags).toEqual(tags);
    expect(migrated.tags).toEqual([" Work ", "#Keep", "work", "", "中文"]);
  });

  it("is idempotent for every migration shape", () => {
    const notes: Note[] = [
      makeLegacyNote(),
      makeLegacyNote({ title: "Only title", content: "" }),
      makeLegacyNote({ title: "Same title", content: "Same title" }),
      makeLegacyNote({ title: "My note", content: "# My note\n\nBody" }),
      makeLegacyNote({ title: "New title", content: "# Old title\nBody" }),
      makeLegacyNote({ title: "Plain title", content: "Plain body" }),
      makeLegacyNote({ title: "My note", content: "Line one\r\nLine two" }),
      makeLegacyNote({ title: "", content: "Plain body" }),
      makeLegacyNote({ title: "", content: "" }),
      makeLegacyNote({ title: "2", content: "2" }),
      makeLegacyNote({ title: "Plain", content: "**Plain**\nBody" }),
      makeLegacyNote({ title: "Untitled note", content: "" }),
      makeLegacyNote({ title: "**Bold title**", content: "Body" }),
    ];

    for (const note of notes) {
      const once = migrateLegacyNote(note);
      const twice = migrateLegacyNote(once);

      expect(
        twice,
        `migrating "${note.title}" / ${JSON.stringify(note.content)} twice`,
      ).toEqual(once);
    }
  });
});
