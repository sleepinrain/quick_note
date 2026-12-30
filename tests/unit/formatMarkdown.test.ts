import { describe, expect, it } from "vitest";
import {
  MARKDOWN_FORMAT_ACTIONS,
  MARKDOWN_INDENT,
  applyMarkdownFormat,
  indentMarkdownSelection,
  outdentMarkdownSelection,
  type MarkdownFormatAction,
  type MarkdownFormatResult,
} from "../../src/markdown/formatMarkdown";

function expectResult(
  result: MarkdownFormatResult,
  text: string,
  from: number,
  to: number,
): void {
  expect(result).toEqual({ text, from, to });
}

const LONE_SURROGATE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

describe("formatMarkdown constants", () => {
  it("exposes the toolbar actions in display order", () => {
    expect(MARKDOWN_FORMAT_ACTIONS).toEqual([
      "h1",
      "h2",
      "h3",
      "bold",
      "italic",
      "strike",
      "inline-code",
      "code-block",
      "quote",
      "bullet-list",
      "ordered-list",
      "task-list",
      "link",
    ]);
  });

  it("uses two spaces as the default indentation unit", () => {
    expect(MARKDOWN_INDENT).toBe("  ");
  });
});

describe("selection range handling", () => {
  it("normalizes a reversed selection before applying a format", () => {
    expectResult(
      applyMarkdownFormat("hello world", 5, 0, "bold"),
      "**hello** world",
      2,
      7,
    );
  });

  it("clamps out-of-range selections to the document", () => {
    expectResult(applyMarkdownFormat("hi", -10, 99, "bold"), "**hi**", 2, 4);
    expectResult(applyMarkdownFormat("abc", 0, 999, "bold"), "**abc**", 2, 5);
  });

  it("truncates fractional offsets", () => {
    expectResult(applyMarkdownFormat("hello", 0.9, 4.9, "bold"), "**hell**o", 2, 6);
  });
});

describe("bold", () => {
  it("wraps the selection and keeps the text selected", () => {
    expectResult(
      applyMarkdownFormat("hello world", 0, 5, "bold"),
      "**hello** world",
      2,
      7,
    );
    expectResult(
      applyMarkdownFormat("a bold b", 2, 6, "bold"),
      "a **bold** b",
      4,
      8,
    );
  });

  it("inserts an empty pair with the caret between the markers at a collapsed cursor", () => {
    expectResult(applyMarkdownFormat("hello", 0, 0, "bold"), "****hello", 2, 2);
    expectResult(applyMarkdownFormat("hello", 5, 5, "bold"), "hello****", 7, 7);
  });

  it("removes an empty pair when the caret sits between the markers", () => {
    expectResult(applyMarkdownFormat("****", 2, 2, "bold"), "", 0, 0);
  });

  it("unwraps when the selection includes the markers", () => {
    expectResult(applyMarkdownFormat("**bold**", 0, 8, "bold"), "bold", 0, 4);
  });

  it("unwraps when the markers surround the selection", () => {
    expectResult(applyMarkdownFormat("**bold**", 2, 6, "bold"), "bold", 0, 4);
  });

  it("nests bold inside italic text", () => {
    expectResult(
      applyMarkdownFormat("*bold*", 1, 5, "bold"),
      "***bold***",
      3,
      7,
    );
  });
});

describe("strikethrough", () => {
  it("wraps, toggles off and removes an empty pair", () => {
    expectResult(applyMarkdownFormat("hello", 0, 5, "strike"), "~~hello~~", 2, 7);
    expectResult(applyMarkdownFormat("~~old~~", 0, 7, "strike"), "old", 0, 3);
    expectResult(applyMarkdownFormat("~~old~~", 2, 5, "strike"), "old", 0, 3);
    expectResult(applyMarkdownFormat("~~~~", 2, 2, "strike"), "", 0, 0);
    expectResult(applyMarkdownFormat("", 0, 0, "strike"), "~~~~", 2, 2);
  });
});

