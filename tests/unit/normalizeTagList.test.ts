import { describe, expect, it } from "vitest";
import {
  normalizeTagList,
  normalizeTagName,
  normalizeTags,
} from "../../src/tags/normalizeTags";

describe("normalizeTagName", () => {
  it.each([
    ["work", "work"],
    ["  Work  ", "work"],
    ["#work", "work"],
    ["##Work", "work"],
    ["# Work", "work"],
    ["#  Deep Work  ", "deep work"],
    ["WORK", "work"],
    ["Work/Urgent", "work/urgent"],
    ["Deep   Work", "deep   work"],
    ["C#", "c#"],
    ["foo#bar", "foo#bar"],
    ["c++", "c++"],
    ["工作", "工作"],
    ["ÜBER", "über"],
    ["\tWork\n", "work"],
  ])("normalizes %j to %j", (input, expected) => {
    expect(normalizeTagName(input)).toBe(expected);
  });

  it.each(["", "   ", "#", "##", " # ", "#   "])(
    "turns the empty tag %j into an empty string",
    (input) => {
      expect(normalizeTagName(input)).toBe("");
    },
  );

  it("only strips leading # characters, keeping inner ones", () => {
    expect(normalizeTagName("##C#/F#")).toBe("c#/f#");
    expect(normalizeTagName("foo#bar#baz")).toBe("foo#bar#baz");
  });

  it("is idempotent for normalized tags", () => {
    for (const value of [" Work ", "#URGENT", "Work/Urgent", "Deep Work"]) {
      const once = normalizeTagName(value);

      expect(normalizeTagName(once)).toBe(once);
    }
  });
});

describe("normalizeTagList", () => {
  it("trims, strips leading #, lowercases, drops empties and dedupes in order", () => {
    expect(
      normalizeTagList([
        " Work ",
        "#URGENT",
        "work",
        "  ",
        "#",
        "Personal",
      ]),
    ).toEqual(["work", "urgent", "personal"]);
  });

  it("keeps the first-seen order of unique tags", () => {
    expect(normalizeTagList(["b", "A", "b", "#A", "c"])).toEqual([
      "b",
      "a",
      "c",
    ]);
  });

  it("supports Chinese, nested tags and spaces inside a tag", () => {
    expect(
      normalizeTagList([
        " 工作 ",
        "# 工作 ",
        "Work/Urgent",
        "work/urgent",
        "Deep Work",
        "deep   work",
      ]),
    ).toEqual(["工作", "work/urgent", "deep work", "deep   work"]);
  });

  it("returns an empty list when every entry is empty after normalization", () => {
    expect(normalizeTagList(["", "  ", "#", "##", "\t\n", " # "])).toEqual([]);
    expect(normalizeTagList([])).toEqual([]);
  });

  it("keeps inner #, punctuation and multi-level paths intact", () => {
    expect(
      normalizeTagList(["C#", "F#", "a/b/c", "重要", "foo#bar"]),
    ).toEqual(["c#", "f#", "a/b/c", "重要", "foo#bar"]);
  });

  it("returns a new array and does not mutate the input", () => {
    const input = [" Work ", "work", "", "#Keep"];
    const snapshot = [...input];
    const result = normalizeTagList(input);

    expect(result).toEqual(["work", "keep"]);
    expect(result).not.toBe(input);
    expect(input).toEqual(snapshot);
  });

  it("is idempotent", () => {
    const once = normalizeTagList([
      " Work ",
      "#URGENT",
      "work",
      "Deep Work",
      "",
      "中文",
    ]);

    expect(normalizeTagList(once)).toEqual(once);
  });

  it("agrees with the legacy comma-separated normalizeTags helper", () => {
    expect(normalizeTags(" Work, #IDEA, work , Deep Work, 中文 ")).toEqual(
      normalizeTagList([" Work", "#IDEA", "work", "Deep Work", "中文"]),
    );
  });
});
