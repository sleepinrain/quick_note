import { describe, expect, it } from "vitest";
import {
  rowToNote,
  rowsToNotes,
  type NoteRow,
} from "../../src/db/transform";

function row(overrides: Partial<NoteRow> = {}): NoteRow {
  return {
    id: "note-1",
    title: "Title",
    content: "Content",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-02T00:00:00.000Z",
    tag_name: null,
    ...overrides,
  };
}

describe("rowToNote", () => {
  it("maps snake_case columns to a Note with camelCase dates", () => {
    expect(rowToNote(row({ tag_name: "work" }))).toEqual({
      id: "note-1",
      title: "Title",
      content: "Content",
      tags: [],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
  });

  it("returns a fresh empty tags array for every call", () => {
    const first = rowToNote(row());
    const second = rowToNote(row());

    expect(first.tags).toEqual([]);
    expect(first.tags).not.toBe(second.tags);
  });
});

describe("rowsToNotes", () => {
  it("returns an empty list when there are no rows", () => {
    expect(rowsToNotes([])).toEqual([]);
  });

  it("collects the tag rows of a note into a single Note", () => {
    const rows = [
      row({ tag_name: "work" }),
      row({ tag_name: "ideas" }),
      row({ tag_name: "urgent" }),
    ];

    expect(rowsToNotes(rows)).toEqual([
      {
        id: "note-1",
        title: "Title",
        content: "Content",
        tags: ["work", "ideas", "urgent"],
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
      },
    ]);
  });

  it("groups interleaved rows by id and keeps first-seen note order", () => {
    const rows = [
      row({ id: "a", title: "Alpha", tag_name: "work" }),
      row({ id: "b", title: "Beta", tag_name: null }),
      row({ id: "a", title: "Alpha", tag_name: "ideas" }),
      row({ id: "b", title: "Beta", tag_name: "personal" }),
      row({ id: "a", title: "Alpha", tag_name: "urgent" }),
    ];

    expect(rowsToNotes(rows)).toEqual([
      {
        id: "a",
        title: "Alpha",
        content: "Content",
        tags: ["work", "ideas", "urgent"],
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
      },
      {
        id: "b",
        title: "Beta",
        content: "Content",
        tags: ["personal"],
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
      },
    ]);
  });

  it("gives notes without tags an empty tags array", () => {
    const notes = rowsToNotes([
      row({ id: "a", tag_name: null }),
      row({ id: "b", tag_name: null }),
    ]);

    expect(notes.map((note) => note.id)).toEqual(["a", "b"]);
    expect(notes.map((note) => note.tags)).toEqual([[], []]);
  });
});