describe("italic", () => {
  it("wraps the selection and keeps the text selected", () => {
    expectResult(applyMarkdownFormat("hello", 0, 5, "italic"), "*hello*", 1, 6);
    expectResult(applyMarkdownFormat("a hi b", 2, 4, "italic"), "a *hi* b", 3, 5);
  });

  it("inserts an empty pair with the caret between the stars", () => {
    expectResult(applyMarkdownFormat("", 0, 0, "italic"), "**", 1, 1);
  });

  it("removes an empty italic pair when the caret is between the stars", () => {
    expectResult(applyMarkdownFormat("**", 1, 1, "italic"), "", 0, 0);
  });

  it("toggles off selections that include the markers", () => {
    expectResult(applyMarkdownFormat("*hello*", 0, 7, "italic"), "hello", 0, 5);
    expectResult(applyMarkdownFormat("*hello*", 1, 6, "italic"), "hello", 0, 5);
  });

  it("nests italic inside bold and removes one star layer again", () => {
    expectResult(
      applyMarkdownFormat("**bold**", 2, 6, "italic"),
      "***bold***",
      3,
      7,
    );
    expectResult(
      applyMarkdownFormat("***bold***", 3, 7, "italic"),
      "**bold**",
      2,
      6,
    );
  });

  it("toggles italic off when the selection includes nested markers", () => {
    expectResult(applyMarkdownFormat("***x***", 0, 7, "italic"), "**x**", 0, 5);
    expectResult(applyMarkdownFormat("***x***", 3, 4, "italic"), "**x**", 2, 3);
  });
});

describe("inline code", () => {
  it("wraps the selection and keeps it selected", () => {
    expectResult(applyMarkdownFormat("code", 0, 4, "inline-code"), "`code`", 1, 5);
    expectResult(
      applyMarkdownFormat("run code now", 4, 8, "inline-code"),
      "run `code` now",
      5,
      9,
    );
  });

  it("inserts an empty pair at a collapsed cursor and removes it again", () => {
    expectResult(
      applyMarkdownFormat("hello", 0, 0, "inline-code"),
      "``hello",
      1,
      1,
    );
    expectResult(applyMarkdownFormat("", 0, 0, "inline-code"), "``", 1, 1);
    expectResult(applyMarkdownFormat("``", 1, 1, "inline-code"), "", 0, 0);
  });

  it("unwraps selections that include or sit inside single backticks", () => {
    expectResult(applyMarkdownFormat("`code`", 0, 6, "inline-code"), "code", 0, 4);
    expectResult(applyMarkdownFormat("`code`", 1, 5, "inline-code"), "code", 0, 4);
  });

  it("uses double backticks when the selected text contains a backtick", () => {
    expectResult(
      applyMarkdownFormat("a`b", 0, 3, "inline-code"),
      "``a`b``",
      2,
      5,
    );
  });

  it("round-trips content containing a backtick", () => {
    const formatted = applyMarkdownFormat("a`b", 0, 3, "inline-code");

    expectResult(
      applyMarkdownFormat(formatted.text, formatted.from, formatted.to, "inline-code"),
      "a`b",
      0,
      3,
    );
  });

  it("unwraps double-backtick spans, including space-padded ones", () => {
    expectResult(
      applyMarkdownFormat("``code``", 2, 6, "inline-code"),
      "code",
      0,
      4,
    );
    expectResult(
      applyMarkdownFormat("``code``", 0, 8, "inline-code"),
      "code",
      0,
      4,
    );
    expectResult(
      applyMarkdownFormat("`` code ``", 0, 10, "inline-code"),
      "code",
      0,
      4,
    );
    expectResult(
      applyMarkdownFormat("`` code ``", 3, 7, "inline-code"),
      "code",
      0,
      4,
    );
    expectResult(
      applyMarkdownFormat("`` code ``", 2, 8, "inline-code"),
      "code",
      0,
      4,
    );
  });

  it("round-trips a space-padded single-backtick span", () => {
    const formatted = applyMarkdownFormat(" a", 0, 2, "inline-code");

    expectResult(formatted, "` a`", 1, 3);
    expectResult(
      applyMarkdownFormat(formatted.text, formatted.from, formatted.to, "inline-code"),
      " a",
      0,
      2,
    );
  });

  it("round-trips padded double-backtick spans around backtick content", () => {
    const leading = applyMarkdownFormat("`a", 0, 2, "inline-code");

    expectResult(leading, "`` `a ``", 3, 5);
    expectResult(
      applyMarkdownFormat(leading.text, leading.from, leading.to, "inline-code"),
      "`a",
      0,
      2,
    );

    const trailing = applyMarkdownFormat("a`", 0, 2, "inline-code");

    expectResult(trailing, "`` a` ``", 3, 5);
    expectResult(
      applyMarkdownFormat(trailing.text, trailing.from, trailing.to, "inline-code"),
      "a`",
      0,
      2,
    );
  });
});

