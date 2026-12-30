import { describe, expect, it } from "vitest";
import {
  buildTagTree,
  listTagNamesByFrequency,
  tagMatchesFilter,
  type TagNode,
  type TagUsage,
} from "../../src/tags/tagTree";

function usage(noteId: string, tag: string): TagUsage {
  return { noteId, tag };
}

describe("tagMatchesFilter", () => {
  it("matches the exact tag", () => {
    expect(tagMatchesFilter("work", "work")).toBe(true);
    expect(tagMatchesFilter("work/urgent", "work/urgent")).toBe(true);
  });

  it("matches nested tags under the filter", () => {
    expect(tagMatchesFilter("work/urgent", "work")).toBe(true);
    expect(tagMatchesFilter("work/urgent/deep", "work")).toBe(true);
    expect(tagMatchesFilter("work/urgent/deep", "work/urgent")).toBe(true);
  });

  it("does not match tags that only share a prefix without a slash", () => {
    expect(tagMatchesFilter("workout", "work")).toBe(false);
    expect(tagMatchesFilter("work-shop", "work")).toBe(false);
    expect(tagMatchesFilter("workflow", "work")).toBe(false);
    expect(tagMatchesFilter("work", "workout")).toBe(false);
  });

  it("does not match unrelated or shorter tags", () => {
    expect(tagMatchesFilter("personal", "work")).toBe(false);
    expect(tagMatchesFilter("work", "work/urgent")).toBe(false);
    expect(tagMatchesFilter("", "work")).toBe(false);
  });

  it("is case-insensitive and trims whitespace", () => {
    expect(tagMatchesFilter("Work", "work")).toBe(true);
    expect(tagMatchesFilter("WORK/URGENT", "work")).toBe(true);
    expect(tagMatchesFilter(" Work/Urgent ", " work ")).toBe(true);
    expect(tagMatchesFilter("C#/Test", "c#")).toBe(true);
  });

  it("treats an empty or whitespace-only filter as matching everything", () => {
    expect(tagMatchesFilter("work", "")).toBe(true);
    expect(tagMatchesFilter("work/urgent", "   ")).toBe(true);
    expect(tagMatchesFilter("", "")).toBe(true);
    expect(tagMatchesFilter("", "   ")).toBe(true);
  });
});

describe("buildTagTree", () => {
  it("returns an empty tree for no usages", () => {
    expect(buildTagTree([])).toEqual([]);
  });

  it("builds flat tags with note counts, sorted by name", () => {
    const tree = buildTagTree([
      usage("n1", "work"),
      usage("n2", "work"),
      usage("n3", "work"),
      usage("n1", "personal"),
      usage("n2", "work"),
    ]);

    expect(tree).toEqual([
      { path: "personal", name: "personal", count: 1, children: [] },
      { path: "work", name: "work", count: 3, children: [] },
    ]);
  });

  it("synthesizes a parent node for nested tags and counts distinct notes", () => {
    const tree = buildTagTree([
      usage("n1", "work/urgent"),
      usage("n2", "work/urgent"),
      usage("n3", "work/ideas"),
    ]);

    expect(tree).toEqual([
      {
        path: "work",
        name: "work",
        count: 3,
        children: [
          { path: "work/ideas", name: "ideas", count: 1, children: [] },
          { path: "work/urgent", name: "urgent", count: 2, children: [] },
        ],
      },
    ]);
  });

  it("synthesizes every missing ancestor for deep nesting", () => {
    const tree = buildTagTree([usage("n1", "a/b/c")]);

    expect(tree).toEqual([
      {
        path: "a",
        name: "a",
        count: 1,
        children: [
          {
            path: "a/b",
            name: "b",
            count: 1,
            children: [
              { path: "a/b/c", name: "c", count: 1, children: [] },
            ],
          },
        ],
      },
    ]);
  });

  it("counts each note once per ancestor even when it has several descendant tags", () => {
    const tree = buildTagTree([
      usage("n1", "a"),
      usage("n1", "a/b/c"),
      usage("n2", "a/b/c"),
      usage("n1", "a/b/d"),
      usage("n3", "a"),
      usage("n3", "a/b/d"),
    ]);

    expect(tree).toEqual([
      {
        path: "a",
        name: "a",
        count: 3,
        children: [
          {
            path: "a/b",
            name: "b",
            count: 3,
            children: [
              { path: "a/b/c", name: "c", count: 2, children: [] },
              { path: "a/b/d", name: "d", count: 2, children: [] },
            ],
          },
        ],
      },
    ]);
  });

  it("does not double-count a note that has both a parent and a child tag", () => {
    const tree = buildTagTree([
      usage("n1", "work"),
      usage("n1", "work/urgent"),
      usage("n2", "work"),
      usage("n2", "work/urgent"),
      usage("n3", "work/other"),
    ]);

    expect(tree).toEqual([
      {
        path: "work",
        name: "work",
        count: 3,
        children: [
          { path: "work/other", name: "other", count: 1, children: [] },
          { path: "work/urgent", name: "urgent", count: 2, children: [] },
        ],
      },
    ]);
  });

  it("de-duplicates repeated usages of the same tag on the same note", () => {
    const tree = buildTagTree([
      usage("n1", "work"),
      usage("n1", "work"),
      usage("n2", "work"),
    ]);

    expect(tree).toEqual([
      { path: "work", name: "work", count: 2, children: [] },
    ]);
  });

  it("normalizes case and surrounding whitespace before building the tree", () => {
    const tree = buildTagTree([
      usage("n1", " Work "),
      usage("n2", "WORK"),
      usage("n1", "Work/Urgent"),
      usage("n2", " work/urgent "),
    ]);

    expect(tree).toEqual([
      {
        path: "work",
        name: "work",
        count: 2,
        children: [
          { path: "work/urgent", name: "urgent", count: 2, children: [] },
        ],
      },
    ]);
  });

  it("keeps spaces inside a segment and supports Chinese nested tags", () => {
    // Kept as separate trees: cross-script sibling ordering follows the
    // machine locale (zh-CN sorts Chinese before Latin), which is not part of
    // the tree contract.
    expect(
      buildTagTree([
        usage("n1", "deep work/sub task"),
        usage("n2", "deep work"),
      ]),
    ).toEqual([
      {
        path: "deep work",
        name: "deep work",
        count: 2,
        children: [
          {
            path: "deep work/sub task",
            name: "sub task",
            count: 1,
            children: [],
          },
        ],
      },
    ]);

    expect(buildTagTree([usage("n1", "工作/重要")])).toEqual([
      {
        path: "工作",
        name: "工作",
        count: 1,
        children: [
          { path: "工作/重要", name: "重要", count: 1, children: [] },
        ],
      },
    ]);
  });

  it("ignores empty, blank and slash-only tags", () => {
    const tree = buildTagTree([
      usage("n1", ""),
      usage("n1", "   "),
      usage("n1", "/"),
      usage("n1", "//"),
      usage("n2", "work"),
    ]);

    expect(tree).toEqual([
      { path: "work", name: "work", count: 1, children: [] },
    ]);
  });

  it("sorts roots and sibling nodes alphabetically", () => {
    const tree = buildTagTree([
      usage("n1", "zeta"),
      usage("n1", "alpha"),
      usage("n2", "beta/x"),
      usage("n1", "beta/a"),
      usage("n2", "alpha/child"),
    ]);

    expect(tree.map((node) => node.path)).toEqual(["alpha", "beta", "zeta"]);
    expect(tree[0].children.map((node) => node.path)).toEqual([
      "alpha/child",
    ]);
    expect(tree[1].children.map((node) => node.path)).toEqual([
      "beta/a",
      "beta/x",
    ]);
    expect(tree[2].children).toEqual([]);
  });

  it("does not mutate the input usages", () => {
    const usages = [
      usage("n1", "work/urgent"),
      usage("n2", "work"),
      usage("n1", "work"),
    ];
    const snapshot = structuredClone(usages);

    buildTagTree(usages);

    expect(usages).toEqual(snapshot);
  });
});

