import { describe, expect, it } from "vitest";
import { normalizeTags } from "../../src/tags/normalizeTags";

describe("normalizeTags", () => {
  it("splits a comma-separated list and trims surrounding whitespace", () => {
    expect(normalizeTags("work, personal, ideas")).toEqual([
      "work",
      "personal",
      "ideas",
    ]);
    expect(normalizeTags("  work  ,  personal  ")).toEqual(["work", "personal"]);
  });

  it("lowercases every tag", () => {
    expect(normalizeTags("Work, PERSONAL, Ideas")).toEqual([
      "work",
      "personal",
      "ideas",
    ]);
  });

  it("strips leading # characters and the whitespace that follows them", () => {
    expect(normalizeTags("#work, # Personal, ##Ideas")).toEqual([
      "work",
      "personal",
      "ideas",
    ]);
  });

  it("normalizes the documented example ' Work, #Idea, work ' to ['work', 'idea']", () => {
    expect(normalizeTags(" Work, #Idea, work ")).toEqual(["work", "idea"]);
  });

  it("deduplicates tags after normalization and keeps first-seen order", () => {
    expect(normalizeTags("Work, #work, WORK, idea, Idea, #IDEA")).toEqual([
      "work",
      "idea",
    ]);
    expect(normalizeTags("B, a, b, A, c")).toEqual(["b", "a", "c"]);
  });

  it("drops empty tags produced by empty entries, extra commas, or bare #", () => {
    expect(normalizeTags("")).toEqual([]);
    expect(normalizeTags("   ")).toEqual([]);
    expect(normalizeTags(",,,")).toEqual([]);
    expect(normalizeTags(" , # , ## , ")).toEqual([]);
    expect(normalizeTags("#")).toEqual([]);
    expect(normalizeTags("##")).toEqual([]);
    expect(normalizeTags(", work, , personal,,")).toEqual(["work", "personal"]);
  });

  it("treats tabs and newlines as surrounding whitespace", () => {
    expect(normalizeTags("\twork\n,  personal\r\n")).toEqual([
      "work",
      "personal",
    ]);
  });

  it("keeps internal spaces and internal # intact", () => {
    expect(normalizeTags("deep work, reading list")).toEqual([
      "deep work",
      "reading list",
    ]);
    expect(normalizeTags("deep   work")).toEqual(["deep   work"]);
    expect(normalizeTags("C#, F#, foo#bar")).toEqual(["c#", "f#", "foo#bar"]);
  });

  it("handles Chinese tags and mixed Chinese/English tags", () => {
    expect(normalizeTags("工作, 学习, 生活")).toEqual(["工作", "学习", "生活"]);
    expect(normalizeTags("#工作, #学习, 工作")).toEqual(["工作", "学习"]);
    expect(normalizeTags("中文Tag, 中文tag")).toEqual(["中文tag"]);
  });

  it("returns a fresh array on every call", () => {
    const first = normalizeTags("work");
    const second = normalizeTags("work");

    expect(first).toEqual(second);
    expect(first).not.toBe(second);
  });
});