describe("link", () => {
  it("wraps a selection and selects the url placeholder", () => {
    expectResult(
      applyMarkdownFormat("See docs now", 4, 8, "link"),
      "See [docs](url) now",
      11,
      14,
    );
  });

  it("inserts a link placeholder and selects its label at a collapsed cursor", () => {
    expectResult(
      applyMarkdownFormat("hello", 0, 0, "link"),
      "[text](url)hello",
      1,
      5,
    );
    expectResult(
      applyMarkdownFormat("hello", 5, 5, "link"),
      "hello[text](url)",
      6,
      10,
    );
  });

  it("unwraps an existing link back to its label", () => {
    expectResult(
      applyMarkdownFormat("[docs](url)", 0, 11, "link"),
      "docs",
      0,
      4,
    );

    const link = "[docs](https://example.com)";

    expectResult(
      applyMarkdownFormat(link, 0, link.length, "link"),
      "docs",
      0,
      4,
    );
  });

  it("turns a bare URL into the target and leaves the label empty", () => {
    expectResult(
      applyMarkdownFormat("https://example.com", 0, 19, "link"),
      "[](https://example.com)",
      1,
      1,
    );
    expectResult(
      applyMarkdownFormat("mailto:a@b.com", 0, 14, "link"),
      "[](mailto:a@b.com)",
      1,
      1,
    );
  });

  it("handles Chinese and emoji labels", () => {
    expectResult(
      applyMarkdownFormat("看 文档 吧", 2, 4, "link"),
      "看 [文档](url) 吧",
      7,
      10,
    );
    expectResult(
      applyMarkdownFormat("a 😀 b", 2, 4, "link"),
      "a [😀](url) b",
      7,
      10,
    );
  });
});