describe("listTagNamesByFrequency", () => {
  it("returns an empty list when there are no usages", () => {
    expect(listTagNamesByFrequency([])).toEqual([]);
  });

  it("counts distinct notes per exact tag and sorts by count descending", () => {
    const frequencies = listTagNamesByFrequency([
      usage("n1", "work"),
      usage("n2", "work"),
      usage("n1", "work"),
      usage("n1", "work/urgent"),
      usage("n2", "work/urgent"),
      usage("n3", "work/urgent"),
      usage("n1", "personal"),
    ]);

    expect(frequencies).toEqual([
      { name: "work/urgent", count: 3 },
      { name: "work", count: 2 },
      { name: "personal", count: 1 },
    ]);
  });

  it("returns only real tag names, never synthesized parents", () => {
    expect(
      listTagNamesByFrequency([
        usage("n1", "projects/alpha"),
        usage("n2", "projects/alpha"),
      ]),
    ).toEqual([{ name: "projects/alpha", count: 2 }]);
  });

  it("sorts equal counts alphabetically by tag name", () => {
    expect(
      listTagNamesByFrequency([
        usage("n1", "beta"),
        usage("n2", "beta"),
        usage("n1", "alpha"),
        usage("n2", "alpha"),
        usage("n3", "gamma"),
        usage("n1", "delta"),
      ]),
    ).toEqual([
      { name: "alpha", count: 2 },
      { name: "beta", count: 2 },
      { name: "delta", count: 1 },
      { name: "gamma", count: 1 },
    ]);
  });

  it("normalizes case and trims whitespace when counting", () => {
    expect(
      listTagNamesByFrequency([
        usage("n1", " Work "),
        usage("n1", "work"),
        usage("n2", "WORK"),
      ]),
    ).toEqual([{ name: "work", count: 2 }]);

    expect(
      listTagNamesByFrequency([
        usage("n1", " 学习 "),
        usage("n2", "学习"),
        usage("n3", "学习"),
        usage("n1", " 工作 "),
      ]),
    ).toEqual([
      { name: "学习", count: 3 },
      { name: "工作", count: 1 },
    ]);
  });

  it("counts nested tags as their own entries", () => {
    expect(
      listTagNamesByFrequency([
        usage("n1", "work"),
        usage("n2", "work/urgent"),
        usage("n3", "work/urgent"),
      ]),
    ).toEqual([
      { name: "work/urgent", count: 2 },
      { name: "work", count: 1 },
    ]);
  });

  it("ignores empty and whitespace-only tags", () => {
    expect(
      listTagNamesByFrequency([
        usage("n1", ""),
        usage("n1", "   "),
        usage("n2", "work"),
      ]),
    ).toEqual([{ name: "work", count: 1 }]);
  });

  it("does not mutate the input usages", () => {
    const usages = [usage("n1", "work"), usage("n2", "work")];
    const snapshot = structuredClone(usages);

    listTagNamesByFrequency(usages);

    expect(usages).toEqual(snapshot);
  });
});

// Type-level guard: the exported node shape stays usable by the sidebar code.
const _treeTypeCheck: TagNode = {
  path: "work",
  name: "work",
  count: 0,
  children: [],
};
void _treeTypeCheck;
