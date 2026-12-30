import { describe, expect, it } from "vitest";
import { buildNewNote } from "../../src/data/newNote";

describe("buildNewNote", () => {
  it("builds an empty standalone Markdown note", () => {
    const before = Date.now();
    const note = buildNewNote();
    const after = Date.now();

    expect(note.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(note.title).toBe("Untitled note");
    expect(note.content).toBe("");
    expect(note.tags).toEqual([]);
    expect(note.createdAt).toBe(note.updatedAt);

    const created = Date.parse(note.createdAt);

    expect(created).toBeGreaterThanOrEqual(before);
    expect(created).toBeLessThanOrEqual(after);
  });

  it("derives the initial title from the supplied first Markdown line", () => {
    const content = "# Quick capture\n\nFirst **Markdown** line.";
    const note = buildNewNote(content);

    expect(note.content).toBe(content);
    expect(note.title).toBe("Quick capture");
    expect(note.tags).toEqual([]);
    expect(note.createdAt).toBe(note.updatedAt);
  });

  it("generates a distinct id for each note", () => {
    const ids = new Set(Array.from({ length: 20 }, () => buildNewNote().id));

    expect(ids.size).toBe(20);
  });
});
