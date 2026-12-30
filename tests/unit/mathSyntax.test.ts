import { describe, expect, it } from "vitest";
import {
  matchBlockMathAtLineStart,
  matchInlineMath,
  mathEditPosition,
  scanMathSpans,
  type MathSpan,
  type SourceRange,
} from "../../src/markdown/mathSyntax";

function summary(spans: readonly MathSpan[]) {
  return spans.map((span) => ({
    tex: span.tex,
    display: span.display,
    block: span.block,
    markup: span.markup,
    from: span.from,
    to: span.to,
  }));
}

describe("mathSyntax", () => {
  it("scans inline $...$, \\(...\\), $$...$$ and \\[...\\] formulas", () => {
    const source =
      "A $a$ B \\(b\\) C $$c$$ D \\[d\\] E\n\n$$\ne\n$$";
    const spans = scanMathSpans(source);

    expect(summary(spans)).toMatchObject([
      { tex: "a", display: false, block: false, markup: "$" },
      { tex: "b", display: false, block: false, markup: "\\(" },
      { tex: "c", display: true, block: false, markup: "$$" },
      { tex: "d", display: true, block: false, markup: "\\[" },
      { tex: "\ne\n", display: true, block: true, markup: "$$" },
    ]);
  });

  it("finds a multiline $$ block and leaves single-line trailing prose to inline parsing", () => {
    const source = "$$\na+b\n$$\n\ntext $$x$$ after\n\ntext $$y$$";
    const spans = scanMathSpans(source);

    expect(spans).toHaveLength(3);
    expect(spans[0]).toMatchObject({
      tex: "\na+b\n",
      block: true,
      display: true,
    });
    expect(spans[1]).toMatchObject({
      tex: "x",
      block: false,
      display: true,
    });
    expect(spans[2]).toMatchObject({
      tex: "y",
      block: false,
      display: true,
    });
    expect(spans[1].to).toBe(source.indexOf("$$x$$") + 5);
  });

  it("ignores currency, escaped delimiters and whitespace-padded single dollars", () => {
    const source = [
      "It costs $5 and $10.",
      "A price range like $5-$10 stays text.",
      "Escaped \\$x\\$ stays text.",
      "Padded $ x$ and $y $ stay text.",
      "A lone $ and an unmatched \\( here.",
      "Valid $z$.",
    ].join("\n");

    expect(summary(scanMathSpans(source))).toMatchObject([
      { tex: "z", display: false, block: false },
    ]);
  });

  it("skips excluded code/URL ranges", () => {
    const source = "`$x$` and $y$ and $$z$$";
    const excluded: SourceRange[] = [[0, 5]];
    const spans = scanMathSpans(source, excluded);

    expect(summary(spans)).toMatchObject([
      { tex: "y", display: false, block: false },
      { tex: "z", display: true, block: false },
    ]);
  });

  it("matches standalone block math only when delimiters fence the lines", () => {
    expect(matchBlockMathAtLineStart("$$\na\n$$", 0)).toMatchObject({
      tex: "\na\n",
      block: true,
    });
    expect(matchBlockMathAtLineStart("   $$a$$   ", 0)).toMatchObject({
      tex: "a",
      block: true,
    });
    expect(matchBlockMathAtLineStart("    $$a$$", 0)).toBeNull();
    expect(matchBlockMathAtLineStart("$$a$$ trailing", 0)).toBeNull();
    expect(matchBlockMathAtLineStart("text $$a$$", 0)).toBeNull();
    expect(matchBlockMathAtLineStart("$$unclosed", 0)).toBeNull();
  });

  it("matches inline math only within the supplied line", () => {
    const source = "before $a$ \\(b\\) $$c$$ after";
    const end = source.length;

    expect(matchInlineMath(source, source.indexOf("$a$"), end)).toMatchObject({
      tex: "a",
      display: false,
    });
    expect(matchInlineMath(source, source.indexOf("\\("), end)).toMatchObject({
      tex: "b",
      display: false,
    });
    expect(matchInlineMath(source, source.indexOf("$$c$$"), end)).toMatchObject({
      tex: "c",
      display: true,
      block: false,
    });
    expect(matchInlineMath("$a\nb$", 0, 2)).toBeNull();
    expect(matchInlineMath("$a$", 4, 3)).toBeNull();
  });

  it("places the edit caret at the first TeX token for rendered widgets", () => {
    const block = scanMathSpans("$$\n  \\frac{a}{b}\n$$")[0];
    const inline = scanMathSpans("x $a+b$ y")[0];

    expect(block.tex[mathEditPosition(block) - block.contentFrom]).toBe("\\");
    expect(inline.tex[mathEditPosition(inline) - inline.contentFrom]).toBe("a");
    expect(mathEditPosition(block)).toBeGreaterThan(block.from);
    expect(mathEditPosition(block)).toBeLessThanOrEqual(block.to);
  });
});
