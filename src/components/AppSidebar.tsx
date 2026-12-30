import type { CSSProperties, RefObject } from "react";
import { useMemo } from "react";
import { buildTagTree, type TagNode, type TagUsage } from "../tags/tagTree";
import { BrandMark } from "./BrandMark";
import {
  BoltIcon,
  NoteIcon,
  PlusIcon,
  SlidersIcon,
} from "./icons";
import { HashIcon } from "./LayoutIcons";

type DatabaseStatus = "loading" | "ready" | "error";

type AppSidebarProps = {
  appName: string;
  appVersion: string | null;
  totalCount: number;
  tagUsages: TagUsage[];
  selectedTags: string[];
  onToggleTag: (tag: string) => void;
  onAllNotes: () => void;
  onCreateNote: () => void;
  onOpenSettings: () => void;
  onOpenQuickSearch: () => void;
  settingsButtonRef: RefObject<HTMLButtonElement | null>;
  quickSearchTitle: string;
  databaseStatus: DatabaseStatus;
  storageLabel: string;
  databaseLabel: string;
  storageTitle: string;
};

type TagTreeProps = {
  nodes: TagNode[];
  depth: number;
  selectedTags: string[];
  onToggleTag: (tag: string) => void;
};

/**
 * Nested tag tree rendered from `buildTagTree`. Parents are synthesized from
 * nested paths (`work/urgent` creates a `work` parent), counts include
 * descendants and clicking a parent filters everything beneath it. Multiple
 * tags can be active at once (the data layer combines them with AND).
 */
function TagTree({ nodes, depth, selectedTags, onToggleTag }: TagTreeProps) {
  return (
    <ul className="tag-tree" role="list">
      {nodes.map((node) => {
        const isActive = selectedTags.includes(node.path);

        return (
          <li key={node.path} className="tag-tree-node">
            <button
              type="button"
              className={isActive ? "tag-tree-item is-active" : "tag-tree-item"}
              style={{ "--tag-depth": depth } as CSSProperties}
              aria-pressed={isActive}
              data-testid="tag-sidebar-item"
              data-tag={node.path}
              data-depth={depth}
              title={`Filter notes tagged #${node.path}`}
              onClick={() => onToggleTag(node.path)}
            >
              <span className="tag-tree-hash" aria-hidden="true">
                #
              </span>
              <span className="tag-tree-name">{node.name}</span>
              <span
                className="tag-tree-count"
                aria-label={`${node.count} ${
                  node.count === 1 ? "note" : "notes"
                }`}
              >
                {node.count}
              </span>
            </button>

            {node.children.length > 0 ? (
              <TagTree
                nodes={node.children}
                depth={depth + 1}
                selectedTags={selectedTags}
                onToggleTag={onToggleTag}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Left column of the Joplin-style shell: brand, new note, All notes, the tag
 * tree and the utility footer (Quick search, Settings, storage status).
 */
export function AppSidebar({
  appName,
  appVersion,
  totalCount,
  tagUsages,
  selectedTags,
  onToggleTag,
  onAllNotes,
  onCreateNote,
  onOpenSettings,
  onOpenQuickSearch,
  settingsButtonRef,
  quickSearchTitle,
  databaseStatus,
  storageLabel,
  databaseLabel,
  storageTitle,
}: AppSidebarProps) {
  const tagTree = useMemo(() => buildTagTree(tagUsages), [tagUsages]);
  const showingAllNotes = selectedTags.length === 0;

  return (
    <aside
      className="app-sidebar"
      id="app-sidebar"
      aria-label="Sidebar"
      data-testid="app-sidebar"
    >
      <div className="sidebar-brand">
        <BrandMark size={34} className="brand-mark" />
        <div className="sidebar-brand-text">
          <span className="sidebar-app-name">{appName}</span>
          <span className="sidebar-app-meta">
            {appVersion ? `v${appVersion} · Markdown notes` : "Markdown notes"}
          </span>
        </div>
      </div>

      <button
        type="button"
        className="primary-button sidebar-new-note"
        onClick={onCreateNote}
        title="Create a new note"
        data-testid="new-note"
      >
        <PlusIcon size={16} />
        New note
      </button>

      <nav className="sidebar-nav" aria-label="Note library">
        <button
          type="button"
          className={
            showingAllNotes ? "sidebar-nav-item is-active" : "sidebar-nav-item"
          }
          aria-current={showingAllNotes ? "page" : undefined}
          onClick={onAllNotes}
          data-testid="all-notes"
          title="Show all notes and clear filters"
        >
          <NoteIcon size={16} />
          <span className="sidebar-nav-label">All notes</span>
          <span
            className="sidebar-count"
            aria-label={`${totalCount} ${
              totalCount === 1 ? "note" : "notes"
            }`}
          >
            {totalCount}
          </span>
        </button>
      </nav>

      <div className="sidebar-tags">
        <div className="sidebar-section-head">
          <span className="sidebar-section-title">
            <HashIcon size={12} />
            Tags
          </span>
          {selectedTags.length > 0 ? (
            <span
              className="sidebar-filter-status"
              data-testid="sidebar-filter-status"
            >
              {selectedTags.length} active
            </span>
          ) : null}
        </div>

        <nav
          className="tag-sidebar"
          aria-label="Filter notes by tag"
          data-testid="tag-sidebar"
        >
          {tagTree.length === 0 ? (
            <p className="sidebar-tags-empty" data-testid="sidebar-tags-empty">
              No tags yet. Add tags to a note and they will show up here.
            </p>
          ) : (
            <TagTree
              nodes={tagTree}
              depth={0}
              selectedTags={selectedTags}
              onToggleTag={onToggleTag}
            />
          )}
        </nav>
      </div>

      <div className="sidebar-footer">
        <button
          type="button"
          className="sidebar-utility"
          onClick={onOpenQuickSearch}
          title={quickSearchTitle}
          data-testid="open-quick-search"
        >
          <BoltIcon size={15} />
          <span>Quick search</span>
        </button>

        <button
          ref={settingsButtonRef}
          type="button"
          className="sidebar-utility"
          onClick={onOpenSettings}
          aria-haspopup="dialog"
          title="Open settings"
          data-testid="open-settings"
        >
          <SlidersIcon size={15} />
          <span>Settings</span>
        </button>

        <span
          className={`database-pill ${databaseStatus}`}
          data-testid="database-status"
          data-status={databaseStatus}
          role="status"
          aria-live="polite"
          title={storageTitle}
        >
          <span className="status-dot" aria-hidden="true" />
          {storageLabel}: {databaseLabel}
        </span>
      </div>
    </aside>
  );
}
