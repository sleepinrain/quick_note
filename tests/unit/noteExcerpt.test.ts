import { describe, expect, it } from "vitest";
import { buildNoteExcerpt } from "../../src/components/noteExcerpt";

describe("buildNoteExcerpt", () => {
  it("returns the placeholder for empty or whitespace-only content", () => {
    expect(buildNoteExcerpt("")).toBe("No content yet.");
    expect(buildNoteExcerpt("   \n\t\n")).toBe("No content yet.");
  });

  it("returns the placeholder when the note only contains a title", () => {
    expect(buildNoteExcerpt("# Title")).toBe("No content yet.");
    expect(buildNoteExcerpt("# Title\n\n\n")).toBe("No content yet.");
    expect(buildNoteExcerpt("# **Bold** title")).toBe("No content yet.");
    expect(buildNoteExcerpt("Just one line")).toBe("No content yet.");
  });

  it("removes the derived title line before building the excerpt", () => {
    expect(buildNoteExcerpt("# Title\n\nBody line")).toBe("Body line");
    expect(buildNoteExcerpt("# Title\nBody")).toBe("Body");
    expect(buildNoteExcerpt("First line\nSecond line")).toBe("Second line");
    expect(buildNoteExcerpt("- first item\n- second item")).toBe(
      "second item",
    );
  });

  it("handles leading blank lines, inline formatting and CRLF in the title", () => {
    expect(buildNoteExcerpt("\n\n# Title\n\nBody")).toBe("Body");
    expect(buildNoteExcerpt("# **Bold** title\n\nBody")).toBe("Body");
    expect(buildNoteExcerpt("# [Title](https://example.com)\n\nBody")).toBe(
      "Body",
    );
    expect(buildNoteExcerpt("# Title\r\n\r\nBody\r\nSecond")).toBe(
      "Body Second",
    );
    expect(buildNoteExcerpt("# Title ##\nBody")).toBe("Body");
  });

  it("keeps the body after the title, collapsed to a single line", () => {
    expect(buildNoteExcerpt("# Title\n\nBody line 1\n\nBody line 2")).toBe(
      "Body line 1 Body line 2",
    );
    expect(
      buildNoteExcerpt(
        "# Title\n\nSome **bold** and [link](https://example.com) body",
      ),
    ).toBe("Some bold and link body");
    expect(buildNoteExcerpt("# Title\n\n---\nBody")).toBe("Body");
  });

  it("only removes the first title line, never matching lines in the body", () => {
    expect(buildNoteExcerpt("# Title\n\nTitle\nMore")).toBe("Title More");
    expect(buildNoteExcerpt("# Title\n\nTitle again")).toBe("Title again");
  });

  it("strips long titles even when the derived title is truncated with an ellipsis", () => {
    expect(
      buildNoteExcerpt(`# ${"x".repeat(81)}\n\nBody after long title`),
    ).toBe("Body after long title");
    expect(
      buildNoteExcerpt(`# ${"a".repeat(80)}\n\nBody after long title`),
    ).toBe("Body after long title");
    expect(
      buildNoteExcerpt(`# ${"x".repeat(200)}\n\nBody after long title`),
    ).toBe("Body after long title");
    expect(buildNoteExcerpt(`# ${"x".repeat(81)}`)).toBe("No content yet.");
  });

  it("matches the query against the body, not the removed title", () => {
    expect(buildNoteExcerpt("# Milk plan\n\nAlpha beta gamma", "milk")).toBe(
      "Alpha beta gamma",
    );
    expect(buildNoteExcerpt("# Milk\n\nMilk body", "milk")).toBe("Milk body");
    expect(
      buildNoteExcerpt("# Title\n\nSome body with needle inside", "needle"),
    ).toBe("Some body with needle inside");
  });

  it("keeps query context around a late match in the body", () => {
    const content = `# Title\n\n${"x".repeat(100)}NEEDLE${"y".repeat(100)}`;
    // Body is 206 chars: 32 x's + NEEDLE + all 100 y's fit inside the 140-char
    // window that starts 32 chars before the match, so there is no trailing
    // ellipsis.
    const expected = `…${"x".repeat(32)}NEEDLE${"y".repeat(100)}`;

    expect(buildNoteExcerpt(content, "needle")).toBe(expected);
    expect(buildNoteExcerpt(content, "NEEDLE")).toBe(expected);
    expect(buildNoteExcerpt(content, "#needle")).toBe(expected);
  });

  it("applies the default and custom maximum lengths to the body", () => {
    const content = `# Title\n\n${"abcdefghijklmnopqrstuvwxyz"}`;

    expect(buildNoteExcerpt(content)).toBe("abcdefghijklmnopqrstuvwxyz");
    expect(buildNoteExcerpt(content, "", 20)).toBe(
      "abcdefghijklmnopqrst…",
    );
    // buildExcerpt never shrinks the limit below 16 characters.
    expect(buildNoteExcerpt(content, "", 10)).toBe("abcdefghijklmnop…");
  });

  it("combines a query context shift with a custom maximum length", () => {
    const body = `${"a".repeat(60)}needle${"b".repeat(60)}`;

    expect(buildNoteExcerpt(`# Title\n\n${body}`, "needle", 50)).toBe(
      `…${"a".repeat(32)}needle${"b".repeat(12)}…`,
    );
  });

  it("treats a long title and body query together", () => {
    const longTitle = "t".repeat(100);
    const body = `${"w".repeat(100)}needle${"z".repeat(100)}`;

    expect(
      buildNoteExcerpt(`# ${longTitle}\n\n${body}`, "needle"),
    ).toBe(`…${"w".repeat(32)}needle${"z".repeat(100)}`);
  });
});
