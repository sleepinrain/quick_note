import { describe, expect, it } from "vitest";
import {
  deriveTitle,
  stripLeadingTitleHeading,
  UNTITLED_NOTE_TITLE,
} from "../../src/markdown/deriveTitle";

describe("deriveTitle", () => {
  it("uses the text of a leading H1 as the title", () => {
    expect(deriveTitle("# 标题")).toBe("标题");
    expect(deriveTitle("# Heading\n\nBody")).toBe("Heading");
  });

  it("strips heading markers of any level", () => {
    expect(deriveTitle("## Subheading")).toBe("Subheading");
    expect(deriveTitle("### Third level\nBody")).toBe("Third level");
    expect(deriveTitle("###### Six")).toBe("Six");
  });

  it("falls back to the first non-empty line for plain text", () => {
    expect(deriveTitle("Hello world\nSecond line")).toBe("Hello world");
    expect(deriveTitle("\n\n  First real line  \nSecond")).toBe(
      "First real line",
    );
  });

  it("removes list, task list and quote markers", () => {
    expect(deriveTitle("- Buy milk\n- Eggs")).toBe("Buy milk");
    expect(deriveTitle("1. First step\n2. Next")).toBe("First step");
    expect(deriveTitle("- [ ] Todo item")).toBe("Todo item");
    expect(deriveTitle("- [x] Done item")).toBe("Done item");
    expect(deriveTitle("> Quoted line\n> more")).toBe("Quoted line");
  });

  it("removes inline emphasis, code, links and images", () => {
    expect(deriveTitle("**Bold title**")).toBe("Bold title");
    expect(deriveTitle("*Italic* and ~~struck~~")).toBe("Italic and struck");
    expect(deriveTitle("`npm test` run")).toBe("npm test run");
    expect(deriveTitle("[Docs](https://example.com) guide")).toBe(
      "Docs guide",
    );
    expect(deriveTitle("![Alt text](image.png)")).toBe("Alt text");
  });

  it("uses the first line of a fenced code block when it is the first content", () => {
    expect(deriveTitle("```js\nconst answer = 42;\n```\nAfter")).toBe(
      "const answer = 42;",
    );
    expect(deriveTitle("```\n```")).toBe(UNTITLED_NOTE_TITLE);
  });

  it("ignores leading horizontal rules and blank lines", () => {
    expect(deriveTitle("---\n# Real title\nBody")).toBe("Real title");
    expect(deriveTitle("\n\n---\n\n# Real title\nBody")).toBe("Real title");
  });

  it("returns Untitled note for empty, whitespace-only or rule-only content", () => {
    expect(UNTITLED_NOTE_TITLE).toBe("Untitled note");
    expect(deriveTitle("")).toBe(UNTITLED_NOTE_TITLE);
    expect(deriveTitle("   \n\t\n")).toBe(UNTITLED_NOTE_TITLE);
    expect(deriveTitle("---")).toBe(UNTITLED_NOTE_TITLE);
    expect(deriveTitle("***\n___")).toBe(UNTITLED_NOTE_TITLE);
  });

  it("keeps titles of up to 80 characters unchanged", () => {
    const eighty = "a".repeat(80);

    expect(deriveTitle(eighty)).toBe(eighty);
    expect(deriveTitle(`# ${eighty}`)).toBe(eighty);
  });

  it("truncates longer titles to 79 characters plus an ellipsis", () => {
    expect(deriveTitle("a".repeat(81))).toBe(`${"a".repeat(79)}…`);
    expect(deriveTitle(`# ${"b".repeat(120)}`)).toBe(`${"b".repeat(79)}…`);
  });

  it("counts Unicode code points, not UTF-16 units, when truncating", () => {
    expect(deriveTitle("😀".repeat(80))).toBe("😀".repeat(80));
    expect(deriveTitle("😀".repeat(81))).toBe(`${"😀".repeat(79)}…`);
  });

  it("trims trailing whitespace before appending the ellipsis", () => {
    // 80 chars fit exactly; the 81st pushes the title over the limit and the
    // cut lands on the space before "bc".
    expect(deriveTitle(`${"a".repeat(78)} bc`)).toBe(`${"a".repeat(78)}…`);
    expect(deriveTitle(`${"a".repeat(78)} bc`)).toHaveLength(79);
  });

  it("handles Chinese titles and keeps the full-width text", () => {
    expect(deriveTitle("# 中文标题\n正文内容")).toBe("中文标题");
    expect(deriveTitle("中文".repeat(45))).toBe(
      `${"中文".repeat(39)}中…`,
    );
  });

  it("extracts a title from a leading table or HTML line", () => {
    expect(deriveTitle("| Name | Age |\n| --- | --- |\n| Ada | 36 |")).toBe(
      "Name Age",
    );
    expect(deriveTitle("<div>Hello <b>world</b></div>\nBody")).toBe(
      "Hello world",
    );
  });

  it("ignores an ATX closing sequence but keeps # inside the heading text", () => {
    expect(deriveTitle("# Title ##")).toBe("Title");
    expect(deriveTitle("## Sub #")).toBe("Sub");
    expect(deriveTitle("# C# guide #")).toBe("C# guide");
    expect(deriveTitle("# Title #tag")).toBe("Title #tag");
    expect(deriveTitle("# Title#")).toBe("Title#");
  });

  it("treats empty ATX headings as blank", () => {
    expect(deriveTitle("#")).toBe(UNTITLED_NOTE_TITLE);
    expect(deriveTitle("# ###")).toBe(UNTITLED_NOTE_TITLE);
    expect(deriveTitle("## ##")).toBe(UNTITLED_NOTE_TITLE);
    expect(deriveTitle("# ###\nBody")).toBe("Body");
    expect(deriveTitle("# #tag")).toBe("#tag");
  });
});

