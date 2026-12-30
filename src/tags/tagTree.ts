export type TagUsage = {
  noteId: string;
  tag: string;
};

export type TagNode = {
  /** Full normalized tag path, e.g. `work/urgent`. */
  path: string;
  /** Segment shown in the sidebar, e.g. `urgent`. */
  name: string;
  /** Number of distinct notes tagged with this path or any descendant. */
  count: number;
  children: TagNode[];
};

export type TagFrequency = {
  name: string;
  count: number;
};

type MutableTagNode = {
  path: string;
  name: string;
  noteIds: Set<string>;
  children: Map<string, MutableTagNode>;
};

function normalizeTag(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * A tag filter matches the tag itself and any nested tag under it.
 * `work` matches `work` and `work/urgent`, but never `workout`.
 */
export function tagMatchesFilter(tag: string, filter: string): boolean {
  const normalizedTag = normalizeTag(tag);
  const normalizedFilter = normalizeTag(filter);

  if (!normalizedFilter) {
    return true;
  }

  return (
    normalizedTag === normalizedFilter ||
    normalizedTag.startsWith(`${normalizedFilter}/`)
  );
}

/**
 * Build a hierarchical tag tree from note/tag pairs. Parent tags are
 * synthesized when only nested tags exist; counts de-duplicate notes so a note
 * carrying both `work` and `work/urgent` is counted once under `work`.
 */
export function buildTagTree(usages: TagUsage[]): TagNode[] {
  const roots = new Map<string, MutableTagNode>();

  for (const usage of usages) {
    const segments = normalizeTag(usage.tag)
      .split("/")
      .map((segment) => segment.trim())
      .filter(Boolean);

    if (segments.length === 0) {
      continue;
    }

    let level = roots;
    let path = "";

    for (const segment of segments) {
      path = path ? `${path}/${segment}` : segment;

      let node = level.get(segment);

      if (!node) {
        node = {
          path,
          name: segment,
          noteIds: new Set<string>(),
          children: new Map<string, MutableTagNode>(),
        };
        level.set(segment, node);
      }

      node.noteIds.add(usage.noteId);
      level = node.children;
    }
  }

  const toNode = (node: MutableTagNode): TagNode => ({
    path: node.path,
    name: node.name,
    count: node.noteIds.size,
    children: [...node.children.values()]
      .sort((left, right) => left.name.localeCompare(right.name))
      .map(toNode),
  });

  return [...roots.values()]
    .sort((left, right) => left.name.localeCompare(right.name))
    .map(toNode);
}

/**
 * Existing tags ordered by usage (most used first), used for autocomplete in
 * the tag editor. Only actual tag names are returned, not synthesized parents.
 */
export function listTagNamesByFrequency(usages: TagUsage[]): TagFrequency[] {
  const counts = new Map<string, Set<string>>();

  for (const usage of usages) {
    const tag = normalizeTag(usage.tag);

    if (!tag) {
      continue;
    }

    let noteIds = counts.get(tag);

    if (!noteIds) {
      noteIds = new Set<string>();
      counts.set(tag, noteIds);
    }

    noteIds.add(usage.noteId);
  }

  return [...counts.entries()]
    .map(([name, noteIds]) => ({ name, count: noteIds.size }))
    .sort(
      (left, right) =>
        right.count - left.count || left.name.localeCompare(right.name),
    );
}