describe("headings", () => {
  it.each([
    ["h1", "# Title", 2, 7],
    ["h2", "## Title", 3, 8],
    ["h3", "### Title", 4, 9],
  ] as Array<[MarkdownFormatAction, string, number, number]>)(
    "adds %s to a plain line and keeps the text selected",
    (action, expected, from, to) => {
      expectResult(
        applyMarkdownFormat("Title", 0, 5, action),
        expected,
        from,
        to,
      );
    },
  );

  it.each([
    ["h1", "# Title", 2],
    ["h2", "## Title", 3],
    ["h3", "### Title", 4],
  ] as Array<[MarkdownFormatAction, string, number]>)(
    "puts the caret after the %s prefix when invoked at the start of a line",
    (action, expected, caret) => {
      expectResult(
        applyMarkdownFormat("Title", 0, 0, action),
        expected,
        caret,
        caret,
      );
    },
  );

  it("keeps the caret at the end of the line when invoked there", () => {
    expectResult(applyMarkdownFormat("Title", 5, 5, "h1"), "# Title", 7, 7);
    expectResult(applyMarkdownFormat("Title", 5, 5, "h2"), "## Title", 8, 8);
    expectResult(applyMarkdownFormat("Title", 5, 5, "h3"), "### Title", 9, 9);
  });

  it("replaces an existing heading of a different level", () => {
    expectResult(applyMarkdownFormat("## Title", 0, 8, "h1"), "# Title", 2, 7);
    expectResult(applyMarkdownFormat("# Title", 0, 7, "h2"), "## Title", 3, 8);
    expectResult(applyMarkdownFormat("### Title", 0, 9, "h2"), "## Title", 3, 8);
    expectResult(applyMarkdownFormat("# Title", 0, 7, "h3"), "### Title", 4, 9);
  });

  it("toggles the same heading level off", () => {
    expectResult(applyMarkdownFormat("# Title", 0, 7, "h1"), "Title", 0, 5);
    expectResult(applyMarkdownFormat("### Sub", 0, 7, "h3"), "Sub", 0, 3);
  });

  it("applies to every non-empty line of a multi-line selection", () => {
    expectResult(
      applyMarkdownFormat("One\nTwo", 0, 7, "h1"),
      "# One\n# Two",
      2,
      11,
    );
    expectResult(
      applyMarkdownFormat("A\nB", 0, 3, "h2"),
      "## A\n## B",
      3,
      9,
    );
  });

  it("leaves blank lines alone when formatting multiple lines", () => {
    expectResult(
      applyMarkdownFormat("One\n\nTwo", 0, 8, "h1"),
      "# One\n\n# Two",
      2,
      12,
    );
  });

  it("does not include the next line when the selection ends at its start", () => {
    expectResult(
      applyMarkdownFormat("One\nTwo", 0, 4, "h1"),
      "# One\nTwo",
      2,
      6,
    );
  });

  it("removes a heading level from all lines when they already share it", () => {
    expectResult(
      applyMarkdownFormat("# One\n# Two", 0, 11, "h1"),
      "One\nTwo",
      0,
      7,
    );
  });

  it("normalizes mixed heading levels to the requested level", () => {
    expectResult(
      applyMarkdownFormat("# One\n## Two", 0, 12, "h1"),
      "# One\n# Two",
      0,
      11,
    );
  });

  it("preserves a blockquote prefix and existing indentation", () => {
    expectResult(
      applyMarkdownFormat("> Quote", 0, 7, "h2"),
      "> ## Quote",
      5,
      10,
    );
    expectResult(
      applyMarkdownFormat("  Title", 0, 7, "h2"),
      "  ## Title",
      0,
      10,
    );
  });

  it("inserts an empty heading on an empty document", () => {
    expectResult(applyMarkdownFormat("", 0, 0, "h1"), "# ", 2, 2);
    expectResult(applyMarkdownFormat("", 0, 0, "h2"), "## ", 3, 3);
    expectResult(applyMarkdownFormat("", 0, 0, "h3"), "### ", 4, 4);
  });
});

describe("quote", () => {
  it("quotes the selected line and keeps its text selected", () => {
    expectResult(applyMarkdownFormat("Quote", 0, 5, "quote"), "> Quote", 2, 7);
    expectResult(applyMarkdownFormat("Quote", 0, 0, "quote"), "> Quote", 2, 2);
  });

  it("removes one quote level from an already quoted selection", () => {
    expectResult(applyMarkdownFormat("> Quote", 0, 7, "quote"), "Quote", 0, 5);
    expectResult(applyMarkdownFormat(">> Quote", 0, 8, "quote"), "> Quote", 2, 7);
  });

  it("quotes every non-empty line of a multi-line selection", () => {
    expectResult(
      applyMarkdownFormat("One\nTwo", 0, 7, "quote"),
      "> One\n> Two",
      2,
      11,
    );
    expectResult(
      applyMarkdownFormat("One\n\nTwo", 0, 8, "quote"),
      "> One\n\n> Two",
      2,
      12,
    );
  });

  it("unquotes every line when all lines are quoted", () => {
    expectResult(
      applyMarkdownFormat("> One\n> Two", 0, 11, "quote"),
      "One\nTwo",
      0,
      7,
    );
  });

  it("keeps indentation before the quote marker", () => {
    expectResult(
      applyMarkdownFormat("  Indented", 0, 10, "quote"),
      "  > Indented",
      4,
      12,
    );
  });

  it("inserts an empty quote on an empty document", () => {
    expectResult(applyMarkdownFormat("", 0, 0, "quote"), "> ", 2, 2);
  });
});

