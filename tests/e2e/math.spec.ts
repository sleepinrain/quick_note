import { expect, test } from "@playwright/test";
import {
  appendToEditor,
  clickAndWaitForClose,
  expectQuickNoteSaved,
  makeNote,
  openPreviewFromSearch,
  openQuickNoteFromSearch,
  openSeededApp,
  readStoredNotes,
  waitForReady,
  waitForStoredNotes,
} from "./helpers";

function mathEditorContent(page: import("@playwright/test").Page) {
  return page.evaluate(
    () => document.querySelector(".markdown-editor .cm-content")?.textContent ?? "",
  );
}

test.describe("math formulas (KaTeX live preview)", () => {
  test("renders typed inline and block formulas after Enter, and clicking a formula reveals its source", async ({
    page,
  }) => {
    await openSeededApp(page, [
      makeNote({
        id: "note-math-edit",
        title: "Math edit",
        content: "# Math edit\n\nStart here",
        tags: [],
      }),
    ]);

    await appendToEditor(
      page,
      "\n\nInline: $E = mc^2$ and \\(a^2 + b^2 = c^2\\)",
    );

    // The first inline formula is already rendered because the caret moved
    // past it; the formula under the caret stays as source until Enter.
    await expect(page.locator(".md-math-widget-inline")).toHaveCount(1);
    await expect(page.locator(".markdown-preview .katex")).toHaveCount(2);
    expect(await mathEditorContent(page)).toContain("a^2 + b^2 = c^2");

    await page.keyboard.press("Enter");
    await expect(page.locator(".md-math-widget-inline")).toHaveCount(2);
    await expect(page.locator(".md-math-widget-block")).toHaveCount(0);

    // A multiline display formula stays editable source until the closing line
    // is committed with Enter.
    await page.keyboard.insertText(
      "$$\n\\frac{1}{2} + \\sqrt{x} = y\n$$",
    );
    await expect(page.locator(".md-math-widget-block")).toHaveCount(0);
    expect(await mathEditorContent(page)).toContain("\\frac{1}{2}");

    await page.keyboard.press("Enter");
    await expect(page.locator(".md-math-widget-block")).toHaveCount(1);
    await expect(page.locator(".markdown-preview .md-math-block")).toHaveCount(
      1,
    );
    await expect(page.locator(".markdown-preview .katex-display")).toHaveCount(
      1,
    );

    // Clicking a rendered inline formula swaps it back to source with focus.
    const firstInline = page.locator(".md-math-widget-inline").first();

    await expect(firstInline).toBeVisible();
    await firstInline.click();
    await expect
      .poll(() => mathEditorContent(page))
      .toContain("$E = mc^2$");
    await expect(page.locator(".md-math-widget-inline")).toHaveCount(1);
    await expect(page.getByTestId("markdown-editor-input")).toBeFocused();

    // Moving the caret away renders it again.
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await expect(page.locator(".md-math-widget-inline")).toHaveCount(2);

    // Source is still Markdown; reloading re-renders all formulas.
    const stored = await waitForStoredNotes(
      page,
      (notes) =>
        notes
          .find((note) => note.id === "note-math-edit")
          ?.content.includes("\\frac{1}{2} + \\sqrt{x} = y") === true,
    );
    const mathNote = stored.find((note) => note.id === "note-math-edit")!;

    expect(mathNote.content).toContain("$E = mc^2$");
    expect(mathNote.content).toContain("$$\n\\frac{1}{2}");

    await page.reload();
    await waitForReady(page);
    await expect(page.locator(".md-math-widget-inline")).toHaveCount(2);
    await expect(page.locator(".md-math-widget-block")).toHaveCount(1);
    await expect(page.locator(".markdown-preview .katex")).toHaveCount(3);
  });

  test("renders formulas at the start of a note on load and in the Note Preview window", async ({
    page,
  }) => {
    const formulaFirst = makeNote({
      id: "note-math-first",
      title: "Formula first",
      content: [
        "$$",
        "a^2+b^2=c^2",
        "$$",
        "",
        "Inline $x$ and \\(\\alpha\\).",
        "",
        "$$",
        "\\int_0^1 x\\,dx = \\frac{1}{2}",
        "$$",
      ].join("\n"),
      tags: ["math"],
      updatedAt: new Date().toISOString(),
    });

    await openSeededApp(page, [formulaFirst]);

    // The initial caret sits at position 0; formulas must still render.
    await expect(page.locator(".md-math-widget-inline")).toHaveCount(2);
    await expect(page.locator(".md-math-widget-block")).toHaveCount(2);

    const preview = await openPreviewFromSearch(page, "note-math-first");

    await expect(preview.locator('[data-testid="preview-content"] .katex')).toHaveCount(
      4,
    );
    await expect(
      preview.locator('[data-testid="preview-content"] .md-math-block .katex-display'),
    ).toHaveCount(2);

    await clickAndWaitForClose(preview, preview.getByTestId("preview-close"));
  });

  test("keeps math inside code blocks, inline code and dollar prices as plain text", async ({
    page,
  }) => {
    const content = [
      "# Code and currency",
      "",
      "Prices: $5 and $10.",
      "",
      "Inline code `$x$` stays code.",
      "",
      "```tex",
      "$y$",
      "$$",
      "a",
      "$$",
      "```",
      "",
      "Real inline $a^2$ and",
      "",
      "$$",
      "b^2",
      "$$",
    ].join("\n");

    await openSeededApp(page, [
      makeNote({
        id: "note-math-code",
        title: "Code and currency",
        content,
        tags: [],
      }),
    ]);

    await expect(page.locator(".md-math-widget-inline")).toHaveCount(1);
    await expect(page.locator(".md-math-widget-block")).toHaveCount(1);
    await expect(page.locator(".markdown-preview .katex")).toHaveCount(2);
    await expect(page.locator(".markdown-preview .md-math-block")).toHaveCount(1);

    const editorDom = await mathEditorContent(page);

    expect(editorDom).toContain("Prices: $5 and $10.");
    expect(editorDom).toContain("`$x$`");
    expect(editorDom).toContain("$y$");
  });

  test("keeps invalid TeX editable in the editor and shows an error fallback in preview", async ({
    page,
  }) => {
    await openSeededApp(page, [
      makeNote({
        id: "note-math-invalid",
        title: "Invalid math",
        content: "# Invalid math\n\n$\\notarealcommand{x}$",
        tags: [],
      }),
    ]);

    await expect(page.locator(".md-math-widget")).toHaveCount(0);
    await expect(page.locator(".markdown-preview .md-math-error")).toBeVisible();
    await expect(page.locator(".markdown-preview .md-math-error")).toContainText(
      "\\notarealcommand{x}",
    );
    await expect
      .poll(() => mathEditorContent(page))
      .toContain("\\notarealcommand{x}");
    await expect(page.locator(".markdown-preview .katex")).toHaveCount(0);
  });

  test("renders formulas live in the quick-note window while saving Markdown source", async ({
    page,
  }) => {
    await openSeededApp(page);
    const quickNote = await openQuickNoteFromSearch(page);

    await quickNote.keyboard.insertText(
      "# Quick math\n\nInline: $\\frac{a}{b} + \\sqrt{x}$",
    );
    await quickNote.waitForTimeout(150);
    await expect(quickNote.locator(".md-math-widget-inline")).toHaveCount(0);

    await quickNote.keyboard.press("Enter");
    await expect(quickNote.locator(".md-math-widget-inline")).toHaveCount(1);

    await quickNote.keyboard.insertText(
      "$$\n\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}\n$$",
    );
    await expect(quickNote.locator(".md-math-widget-block")).toHaveCount(0);
    await quickNote.keyboard.press("Enter");
    await expect(quickNote.locator(".md-math-widget-block")).toHaveCount(1);

    await expectQuickNoteSaved(quickNote);

    const stored = await waitForStoredNotes(
      page,
      (notes) =>
        notes.some(
          (note) =>
            note.title === "Quick math" &&
            note.content.includes("$\\frac{a}{b} + \\sqrt{x}$") &&
            note.content.includes(
              "$$\n\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}\n$$",
            ),
        ),
      "quick-note formula source should be saved as Markdown",
    );
    const created = stored.find((note) => note.title === "Quick math")!;

    expect(created.content).toContain("\\frac{a}{b}");
    expect(created.content).not.toContain("<span");
    expect(created.content).not.toContain("katex");

    // Clicking the rendered block formula reveals its source for editing.
    await quickNote.locator(".md-math-widget-block").first().click();
    await expect
      .poll(() => quickNote.locator(".cm-content").innerText())
      .toContain("\\sum_{n=1}");
    await expect(quickNote.locator(".md-math-widget-block")).toHaveCount(0);

    await clickAndWaitForClose(
      quickNote,
      quickNote.getByTestId("quick-note-close"),
    );

    await expect(
      page.getByTestId("note-list-item").filter({ hasText: "Quick math" }),
    ).toHaveCount(1);
    expect(await readStoredNotes(page)).toHaveLength(5);
  });
});
