import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import {
  StateField,
  type EditorState,
  type Extension,
  type Range,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  WidgetType,
  type DecorationSet,
} from "@codemirror/view";
import { renderMathToHtml } from "./mathRender";
import {
  mathEditPosition,
  scanMathSpans,
  type MathSpan,
  type SourceRange,
} from "./mathSyntax";

/** Syntax-tree ranges whose contents must never be turned into math widgets. */
const EXCLUDED_NODE_NAMES = new Set([
  "CodeBlock",
  "FencedCode",
  "InlineCode",
  "HTMLBlock",
  "CommentBlock",
  "ProcessingInstructionBlock",
  "URL",
  "Autolink",
  "Image",
  "LinkReference",
]);

const SYNTAX_PARSE_BUDGET_MS = 150;

type MathWidgetState = {
  spans: MathSpan[];
  decorations: DecorationSet;
};

function collectExcludedRanges(state: EditorState): SourceRange[] {
  const tree =
    ensureSyntaxTree(state, state.doc.length, SYNTAX_PARSE_BUDGET_MS) ??
    syntaxTree(state);
  const ranges: SourceRange[] = [];

  tree.iterate({
    enter(node) {
      if (EXCLUDED_NODE_NAMES.has(node.name)) {
        ranges.push([node.from, node.to]);
      }
    },
  });

  return ranges;
}

function selectionRevealsSpan(state: EditorState, span: MathSpan): boolean {
  return state.selection.ranges.some((range) => {
    if (range.empty) {
      // Keep the closing delimiter visible while it is being typed; pressing
      // Enter moves the caret past it, which immediately shows the formula.
      return span.from < range.head && range.head <= span.to;
    }

    return range.from < span.to && range.to > span.from;
  });
}

class MathWidget extends WidgetType {
  constructor(
    readonly tex: string,
    readonly html: string,
    readonly display: boolean,
    readonly block: boolean,
    readonly editPos: number,
  ) {
    super();
  }

  eq(other: MathWidget): boolean {
    return (
      other.tex === this.tex &&
      other.display === this.display &&
      other.block === this.block &&
      other.editPos === this.editPos
    );
  }

  toDOM(view: EditorView): HTMLElement {
    const element = document.createElement(this.block ? "div" : "span");

    element.className = [
      "md-math-widget",
      this.block ? "md-math-widget-block" : "md-math-widget-inline",
      this.display && !this.block ? "md-math-widget-display-inline" : "",
    ]
      .filter(Boolean)
      .join(" ");
    element.innerHTML = this.html;
    element.title = "Click to edit formula";
    element.setAttribute("role", "math");
    element.addEventListener("mousedown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      view.dispatch({
        selection: { anchor: this.editPos },
        scrollIntoView: true,
      });
      view.focus();
    });

    return element;
  }

  ignoreEvent(): boolean {
    // The handler above turns a click into "show and focus the source".
    return true;
  }
}

function buildDecorations(
  state: EditorState,
  spans: readonly MathSpan[],
): DecorationSet {
  const ranges: Array<Range<Decoration>> = [];

  for (const span of spans) {
    if (selectionRevealsSpan(state, span)) {
      continue;
    }

    const tex = span.tex.trim();
    const rendered = renderMathToHtml(tex, span.display);

    // Invalid TeX stays as editable source instead of hiding the mistake
    // behind a broken widget; the preview shows the error explicitly.
    if (!rendered.ok) {
      continue;
    }

    const widget = new MathWidget(
      tex,
      rendered.html,
      span.display,
      span.block,
      mathEditPosition(span),
    );

    if (span.block) {
      const firstLine = state.doc.lineAt(span.from);
      const lastLine = state.doc.lineAt(Math.min(span.to, state.doc.length));
      const from = firstLine.from;
      const to = lastLine.to < state.doc.length ? lastLine.to + 1 : lastLine.to;

      ranges.push(
        Decoration.replace({
          widget,
          block: true,
          inclusive: false,
        }).range(from, to),
      );
    } else {
      ranges.push(
        Decoration.replace({ widget, inclusive: false }).range(
          span.from,
          span.to,
        ),
      );
    }
  }

  return Decoration.set(ranges, true);
}

function buildState(state: EditorState): MathWidgetState {
  const source = state.doc.toString();

  // Most notes contain no math at all: avoid parsing the Markdown syntax tree
  // until a potential delimiter is present.
  if (
    !source.includes("$") &&
    !source.includes("\\(") &&
    !source.includes("\\[")
  ) {
    return { spans: [], decorations: Decoration.none };
  }

  if (scanMathSpans(source).length === 0) {
    return { spans: [], decorations: Decoration.none };
  }

  const spans = scanMathSpans(source, collectExcludedRanges(state));

  return {
    spans,
    decorations: buildDecorations(state, spans),
  };
}

const mathWidgetField = StateField.define<MathWidgetState>({
  create(state) {
    return buildState(state);
  },
  update(value, transaction) {
    if (transaction.docChanged) {
      return buildState(transaction.state);
    }

    if (transaction.selection) {
      return {
        spans: value.spans,
        decorations: buildDecorations(transaction.state, value.spans),
      };
    }

    return value;
  },
  provide(field) {
    return EditorView.decorations.from(field, (value) => value.decorations);
  },
});

/**
 * CodeMirror extension that renders complete TeX formulas as widgets while
 * preserving the underlying Markdown/LaTeX source. Moving the caret into a
 * formula (or clicking its rendered widget) reveals the source for editing.
 */
export function mathWidgets(): Extension {
  return mathWidgetField;
}