describe("bullet list", () => {
  it("prefixes a line or selection with dashes and keeps the text selected", () => {
    expectResult(applyMarkdownFormat("Item", 0, 4, "bullet-list"), "- Item", 2, 6);
    expectResult(applyMarkdownFormat("Item", 0, 0, "bullet-list"), "- Item", 2, 2);
    expectResult(applyMarkdownFormat("", 0, 0, "bullet-list"), "- ", 2, 2);
  });

  it("prefixes each non-empty line and skips blank lines", () => {
    expectResult(
      applyMarkdownFormat("One\nTwo", 0, 7, "bullet-list"),
      "- One\n- Two",
      2,
      11,
    );
    expectResult(
      applyMarkdownFormat("One\n\nTwo", 0, 8, "bullet-list"),
      "- One\n\n- Two",
      2,
      12,
    );
  });

  it("toggles bullets off when all selected lines already have them", () => {
    expectResult(applyMarkdownFormat("- Item", 0, 6, "bullet-list"), "Item", 0, 4);
    expectResult(
      applyMarkdownFormat("- One\n- Two", 0, 11, "bullet-list"),
      "One\nTwo",
      0,
      7,
    );
  });

  it("preserves indentation and quote prefixes", () => {
    expectResult(
      applyMarkdownFormat("  Item", 0, 6, "bullet-list"),
      "  - Item",
      0,
      8,
    );
    expectResult(
      applyMarkdownFormat("> - Item", 0, 8, "bullet-list"),
      "> Item",
      2,
      6,
    );
  });

  it("only touches the line where a selection ends at the next line start", () => {
    expectResult(
      applyMarkdownFormat("One\nTwo", 0, 4, "bullet-list"),
      "- One\nTwo",
      2,
      6,
    );
  });
});

describe("ordered list", () => {
  it("numbers the selected lines starting at 1", () => {
    expectResult(applyMarkdownFormat("Item", 0, 4, "ordered-list"), "1. Item", 3, 7);
    expectResult(
      applyMarkdownFormat("A\nB", 0, 3, "ordered-list"),
      "1. A\n2. B",
      3,
      9,
    );
    expectResult(
      applyMarkdownFormat("One\nTwo", 0, 7, "ordered-list"),
      "1. One\n2. Two",
      3,
      13,
    );
  });

  it("toggles ordered markers off when every line is already ordered", () => {
    expectResult(
      applyMarkdownFormat("1. One\n2. Two", 0, 13, "ordered-list"),
      "One\nTwo",
      0,
      7,
    );
    expectResult(applyMarkdownFormat("1) One", 0, 6, "ordered-list"), "One", 0, 3);
  });

  it("converts bullets to ordered items with incrementing numbers", () => {
    expectResult(
      applyMarkdownFormat("- One\n- Two", 0, 11, "ordered-list"),
      "1. One\n2. Two",
      3,
      13,
    );
  });

  it("preserves indentation when numbering", () => {
    expectResult(
      applyMarkdownFormat("  A\n  B", 0, 7, "ordered-list"),
      "  1. A\n  2. B",
      0,
      13,
    );
  });
});

describe("task list", () => {
  it("wraps lines as unchecked tasks and keeps the text selected", () => {
    expectResult(applyMarkdownFormat("Item", 0, 4, "task-list"), "- [ ] Item", 6, 10);
    expectResult(
      applyMarkdownFormat("A\nB", 0, 3, "task-list"),
      "- [ ] A\n- [ ] B",
      6,
      15,
    );
    expectResult(
      applyMarkdownFormat("One\nTwo", 0, 7, "task-list"),
      "- [ ] One\n- [ ] Two",
      6,
      19,
    );
  });

  it("toggles tasks off, including checked ones", () => {
    expectResult(
      applyMarkdownFormat("- [ ] Item", 0, 10, "task-list"),
      "Item",
      0,
      4,
    );
    expectResult(
      applyMarkdownFormat("- [x] Done", 0, 10, "task-list"),
      "Done",
      0,
      4,
    );
  });

  it("converts bullets and ordered items to tasks", () => {
    expectResult(
      applyMarkdownFormat("- Item", 0, 6, "task-list"),
      "- [ ] Item",
      6,
      10,
    );
    expectResult(
      applyMarkdownFormat("- One\n- Two", 0, 11, "task-list"),
      "- [ ] One\n- [ ] Two",
      6,
      19,
    );
    expectResult(
      applyMarkdownFormat("1. One", 0, 6, "task-list"),
      "- [ ] One",
      6,
      9,
    );
  });

  it("converts checked tasks to bullets", () => {
    expectResult(
      applyMarkdownFormat("- [x] Done", 0, 10, "bullet-list"),
      "- Done",
      2,
      6,
    );
  });
});