describe("stripLeadingTitleHeading", () => {
  it("removes a leading H1 that matches the derived title and its following blank lines", () => {
    expect(stripLeadingTitleHeading("# Title\n\nBody")).toBe("Body");
    expect(stripLeadingTitleHeading("# Title\nBody")).toBe("Body");
    expect(stripLeadingTitleHeading("# Title\n   \nBody")).toBe("Body");
  });

  it("removes leading blank lines together with the title heading", () => {
    expect(stripLeadingTitleHeading("\n\n# Title\n\nBody")).toBe("Body");
    expect(stripLeadingTitleHeading("  \n# Title\n\nBody")).toBe("Body");
  });

  it("normalizes CRLF line endings before stripping", () => {
    expect(stripLeadingTitleHeading("# Title\r\n\r\nBody\r\nSecond")).toBe(
      "Body\nSecond",
    );
    expect(stripLeadingTitleHeading("# Title\r\n\r\n")).toBe("");
  });

  it("compares the heading by its plain text, ignoring inline formatting", () => {
    expect(stripLeadingTitleHeading("# **Bold** title\nBody")).toBe("Body");
    expect(stripLeadingTitleHeading("# **Title**\nBody")).toBe("Body");
    expect(
      stripLeadingTitleHeading("# [Link](https://example.com)\nBody"),
    ).toBe("Body");
    expect(stripLeadingTitleHeading("# `Code` title\nBody")).toBe("Body");
    expect(stripLeadingTitleHeading("#  Title  \nBody")).toBe("Body");
    expect(stripLeadingTitleHeading("  # Title\nBody")).toBe("Body");
  });

  it("handles # characters inside the heading text", () => {
    expect(stripLeadingTitleHeading("# C# guide\nBody")).toBe("Body");
    expect(stripLeadingTitleHeading("# Title #tag\nBody")).toBe("Body");
  });

  it("strips long H1 titles even though the derived title is truncated", () => {
    expect(stripLeadingTitleHeading(`# ${"x".repeat(100)}\nBody`)).toBe(
      "Body",
    );
    expect(
      stripLeadingTitleHeading(`# ${"x".repeat(100)}\n\nBody\nMore`),
    ).toBe("Body\nMore");
    expect(stripLeadingTitleHeading(`\n\n# ${"y".repeat(81)}\n`)).toBe("");
    expect(stripLeadingTitleHeading(`# ${"z".repeat(81)}`)).toBe("");
    expect(stripLeadingTitleHeading(`# ${"z".repeat(80)}\nBody`)).toBe(
      "Body",
    );
  });

  it("strips headings that carry an ATX closing sequence", () => {
    expect(stripLeadingTitleHeading("# Title ##\nBody")).toBe("Body");
    expect(stripLeadingTitleHeading("# Title #\nBody")).toBe("Body");
    expect(stripLeadingTitleHeading("# Title ###\nBody")).toBe("Body");
    expect(stripLeadingTitleHeading("# Title ##")).toBe("");
    expect(stripLeadingTitleHeading("# Title ##\r\n\r\nBody")).toBe("Body");
  });

  it("strips a literal Untitled note heading like any other title", () => {
    expect(stripLeadingTitleHeading("# Untitled note\nBody")).toBe("Body");
    expect(stripLeadingTitleHeading("# Untitled note")).toBe("");
    expect(stripLeadingTitleHeading("\n\n# Untitled note\n\nBody")).toBe(
      "Body",
    );
    expect(stripLeadingTitleHeading("# **Untitled note**\nBody")).toBe(
      "Body",
    );
  });

  it("handles empty ATX headings", () => {
    expect(stripLeadingTitleHeading("# ###")).toBe("");
    expect(stripLeadingTitleHeading("# ###\nBody")).toBe("# ###\nBody");
  });

  it("returns an empty string when the document only contains the title heading", () => {
    expect(stripLeadingTitleHeading("# Title")).toBe("");
    expect(stripLeadingTitleHeading("# Title\n\n\n")).toBe("");
    expect(stripLeadingTitleHeading("\n\n# Title\n")).toBe("");
    expect(stripLeadingTitleHeading("# **Bold** title")).toBe("");
  });

  it("keeps later H1 headings and the content after the title", () => {
    expect(stripLeadingTitleHeading("# Alpha\n# Beta\nBody")).toBe(
      "# Beta\nBody",
    );
    expect(stripLeadingTitleHeading("# Title\n\n# Second\nBody")).toBe(
      "# Second\nBody",
    );
    expect(stripLeadingTitleHeading("# Title\n\n---\nBody")).toBe(
      "---\nBody",
    );
    // Only the first (title) heading is removed, even when the next H1 has
    // the same text.
    expect(stripLeadingTitleHeading("# Title\n\n# Title\nBody")).toBe(
      "# Title\nBody",
    );
  });

  it("returns documents without a leading H1 unchanged", () => {
    expect(stripLeadingTitleHeading("Plain title\nBody")).toBe(
      "Plain title\nBody",
    );
    expect(stripLeadingTitleHeading("## Subtitle\nBody")).toBe(
      "## Subtitle\nBody",
    );
    expect(stripLeadingTitleHeading("```\n# code\n```\nBody")).toBe(
      "```\n# code\n```\nBody",
    );
    expect(stripLeadingTitleHeading("Before\n# Title\nBody")).toBe(
      "Before\n# Title\nBody",
    );
    expect(stripLeadingTitleHeading("#NoSpace\nBody")).toBe(
      "#NoSpace\nBody",
    );
    expect(stripLeadingTitleHeading("")).toBe("");
    expect(stripLeadingTitleHeading("\n\n")).toBe("\n\n");
  });
});
