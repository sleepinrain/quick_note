import { describe, expect, it } from "vitest";
import { parseQuery } from "../../src/search/parseQuery";

describe("parseQuery", () => {
  describe("recent", () => {
    it("treats empty input as recent", () => {
      expect(parseQuery("")).toEqual({ type: "recent" });
    });

    it("treats whitespace-only input as recent", () => {
      expect(parseQuery("   ")).toEqual({ type: "recent" });
      expect(parseQuery("\t\n  ")).toEqual({ type: "recent" });
    });

    it("treats a lone '#' (with optional whitespace) as recent", () => {
      expect(parseQuery("#")).toEqual({ type: "recent" });
      expect(parseQuery("  #  ")).toEqual({ type: "recent" });
    });
  });

  describe("tag", () => {
    it("parses '#tag' as a tag query", () => {
      expect(parseQuery("#work")).toEqual({ type: "tag", value: "work" });
    });

    it("lowercases the tag and trims outer whitespace", () => {
      expect(parseQuery("#Work")).toEqual({ type: "tag", value: "work" });
      expect(parseQuery("  #PERSONAL  ")).toEqual({
        type: "tag",
        value: "personal",
      });
      expect(parseQuery("# Work ")).toEqual({ type: "tag", value: "work" });
    });

    it("supports Chinese tags", () => {
      expect(parseQuery("#工作")).toEqual({ type: "tag", value: "工作" });
      expect(parseQuery("# 学习 ")).toEqual({ type: "tag", value: "学习" });
    });

    it("keeps inner characters and spaces of the tag intact", () => {
      expect(parseQuery("#deep work")).toEqual({
        type: "tag",
        value: "deep work",
      });
      expect(parseQuery("#C++")).toEqual({ type: "tag", value: "c++" });
      expect(parseQuery("#work-life")).toEqual({
        type: "tag",
        value: "work-life",
      });
    });
  });

  describe("text", () => {
    it("parses plain words as a text query", () => {
      expect(parseQuery("work")).toEqual({ type: "text", value: "work" });
    });

    it("trims outer whitespace but preserves inner whitespace and case", () => {
      expect(parseQuery("  Hello   World  ")).toEqual({
        type: "text",
        value: "Hello   World",
      });
    });

    it("keeps internal '#' as part of the text query", () => {
      expect(parseQuery("c# tips")).toEqual({ type: "text", value: "c# tips" });
      expect(parseQuery("react #hooks")).toEqual({
        type: "text",
        value: "react #hooks",
      });
      expect(parseQuery("issue #42")).toEqual({
        type: "text",
        value: "issue #42",
      });
      expect(parseQuery("foo#bar")).toEqual({ type: "text", value: "foo#bar" });
      expect(parseQuery("tag#")).toEqual({ type: "text", value: "tag#" });
    });

    it("supports Chinese text queries", () => {
      expect(parseQuery("会议 记录")).toEqual({
        type: "text",
        value: "会议 记录",
      });
    });
  });
});