describe("code block", () => {
  it("wraps a single line in fences and keeps it selected", () => {
    expectResult(
      applyMarkdownFormat("const x = 1;", 0, 12, "code-block"),
      "```\nconst x = 1;\n```",
      4,
      16,
    );
  });

  it("wraps multiple lines and preserves a trailing newline", () => {
    expectResult(
      applyMarkdownFormat("a\nb", 0, 3, "code-block"),
      "```\na\nb\n```",
      4,
      7,
    );
    expectResult(
      applyMarkdownFormat("code\n", 0, 5, "code-block"),
      "```\ncode\n```\n",
      4,
      9,
    );
  });

  it("wraps only the touched lines inside a larger document", () => {
    expectResult(
      applyMarkdownFormat("before\nafter", 7, 12, "code-block"),
      "before\n```\nafter\n```",
      11,
      16,
    );
  });

  it("inserts an empty fenced block on an empty document", () => {
    expectResult(applyMarkdownFormat("", 0, 0, "code-block"), "```\n\n```", 4, 4);
  });

  it("unwraps when the selection includes the fences", () => {
    expectResult(
      applyMarkdownFormat("```\ncode\n```", 0, 12, "code-block"),
      "code",
      0,
      4,
    );
    expectResult(
      applyMarkdownFormat("```\na\nb\n```", 0, 11, "code-block"),
      "a\nb",
      0,
      3,
    );
  });

  it("unwraps when the selection covers all content lines", () => {
    expectResult(
      applyMarkdownFormat("```\na\nb\n```", 4, 8, "code-block"),
      "a\nb",
      0,
      3,
    );
  });

  it("unwraps when the caret is on a fence line", () => {
    expectResult(
      applyMarkdownFormat("```\ncode\n```", 0, 0, "code-block"),
      "code",
      0,
      0,
    );
    expectResult(
      applyMarkdownFormat("```\ncode\n```", 10, 10, "code-block"),
      "code",
      4,
      4,
    );
  });

  it("unwraps a single-line fenced block from inside its content", () => {
    expectResult(
      applyMarkdownFormat("```\ncode\n```", 4, 4, "code-block"),
      "code",
      0,
      0,
    );
    expectResult(
      applyMarkdownFormat("```\ncode\n```", 8, 8, "code-block"),
      "code",
      4,
      4,
    );
  });

  it("unwraps a multi-line fenced block from a caret or selection inside its content", () => {
    const fenced = "```\na\nb\n```";

    expectResult(
      applyMarkdownFormat(fenced, 4, 4, "code-block"),
      "a\nb",
      0,
      0,
    );
    expectResult(
      applyMarkdownFormat(fenced, 5, 5, "code-block"),
      "a\nb",
      1,
      1,
    );
    expectResult(
      applyMarkdownFormat(fenced, 6, 6, "code-block"),
      "a\nb",
      2,
      2,
    );
    expectResult(
      applyMarkdownFormat(fenced, 4, 6, "code-block"),
      "a\nb",
      0,
      2,
    );
    expectResult(
      applyMarkdownFormat(fenced, 6, 8, "code-block"),
      "a\nb",
      2,
      3,
    );
    expectResult(
      applyMarkdownFormat("```\na\nb\nc\n```", 6, 6, "code-block"),
      "a\nb\nc",
      2,
      2,
    );
    expectResult(
      applyMarkdownFormat("before\n```\na\nb\n```\nafter", 12, 12, "code-block"),
      "before\na\nb\nafter",
      8,
      8,
    );
  });

  it("unwraps an empty fenced block", () => {
    expectResult(applyMarkdownFormat("```\n```", 0, 0, "code-block"), "", 0, 0);
    expectResult(applyMarkdownFormat("```\n```", 4, 4, "code-block"), "", 0, 0);
  });

  it("round-trips content that ends with a newline", () => {
    const wrapped = applyMarkdownFormat("a\nb\n", 0, 4, "code-block");

    expectResult(wrapped, "```\na\nb\n```\n", 4, 8);
    expectResult(
      applyMarkdownFormat(wrapped.text, wrapped.from, wrapped.to, "code-block"),
      "a\nb\n",
      0,
      4,
    );
  });

  it("round-trips content that does not end with a newline", () => {
    const single = applyMarkdownFormat("const x = 1;", 0, 12, "code-block");

    expectResult(single, "```\nconst x = 1;\n```", 4, 16);
    expectResult(
      applyMarkdownFormat(single.text, single.from, single.to, "code-block"),
      "const x = 1;",
      0,
      12,
    );

    const multi = applyMarkdownFormat("a\nb", 0, 3, "code-block");

    expectResult(multi, "```\na\nb\n```", 4, 7);
    expectResult(
      applyMarkdownFormat(multi.text, multi.from, multi.to, "code-block"),
      "a\nb",
      0,
      3,
    );
  });
});

