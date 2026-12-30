import { describe, expect, it } from "vitest";
import { renderMarkdownToHtml } from "../../src/markdown/renderMarkdown";

function anchors(html: string): string[] {
  return html.match(/<a\b[^>]*>[\s\S]*?<\/a>/g) ?? [];
}

function images(html: string): string[] {
  return html.match(/<img\b[^>]*>/g) ?? [];
}

function inputs(html: string): string[] {
  return html.match(/<input\b[^>]*>/g) ?? [];
}

describe("renderMarkdownToHtml", () => {
  it("returns an empty string for empty or whitespace-only input", () => {
    expect(renderMarkdownToHtml("")).toBe("");
    expect(renderMarkdownToHtml("   \n\t \n")).toBe("");
  });

  describe("headings", () => {
    it("renders headings with stable ids", () => {
      const html = renderMarkdownToHtml(
        "# Title\n\n## Subtitle\n\n### Third\n\n###### Sixth",
      );

      expect(html).toContain('<h1 id="title">Title</h1>');
      expect(html).toContain('<h2 id="subtitle">Subtitle</h2>');
      expect(html).toContain('<h3 id="third">Third</h3>');
      expect(html).toContain('<h6 id="sixth">Sixth</h6>');
    });

    it("gives duplicate headings unique ids", () => {
      const html = renderMarkdownToHtml("## Same\n\n## Same\n\n## Same");

      expect(html).toContain('<h2 id="same">Same</h2>');
      expect(html).toContain('<h2 id="same-2">Same</h2>');
      expect(html).toContain('<h2 id="same-3">Same</h2>');
    });

    it("keeps Chinese text and turns punctuation/spaces into slug characters", () => {
      const chinese = renderMarkdownToHtml("## 中文标题");
      const punctuation = renderMarkdownToHtml("## Hello, World!");

      expect(chinese).toContain('<h2 id="中文标题">中文标题</h2>');
      expect(punctuation).toContain('<h2 id="hello-world">Hello, World!</h2>');
    });
  });

  describe("inline formatting", () => {
    it("renders bold, italic, strong, emphasis and strikethrough", () => {
      const html = renderMarkdownToHtml(
        "**bold** *italic* ~~gone~~ __strong__ _em_",
      );

      expect(html).toContain("<strong>bold</strong>");
      expect(html).toContain("<em>italic</em>");
      expect(html).toContain("<s>gone</s>");
      expect(html).toContain("<strong>strong</strong>");
      expect(html).toContain("<em>em</em>");
    });

    it("renders inline code and escapes HTML inside it", () => {
      const html = renderMarkdownToHtml("`inline <b>code</b>`");

      expect(html).toContain(
        "<code>inline &lt;b&gt;code&lt;/b&gt;</code>",
      );
      expect(html).not.toContain("<b>");
    });
  });

  describe("links and images", () => {
    it("opens external links in a new browsing context with safe rel attributes", () => {
      const html = renderMarkdownToHtml(
        "[Example](https://example.com) and [Mail](mailto:a@b.com)",
      );
      const links = anchors(html);

      expect(links).toHaveLength(2);
      expect(links[0]).toContain('href="https://example.com"');
      expect(links[0]).toContain('target="_blank"');
      expect(links[0]).toContain('rel="noopener noreferrer nofollow"');
      expect(links[0]).toContain(">Example</a>");
      expect(links[1]).toContain('href="mailto:a@b.com"');
      expect(links[1]).toContain('target="_blank"');
      expect(links[1]).toContain('rel="noopener noreferrer nofollow"');
    });

    it("keeps in-page and relative links in the same window", () => {
      const html = renderMarkdownToHtml(
        "[Anchor](#section) and [Docs](./docs/notes) and [Root](/home)",
      );
      const links = anchors(html);

      expect(links).toHaveLength(3);
      expect(links[0]).toContain('href="#section"');
      expect(links[0]).not.toContain("target=");
      expect(links[1]).toContain('href="./docs/notes"');
      expect(links[1]).not.toContain("target=");
      expect(links[2]).toContain('href="/home"');
      expect(links[2]).not.toContain("target=");
    });

    it("linkifies bare URLs and supports autolinks", () => {
      const bare = renderMarkdownToHtml("Visit https://example.com now");
      const auto = renderMarkdownToHtml("<https://example.com/path>");
      const bareLinks = anchors(bare);
      const autoLinks = anchors(auto);

      expect(bareLinks).toHaveLength(1);
      expect(bareLinks[0]).toContain('href="https://example.com"');
      expect(bareLinks[0]).toContain('target="_blank"');
      expect(bareLinks[0]).toContain(">https://example.com</a>");

      expect(autoLinks).toHaveLength(1);
      expect(autoLinks[0]).toContain('href="https://example.com/path"');
      expect(autoLinks[0]).toContain('target="_blank"');
    });

    it("renders images with alt text, lazy loading and no referrer", () => {
      const html = renderMarkdownToHtml(
        '![Alt](https://example.com/a.png "Title")',
      );
      const imgs = images(html);

      expect(imgs).toHaveLength(1);
      expect(imgs[0]).toContain('src="https://example.com/a.png"');
      expect(imgs[0]).toContain('alt="Alt"');
      expect(imgs[0]).toContain('title="Title"');
      expect(imgs[0]).toContain('loading="lazy"');
      expect(imgs[0]).toContain('decoding="async"');
      expect(imgs[0]).toContain('referrerpolicy="no-referrer"');
    });
  });

  describe("lists and task lists", () => {
    it("renders nested unordered and ordered lists", () => {
      const unordered = renderMarkdownToHtml("- one\n- two\n  - nested");
      const ordered = renderMarkdownToHtml("1. one\n2. two");

      expect(unordered).toContain("<li>one</li>");
      expect(unordered).toContain("<li>two");
      expect(unordered).toContain("<li>nested</li>");
      expect((unordered.match(/<ul>/g) ?? []).length).toBe(2);

      expect(ordered).toContain("<ol>");
      expect(ordered).toContain("<li>one</li>");
      expect(ordered).toContain("<li>two</li>");
    });

    it("renders read-only task list checkboxes with checked state", () => {
      const html = renderMarkdownToHtml("- [ ] todo\n- [x] done");
      const checkboxes = inputs(html);

      expect(html).toContain("contains-task-list");
      expect(html).toContain("task-list-item");
      expect(checkboxes).toHaveLength(2);

      for (const checkbox of checkboxes) {
        expect(checkbox).toMatch(/type="checkbox"/);
        expect(checkbox).toMatch(/\bdisabled\b/);
        expect(checkbox).not.toMatch(/\bon[a-z]+\s*=/i);
      }

      expect(checkboxes[0]).not.toMatch(/\bchecked\b/);
      expect(checkboxes[1]).toMatch(/\bchecked\b/);
      expect(html).toContain("todo");
      expect(html).toContain("done");
    });
  });

  describe("blockquotes, tables, rules and line breaks", () => {
    it("renders nested blockquotes", () => {
      const html = renderMarkdownToHtml("> quote\n>\n> > nested");

      expect((html.match(/<blockquote>/g) ?? []).length).toBe(2);
      expect(html).toContain("<p>quote</p>");
      expect(html).toContain("<p>nested</p>");
    });

    it("renders tables inside a scroll wrapper with alignment classes instead of inline styles", () => {
      const html = renderMarkdownToHtml(
        "| Name | Age |\n| --- | :---: |\n| Ada | 36 |\n| Lin | 28 |",
      );

      expect(html).toContain('<div class="md-table-scroll"><table>');
      expect(html).toMatch(/<\/table>\s*<\/div>/);
      expect(html).toContain("<th>Name</th>");
      expect(html).toContain('<th class="md-align-center">Age</th>');
      expect(html).toContain("<td>Ada</td>");
      expect(html).toContain('<td class="md-align-center">36</td>');
      expect(html).not.toContain("style=");
    });

    it("renders horizontal rules between paragraphs", () => {
      const html = renderMarkdownToHtml("before\n\n---\n\nafter");

      expect(html).toContain("<p>before</p>");
      expect(html).toContain("<hr>");
      expect(html).toContain("<p>after</p>");
    });

    it("converts single newlines to line breaks and blank lines to paragraphs", () => {
      const soft = renderMarkdownToHtml("line one\nline two");
      const paragraphs = renderMarkdownToHtml("paragraph one\n\nparagraph two");

      expect(soft).toContain("<br>");
      expect(soft).toContain("line one");
      expect(soft).toContain("line two");
      expect((paragraphs.match(/<p>/g) ?? []).length).toBe(2);
      expect(paragraphs).toContain("<p>paragraph one</p>");
      expect(paragraphs).toContain("<p>paragraph two</p>");
    });
  });

  describe("code blocks", () => {
    it("highlights known fenced languages and escapes code content", () => {
      const html = renderMarkdownToHtml(
        "```js\nconst x = 1;\n// <script>\n```",
      );

      expect(html).toContain('<pre class="md-code-block">');
      expect(html).toContain('<code class="hljs language-js">');
      expect(html).toContain("hljs-keyword");
      expect(html).toContain("hljs-number");
      expect(html).toContain("hljs-comment");
      expect(html).toContain("&lt;script&gt;");
      expect(html).not.toMatch(/<script\b/i);
    });

    it("falls back to escaped plain text for unknown or missing languages", () => {
      const unknown = renderMarkdownToHtml(
        "```unknownlang\nhello <world>\n```",
      );
      const plain = renderMarkdownToHtml("```\nplain code\n```");

      expect(unknown).toContain('<code class="hljs language-plaintext">');
      expect(unknown).toContain("hello &lt;world&gt;");
      expect(unknown).not.toContain("<world>");

      expect(plain).toContain('<code class="hljs language-plaintext">');
      expect(plain).toContain("plain code");
    });

    it("renders indented code blocks as preformatted code", () => {
      const html = renderMarkdownToHtml("    indented code");

      expect(html).toContain("<pre><code>");
      expect(html).toContain("indented code");
    });
  });

  describe("math (KaTeX)", () => {
    it("renders inline $...$ and \\(...\\) formulas with KaTeX", () => {
      const html = renderMarkdownToHtml(
        "Euler: $e^{i\\pi}+1=0$ and \\(a^2+b^2=c^2\\).",
      );

      expect(html).toContain('class="md-math-inline"');
      expect(html.match(/class="katex"/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
      expect(html).not.toContain("\uE000QNMATH");
      expect(html).not.toContain('class="md-math-error');
    });

    it("renders standalone $$...$$ and \\[...\\] formulas as display blocks", () => {
      const dollar = renderMarkdownToHtml(
        "# Formula\n\n$$\na^2+b^2=c^2\n$$",
      );
      const bracket = renderMarkdownToHtml(
        "Before\n\n\\[\n\\frac{1}{2}\n\\]\n\nAfter",
      );

      expect(dollar).toContain('class="md-math-block"');
      expect(dollar).toContain('class="katex-display"');
      expect(dollar).not.toContain("<pre");
      expect(bracket).toContain('class="md-math-block"');
      expect(bracket).toContain('class="katex-display"');
      expect(bracket).toContain("<p>Before</p>");
      expect(bracket).toContain("<p>After</p>");
    });

    it("keeps single-dollar currency and escaped dollars as plain text", () => {
      const currency = renderMarkdownToHtml("It costs $5 and $10 today.");
      const range = renderMarkdownToHtml("A range from $5-$10 stays text.");
      const escaped = renderMarkdownToHtml("Price is \\$5, not math.");

      expect(currency).not.toContain("katex");
      expect(currency).toContain("$5 and $10");
      expect(range).not.toContain("katex");
      expect(range).toContain("$5-$10");
      expect(escaped).not.toContain("katex");
      expect(escaped).toContain("$5");
    });

    it("does not parse math inside inline code or fenced code blocks", () => {
      const inline = renderMarkdownToHtml("`$x$` and ``\\(y\\)``");
      const fenced = renderMarkdownToHtml("```\n$z$\n$$\na\n$$\n```");

      expect(inline).not.toContain("katex");
      expect(inline).toContain("$x$");
      expect(inline).toContain("\\(y\\)");
      expect(fenced).not.toContain("katex");
      expect(fenced).toContain("$z$");
    });

    it("supports common KaTeX structures such as fractions, matrices and aligned blocks", () => {
      const html = renderMarkdownToHtml(
        "$$\n\\begin{aligned}\n\\frac{1}{2} + \\sqrt{x} &= y \\\\\n\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}\n\\end{aligned}\n$$",
      );

      expect(html).toContain('class="katex-display"');
      expect(html).toContain("katex-html");
      expect(html).not.toContain('class="md-math-error');
    });

    it("shows invalid TeX as escaped error text instead of throwing", () => {
      const html = renderMarkdownToHtml("$\\notarealcommand{x}$");

      expect(html).toContain("md-math-error");
      expect(html).toContain("\\notarealcommand{x}");
      expect(html).not.toMatch(/<script\b/i);
    });

    it("keeps KaTeX trust disabled for link and style commands", () => {
      const link = renderMarkdownToHtml(
        "$\\href{javascript:alert(1)}{click}$",
      );
      const style = renderMarkdownToHtml(
        "$\\htmlStyle{color:red}{text}$",
      );
      const raw = renderMarkdownToHtml(
        "$\\htmlData{foo=bar}{x}$ <img src=x onerror=alert(1)>",
      );
      const textPayload = renderMarkdownToHtml(
        "$\\text{<img src=x onerror=alert(1)>}$",
      );

      for (const html of [link, style, raw, textPayload]) {
        expect(html).not.toMatch(/<script\b/i);
        expect(html).not.toMatch(/<[^>]*\bon[a-z]+\s*=/i);
        expect(html).not.toContain("href=\"javascript:");
      }

      expect(link).not.toMatch(/<a\b/i);
      expect(style).not.toMatch(/style\s*=\s*["'][^"']*color\s*:\s*red/i);
      expect(raw).not.toContain("<img");
      expect(textPayload).not.toContain("<img");
    });
  });

  describe("sanitization", () => {
    it("escapes raw HTML script tags instead of executing them", () => {
      const html = renderMarkdownToHtml(
        '<script>alert("xss")</script>\n\nafter',
      );

      expect(html).not.toMatch(/<\/?script\b/i);
      expect(html).toContain("&lt;script&gt;");
      expect(html).toContain("after");
    });

    it("escapes raw HTML tags with event handlers", () => {
      const image = renderMarkdownToHtml(
        '<img src=x onerror="alert(1)">',
      );
      const iframe = renderMarkdownToHtml(
        '<iframe src="https://evil.example"></iframe>',
      );
      const svg = renderMarkdownToHtml('<svg onload="alert(1)"></svg>');
      const anchor = renderMarkdownToHtml(
        '<a href="javascript:alert(1)">click</a>',
      );

      for (const html of [image, iframe, svg, anchor]) {
        expect(html).not.toMatch(/<[^>]*\bon[a-z]+\s*=/i);
      }

      expect(image).not.toContain("<img");
      expect(image).toContain("&lt;img");
      expect(iframe).not.toContain("<iframe");
      expect(iframe).toContain("&lt;iframe");
      expect(svg).not.toContain("<svg");
      expect(svg).toContain("&lt;svg");
      expect(anchor).not.toMatch(/<a\b/i);
      expect(anchor).toContain("&lt;a");
    });

    it.each([
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "vbscript:msgbox(1)",
      "data:text/html;base64,PHNjcmlwdD4=",
    ])("does not turn the dangerous URL %s into a link", (target) => {
      const html = renderMarkdownToHtml(`[x](${target})`);

      expect(html).not.toMatch(/<a\b/i);
      expect(html).not.toMatch(/\bhref\s*=/i);
      expect(html).not.toContain("<script");
    });

    it("does not render javascript: image sources", () => {
      const html = renderMarkdownToHtml("![x](javascript:alert(1))");

      expect(html).not.toMatch(/<img\b/i);
      expect(html).not.toMatch(/\bsrc\s*=/i);
      expect(html).toContain("![x]");
    });

    it("does not let link URLs break out into event-handler attributes", () => {
      const html = renderMarkdownToHtml(
        '[x](https://example.com/" onmouseover="alert(1))',
      );
      const links = anchors(html);

      expect(links).toHaveLength(1);
      expect(links[0]).toContain('href="https://example.com/"');
      expect(links[0]).not.toMatch(/\bonmouseover\b/i);
      expect(html).not.toMatch(/<[^>]*\bonmouseover\s*=/i);
      expect(html).toContain("&quot; onmouseover=&quot;");
    });
  });
});
