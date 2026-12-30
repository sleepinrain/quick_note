import { describe, expect, it } from "vitest";
import { normalizeNote } from "../../src/markdown/noteModel";
import type { Note } from "../../src/types/note";

function makeNote(overrides: Partial<Note> = {}): Note {
  return {
    id: "note-1",
    title: "Stale title",
    content: "# Fresh title\n\nBody text",
    tags: ["work"],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    ...overrides,
  };
}

describe("normalizeNote", () => {
  it("derives the title from Markdown content and ignores the stored title", () => {
    const normalized = normalizeNote(
      makeNote({ title: "Stale title", content: "# Fresh title\n\nBody" }),
    );

    expect(normalized.title).toBe("Fresh title");
    expect(normalized.content).toBe("# Fresh title\n\nBody");
  });

  it("derives titles from plain lines, lists, quotes, formatting and links", () => {
    expect(
      normalizeNote(makeNote({ title: "Old", content: "Plain first line\nMore" }))
        .title,
    ).toBe("Plain first line");

    expect(
      normalizeNote(
        makeNote({ title: "Old", content: "\n\n- First item\n- Second item" }),
      ).title,
    ).toBe("First item");

    expect(
      normalizeNote(makeNote({ title: "Old", content: "> Quoted title\nBody" }))
        .title,
    ).toBe("Quoted title");

    expect(
      normalizeNote(
        makeNote({
          title: "Old",
          content: "# **Bold** and [link](https://example.com)\nBody",
        }),
      ).title,
    ).toBe("Bold and link");
  });

  it("falls back to Untitled note for empty, whitespace-only or rule-only content", () => {
    for (const content of ["", "   \n\t\n", "---\n***"]) {
      const normalized = normalizeNote(
        makeNote({ title: "Some title", content }),
      );

      expect(normalized.title, JSON.stringify(content)).toBe("Untitled note");
      expect(normalized.content).toBe(content);
    }
  });

  it("truncates long derived titles to 80 characters with an ellipsis", () => {
    const longLine = "x".repeat(100);

    expect(normalizeNote(makeNote({ content: longLine })).title).toBe(
      `${"x".repeat(79)}…`,
    );
    expect(
      normalizeNote(makeNote({ content: `# ${"y".repeat(90)}\nBody` })).title,
    ).toBe(`${"y".repeat(79)}…`);
  });

  it("normalizes tags: trim, drop leading #, lowercase, dedupe, drop empties and keep order", () => {
    const normalized = normalizeNote(
      makeNote({
        tags: [
          " Work ",
          "#URGENT",
          "work",
          "",
          "##Deep Work ",
          "work/urgent",
          "WORK/URGENT",
          "#中文",
          "  ",
        ],
      }),
    );

    expect(normalized.tags).toEqual([
      "work",
      "urgent",
      "deep work",
      "work/urgent",
      "中文",
    ]);
  });

  it("keeps content byte-for-byte, including CRLF and trailing whitespace", () => {
    const content = "# Title\r\n\r\nBody with trailing spaces  \r\n";
    const normalized = normalizeNote(makeNote({ content }));

    expect(normalized.content).toBe(content);
  });

  it("preserves the id, timestamps and other fields", () => {
    const note = makeNote({
      id: "custom-id",
      content: "# Title",
      createdAt: "2025-05-05T05:05:05.000Z",
      updatedAt: "2025-06-06T06:06:06.000Z",
    });
    const normalized = normalizeNote(note);

    expect(normalized.id).toBe("custom-id");
    expect(normalized.createdAt).toBe("2025-05-05T05:05:05.000Z");
    expect(normalized.updatedAt).toBe("2025-06-06T06:06:06.000Z");
  });

  it("does not mutate the input note or its tags array", () => {
    const note = makeNote({
      title: "Stale",
      content: "Derived title\nBody",
      tags: [" Work ", "#WORK", "ideas"],
    });
    const snapshot = structuredClone(note);
    const normalized = normalizeNote(note);

    expect(normalized).not.toBe(note);
    expect(normalized.tags).not.toBe(note.tags);
    expect(note).toEqual(snapshot);
  });

  it("handles a note with no tags", () => {
    expect(normalizeNote(makeNote({ tags: [] })).tags).toEqual([]);
  });

  it("is idempotent", () => {
    const note = makeNote({
      title: "Stale",
      content: "\n# Final title\n\nBody",
      tags: [" Work ", "#IDEA", "work", "中文"],
    });
    const once = normalizeNote(note);

    expect(normalizeNote(once)).toEqual(once);
  });
});