describe("indent and outdent", () => {
  it("indents every touched line and keeps the same text selected", () => {
    expectResult(indentMarkdownSelection("one\ntwo", 0, 7), "  one\n  two", 2, 11);
    expectResult(indentMarkdownSelection("one", 1, 2), "  one", 3, 4);
  });

  it("indents only the line under a collapsed cursor", () => {
    expectResult(indentMarkdownSelection("one\ntwo", 0, 0), "  one\ntwo", 2, 2);
  });

  it("does not indent the next line when the selection ends at its start", () => {
    expectResult(indentMarkdownSelection("one\ntwo", 0, 4), "  one\ntwo", 2, 6);
  });

  it("adds another level to already indented lines and indents blank lines in the selection", () => {
    expectResult(indentMarkdownSelection("  one", 0, 5), "    one", 2, 7);
    expectResult(
      indentMarkdownSelection("one\n\ntwo", 0, 9),
      "  one\n  \n  two",
      2,
      14,
    );
  });

  it("supports a custom indentation string", () => {
    expectResult(indentMarkdownSelection("a\nb", 0, 3, "\t"), "\ta\n\tb", 1, 5);
    expectResult(
      indentMarkdownSelection("      one", 0, 9, "    "),
      "          one",
      4,
      13,
    );
  });

  it("does nothing when the indentation string is empty", () => {
    expectResult(indentMarkdownSelection("a\nb", 0, 3, ""), "a\nb", 0, 3);
  });

  it("outdents every touched line by at most one level", () => {
    expectResult(outdentMarkdownSelection("  one\n  two", 0, 11), "one\ntwo", 0, 7);
    expectResult(outdentMarkdownSelection("    one", 0, 7), "  one", 0, 5);
    expectResult(outdentMarkdownSelection(" one", 0, 4), "one", 0, 3);
  });

  it("removes a leading tab or a partial space indent", () => {
    expectResult(outdentMarkdownSelection("\tone", 0, 4), "one", 0, 3);
    expectResult(outdentMarkdownSelection(" \tone", 0, 5), "\tone", 0, 4);
    expectResult(outdentMarkdownSelection("  ", 0, 2), "", 0, 0);
  });

  it("outdents a multi-line selection line by line", () => {
    expectResult(outdentMarkdownSelection("  a\n    b", 0, 9), "a\n  b", 0, 5);
  });

  it("supports a custom outdent width", () => {
    expectResult(
      outdentMarkdownSelection("      one", 0, 9, "    "),
      "  one",
      0,
      5,
    );
  });

  it("leaves unindented text and its selection unchanged", () => {
    expectResult(outdentMarkdownSelection("one\ntwo", 1, 6), "one\ntwo", 1, 6);
  });
});

