import { describe, expect, it } from "vitest";
import { markdownToPlainText } from "../../src/markdown/plainText";

describe("markdownToPlainText", () => {
  it("returns an empty string for empty or blank Markdown", () => {
    expect(markdownToPlainText("")).toBe("");
    expect(markdownToPlainText("   \n\t\n  ")).toBe("");
  });

  it("strips heading markers and keeps heading text", () => {
    expect(markdownToPlainText("# Title\n\n### Subheading\nBody")).toBe(
      "Title\nSubheading\nBody",
    );
    expect(markdownToPlainText("###### Deep heading")).toBe("Deep heading");
  });

  it("removes an optional ATX closing sequence without touching # in body text", () => {
    expect(markdownToPlainText("# Title ##")).toBe("Title");
    expect(markdownToPlainText("## Sub #")).toBe("Sub");
    expect(markdownToPlainText("### Deep ###\nBody")).toBe("Deep\nBody");
    expect(markdownToPlainText("# Title ##\n\nBody")).toBe("Title\nBody");

    // A # that is part of the heading text (or not preceded by a space) stays.
    expect(markdownToPlainText("# Title #tag")).toBe("Title #tag");
    expect(markdownToPlainText("# C#")).toBe("C#");
    expect(markdownToPlainText("# Title### extra")).toBe("Title### extra");
    expect(markdownToPlainText("# Title#")).toBe("Title#");

    // Body lines that look like headings or contain # are unaffected.
    expect(markdownToPlainText("C# and F# are not headings")).toBe(
      "C# and F# are not headings",
    );
    expect(markdownToPlainText("Body # ## stays # in text")).toBe(
      "Body # ## stays # in text",
    );
  });

  it("treats ATX headings without any text as empty", () => {
    expect(markdownToPlainText("#")).toBe("");
    expect(markdownToPlainText("# ###")).toBe("");
    expect(markdownToPlainText("## ##")).toBe("");
    expect(markdownToPlainText("#   \nBody")).toBe("Body");
    expect(markdownToPlainText("# ###\nBody")).toBe("Body");
    expect(markdownToPlainText("# #tag")).toBe("#tag");
  });

  it("removes emphasis, strong and strikethrough markers", () => {
    expect(markdownToPlainText("*italic* and _also italic_")).toBe(
      "italic and also italic",
    );
    expect(markdownToPlainText("**bold** and __also bold__")).toBe(
      "bold and also bold",
    );
    expect(markdownToPlainText("***both*** and ___also both___")).toBe(
      "both and also both",
    );
    expect(markdownToPlainText("~~struck through~~")).toBe("struck through");
    expect(markdownToPlainText("**bold with _nested italic_**")).toBe(
      "bold with nested italic",
    );
  });

  it("keeps link and image labels and drops the targets", () => {
    expect(
      markdownToPlainText("See [the docs](https://example.com/docs) now."),
    ).toBe("See the docs now.");
    expect(
      markdownToPlainText("![A diagram](diagram.png) shows the flow"),
    ).toBe("A diagram shows the flow");
    expect(markdownToPlainText("Read [the manual][manual].")).toBe(
      "Read the manual.",
    );
    expect(
      markdownToPlainText("Visit <https://example.com/path>."),
    ).toBe("Visit https://example.com/path.");
    expect(markdownToPlainText("Mail <mailto:hi@example.com>")).toBe(
      "Mail mailto:hi@example.com",
    );
  });

  it("removes inline code backticks and keeps the code text", () => {
    expect(
      markdownToPlainText("Run `npm run test` before `git commit`."),
    ).toBe("Run npm run test before git commit.");
  });

  it("drops code fence lines but keeps fenced code content", () => {
    expect(
      markdownToPlainText("```ts\nconst x = 1;\nconst y = 2;\n```"),
    ).toBe("const x = 1;\nconst y = 2;");
    expect(markdownToPlainText("~~~\nplain\n~~~")).toBe("plain");
    expect(markdownToPlainText("Before\n```\ncode\n```\nAfter")).toBe(
      "Before\ncode\nAfter",
    );
  });

  it("removes bullet, numbered and task list markers", () => {
    expect(markdownToPlainText("- one\n* two\n+ three")).toBe(
      "one\ntwo\nthree",
    );
    expect(markdownToPlainText("1. first\n2) second")).toBe("first\nsecond");
    expect(markdownToPlainText("- [ ] todo\n- [x] done\n- [X] also done")).toBe(
      "todo\ndone\nalso done",
    );
  });

  it("removes blockquote markers, including nested quotes", () => {
    expect(markdownToPlainText("> quoted\n> > nested")).toBe(
      "quoted\nnested",
    );
    expect(markdownToPlainText("> first\n\n> second")).toBe("first\nsecond");
  });

  it("turns tables into space-separated cells without the separator row", () => {
    const table =
      "| Name | Age |\n| --- | :---: |\n| Ada | 36 |\n| Lin | 28 |";

    expect(markdownToPlainText(table)).toBe("Name Age\nAda 36\nLin 28");
  });

  it("removes horizontal rules", () => {
    expect(markdownToPlainText("before\n---\nafter")).toBe("before\nafter");
    expect(markdownToPlainText("a\n***\nb\n___\nc")).toBe("a\nb\nc");
  });

  it("strips HTML tags and converts <br> to a line break", () => {
    expect(markdownToPlainText("<div>Hello <b>world</b></div>")).toBe(
      "Hello world",
    );
    expect(markdownToPlainText("line one<br>line two")).toBe(
      "line one\nline two",
    );
    expect(markdownToPlainText("line one<br />line two")).toBe(
      "line one\nline two",
    );
    expect(markdownToPlainText("line one<BR>line two")).toBe(
      "line one\nline two",
    );
    expect(
      markdownToPlainText('<a href="https://example.com">link</a>'),
    ).toBe("link");
  });

  it("unescapes Markdown escape sequences, including escaped emphasis", () => {
    expect(markdownToPlainText("\\# not a heading")).toBe("# not a heading");
    expect(markdownToPlainText("\\> not a quote")).toBe("> not a quote");
    expect(markdownToPlainText("\\+ not a list")).toBe("+ not a list");
    expect(markdownToPlainText("\\[not a link\\] and \\(parens\\)")).toBe(
      "[not a link] and (parens)",
    );
    expect(markdownToPlainText("\\*not italic\\*")).toBe("*not italic*");
    expect(markdownToPlainText("\\_not italic\\_")).toBe("_not italic_");
    expect(markdownToPlainText("\\*\\*not bold\\*\\*")).toBe("**not bold**");
    expect(markdownToPlainText("\\*literal\\* and \\#hash")).toBe(
      "*literal* and #hash",
    );
  });

  it("follows CommonMark for underscores inside words", () => {
    expect(markdownToPlainText("foo_bar_baz")).toBe("foo_bar_baz");
    expect(markdownToPlainText("snake_case_name and other_name")).toBe(
      "snake_case_name and other_name",
    );
    expect(markdownToPlainText("foo__init__bar")).toBe("foo__init__bar");
    expect(markdownToPlainText("foo__bar__baz")).toBe("foo__bar__baz");
    expect(markdownToPlainText("foo _bar_ baz")).toBe("foo bar baz");
    expect(markdownToPlainText("_italic_ and __bold__")).toBe(
      "italic and bold",
    );
    // At word boundaries CommonMark (and markdown-it) treat `__init__` as
    // strong emphasis, so the plain text is "init" — the same as the preview.
    expect(markdownToPlainText("__init__")).toBe("init");
    expect(markdownToPlainText("run __init__() now")).toBe(
      "run init() now",
    );
  });

  it("treats asterisk emphasis inside words as emphasis", () => {
    expect(markdownToPlainText("a*b*c")).toBe("abc");
    expect(markdownToPlainText("a**b**c")).toBe("abc");
    expect(markdownToPlainText("word*with*stars")).toBe("wordwithstars");
  });

  it("preserves line structure while dropping blank lines and collapsing spaces", () => {
    expect(markdownToPlainText("First   line\n\nSecond\tline\nThird")).toBe(
      "First line\nSecond line\nThird",
    );
    expect(markdownToPlainText("  padded  \n\n\n  next  ")).toBe(
      "padded\nnext",
    );
  });

  it("normalizes CRLF and CR line endings to LF", () => {
    expect(markdownToPlainText("First\r\nSecond\rThird")).toBe(
      "First\nSecond\nThird",
    );
  });

  it("handles Chinese Markdown content", () => {
    const markdown = [
      "# 今日计划",
      "",
      "- **写测试**",
      "- [x] 喝咖啡",
      "",
      "> 引用：[文档](https://example.com)",
      "",
      "`代码`",
    ].join("\n");

    expect(markdownToPlainText(markdown)).toBe(
      "今日计划\n写测试\n喝咖啡\n引用：文档\n代码",
    );
  });

  it("converts a mixed document end to end", () => {
    const markdown = [
      "# Release notes",
      "",
      "Some **bold**, *italic* and `inline` text with a [link](https://example.com).",
      "",
      "> A quote",
      "",
      "- First item",
      "- Second item",
      "",
      "| Key | Value |",
      "| --- | --- |",
      "| a | 1 |",
      "",
      "```js",
      "console.log('hi');",
      "```",
    ].join("\n");

    expect(markdownToPlainText(markdown)).toBe(
      [
        "Release notes",
        "Some bold, italic and inline text with a link.",
        "A quote",
        "First item",
        "Second item",
        "Key Value",
        "a 1",
        "console.log('hi');",
      ].join("\n"),
    );
  });
});
