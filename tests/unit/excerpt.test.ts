import { describe, expect, it } from "vitest";
import { buildExcerpt } from "../../src/utils/excerpt";

describe("buildExcerpt", () => {
  it("returns a placeholder for empty or whitespace-only content", () => {
    expect(buildExcerpt("")).toBe("No content yet.");
    expect(buildExcerpt("  \n\t  ")).toBe("No content yet.");
  });

  it("collapses whitespace runs and trims the content", () => {
    expect(buildExcerpt("  Hello\n\nworld\t again  ")).toBe(
      "Hello world again",
    );
  });

  it("returns short content unchanged, without ellipses", () => {
    expect(buildExcerpt("Hello world")).toBe("Hello world");
    expect(buildExcerpt("a".repeat(140))).toBe("a".repeat(140));
  });

  it("truncates long content to 140 characters with a trailing ellipsis", () => {
    expect(buildExcerpt("a".repeat(200))).toBe(`${"a".repeat(140)}…`);
  });

  it("honours a custom maxLength", () => {
    expect(buildExcerpt("abcdefghijklmnopqrstuvwxyz", "", 20)).toBe(
      `${"abcdefghijklmnopqrst"}…`,
    );
  });

  it("never shrinks the limit below 16 characters", () => {
    expect(buildExcerpt("abcdefghijklmnopqrstuvwxyz", "", 10)).toBe(
      `${"abcdefghijklmnop"}…`,
    );
  });

  it("keeps the start of the content when the query does not match", () => {
    expect(buildExcerpt("Short content", "missing")).toBe("Short content");
  });

  it("keeps the start when the match is within the first 60% of the excerpt", () => {
    const content = `${"a".repeat(80)}needle${"z".repeat(100)}`;

    expect(buildExcerpt(content, "needle")).toBe(
      `${"a".repeat(80)}needle${"z".repeat(54)}…`,
    );
  });

  it("moves the window before a late match and adds ellipses on both sides", () => {
    const content = `${"x".repeat(100)}needle${"y".repeat(200)}`;

    expect(buildExcerpt(content, "needle")).toBe(
      `…${"x".repeat(32)}needle${"y".repeat(102)}…`,
    );
  });

  it("matches case-insensitively and strips a leading # from tag queries", () => {
    const content = `${"x".repeat(100)}Needle${"y".repeat(200)}`;

    expect(buildExcerpt(content, "  #needle  ")).toBe(
      `…${"x".repeat(32)}Needle${"y".repeat(102)}…`,
    );
  });

  it("only shifts the window when the match index exceeds 60% of the limit", () => {
    const atThreshold = `${"a".repeat(36)}needle${"b".repeat(100)}`;
    const pastThreshold = `${"a".repeat(37)}needle${"b".repeat(100)}`;

    expect(buildExcerpt(atThreshold, "needle", 60)).toBe(
      `${"a".repeat(36)}needle${"b".repeat(18)}…`,
    );
    expect(buildExcerpt(pastThreshold, "needle", 60)).toBe(
      `…${"a".repeat(32)}needle${"b".repeat(22)}…`,
    );
  });

  it("handles Chinese content", () => {
    const content = `这是${"中文内容".repeat(40)}`;

    expect(buildExcerpt(content)).toBe(`${content.slice(0, 140)}…`);
  });
});