describe("format round-trips", () => {
  it.each([
    ["bold", "hello", 0, 5],
    ["bold", "a bold b", 2, 6],
    ["strike", "hello", 0, 5],
    ["italic", "hello", 0, 5],
    ["inline-code", "code", 0, 4],
    ["inline-code", "a`b", 0, 3],
    ["inline-code", "`a", 0, 2],
    ["inline-code", "a`", 0, 2],
    ["h1", "Title", 0, 5],
    ["h2", "Title", 0, 5],
    ["h3", "Title", 0, 5],
    ["quote", "Quote", 0, 5],
    ["bullet-list", "Item", 0, 4],
    ["ordered-list", "Item", 0, 4],
    ["task-list", "Item", 0, 4],
    ["code-block", "a\nb\n", 0, 4],
    ["code-block", "a\nb", 0, 3],
    ["code-block", "const x = 1;", 0, 12],
  ] as Array<[MarkdownFormatAction, string, number, number]>)(
    "applying %s twice restores the original text and selection",
    (action, text, from, to) => {
      const once = applyMarkdownFormat(text, from, to, action);
      const twice = applyMarkdownFormat(once.text, once.from, once.to, action);

      expectResult(twice, text, from, to);
    },
  );
});

describe("Unicode handling", () => {
  it("keeps Chinese text intact when wrapping", () => {
    expectResult(
      applyMarkdownFormat("中文内容", 0, 2, "bold"),
      "**中文**内容",
      2,
      4,
    );
    expectResult(
      applyMarkdownFormat("中文内容", 2, 4, "italic"),
      "中文*内容*",
      3,
      5,
    );
    expectResult(
      applyMarkdownFormat("中文标题", 0, 4, "h1"),
      "# 中文标题",
      2,
      6,
    );
    expectResult(
      applyMarkdownFormat("中文内容", 0, 4, "bullet-list"),
      "- 中文内容",
      2,
      6,
    );
  });

  it("keeps surrogate pairs intact for selections that cover whole emoji", () => {
    const cases: Array<[MarkdownFormatAction, string, number, number, string, number, number]> = [
      ["bold", "😀abc", 0, 2, "**😀**abc", 2, 4],
      ["bold", "a😀b", 1, 3, "a**😀**b", 3, 5],
      ["italic", "😀😀", 0, 4, "*😀😀*", 1, 5],
      ["bold", "😀 hello", 3, 8, "😀 **hello**", 5, 10],
      ["bold", "中文😀中文", 2, 4, "中文**😀**中文", 4, 6],
      ["bold", "- 😀 item", 2, 4, "- **😀** item", 4, 6],
      ["italic", "hi 😀", 3, 5, "hi *😀*", 4, 6],
      ["h1", "😀\n😀", 0, 5, "# 😀\n# 😀", 2, 9],
      ["inline-code", "😀`a", 0, 4, "``😀`a``", 2, 6],
    ];

    for (const [action, text, from, to, expected, expectedFrom, expectedTo] of cases) {
      const result = applyMarkdownFormat(text, from, to, action);

      expectResult(result, expected, expectedFrom, expectedTo);
      expect(result.text, `${action} on ${text}`).not.toMatch(LONE_SURROGATE);
    }
  });

  it("selects the url placeholder after formatting an emoji label as a link", () => {
    const result = applyMarkdownFormat("a 😀 b", 2, 4, "link");

    expectResult(result, "a [😀](url) b", 7, 10);
    expect(result.text.slice(result.from, result.to)).toBe("url");
    expect(result.text).not.toMatch(LONE_SURROGATE);
  });

  it("returns the original emoji when an inline code span with an emoji is toggled off", () => {
    const wrapped = applyMarkdownFormat("😀`a", 0, 4, "inline-code");

    expect(wrapped.text).toBe("``😀`a``");
    expect(wrapped.text).not.toMatch(LONE_SURROGATE);

    const unwrapped = applyMarkdownFormat(
      wrapped.text,
      wrapped.from,
      wrapped.to,
      "inline-code",
    );

    expectResult(unwrapped, "😀`a", 0, 4);
    expect(unwrapped.text).not.toMatch(LONE_SURROGATE);
  });
});
