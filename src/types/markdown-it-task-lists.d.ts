declare module "markdown-it-task-lists" {
  import type MarkdownIt from "markdown-it";

  export type TaskListOptions = {
    /** When true the rendered checkboxes stay interactive. Defaults to false. */
    enabled?: boolean;
    /** Wrap each task item in a <label> element. */
    label?: boolean;
    /** Place the label after the checkbox (requires `label`). */
    labelAfter?: boolean;
  };

  /**
   * markdown-it plugin that renders GitHub-style task lists from list items
   * starting with `[ ]` or `[x]`.
   */
  export default function taskLists(
    md: MarkdownIt,
    options?: TaskListOptions,
  ): void;
}
