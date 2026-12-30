import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  normalizeTagList,
  normalizeTagName,
} from "../tags/normalizeTags";
import type { TagFrequency } from "../tags/tagTree";
import { CloseIcon } from "./icons";
import { TagIcon } from "./LayoutIcons";

const MAX_SUGGESTIONS = 8;

type TagInputProps = {
  /** Currently selected tags for the open note (already normalised). */
  tags: string[];
  /** Existing tags ordered by usage; the editor filters and excludes selected. */
  suggestions: TagFrequency[];
  onChange: (tags: string[]) => void;
  /** Called after the field loses focus and any pending text was committed. */
  onBlur?: () => void;
  disabled?: boolean;
};

type TagTokenSplit = {
  /** Tokens separated by commas that precede the unfinished last token. */
  committed: string[];
  /** The raw text after the last comma (what the user is typing). */
  token: string;
};

function splitTagTokens(value: string): TagTokenSplit {
  const parts = value.split(/[,，]/);
  const token = parts[parts.length - 1] ?? "";

  return {
    committed: normalizeTagList(parts.slice(0, -1)),
    token,
  };
}

function splitAllTokens(value: string): string[] {
  return normalizeTagList(value.split(/[,，]/));
}

/**
 * Joplin-style tag editor: tags are independent chips with an inline input,
 * autocomplete from the tags already in use, and free-form creation of new
 * tags. It never parses `#tag` syntax out of the note body.
 *
 * The parent owns the tag list. This component only keeps the unfinished
 * input text, request-level UI state (suggestions / highlighted option) and a
 * synchronous mirror of the committed list so back-to-back events — blurring
 * the input to click a chip's remove button, for example — never race React's
 * render cycle.
 */
export function TagInput({
  tags,
  suggestions,
  onChange,
  onBlur,
  disabled = false,
}: TagInputProps) {
  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const inputId = `${baseId}-input`;
  const listboxId = `${baseId}-suggestions`;

  const [inputValue, setInputValue] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const tagsRef = useRef(tags);

  useEffect(() => {
    tagsRef.current = tags;
  }, [tags]);

  const { committed, token } = splitTagTokens(inputValue);
  const normalizedToken = normalizeTagName(token);
  const selectedSet = useMemo(() => new Set(tags), [tags]);

  const matching = useMemo(() => {
    if (!normalizedToken) {
      return [] as TagFrequency[];
    }

    return suggestions
      .filter((suggestion) => !selectedSet.has(suggestion.name))
      .map((suggestion) => ({
        ...suggestion,
        prefix: suggestion.name.startsWith(normalizedToken),
        matchIndex: suggestion.name.indexOf(normalizedToken),
      }))
      .filter((suggestion) => suggestion.matchIndex !== -1)
      .sort(
        (left, right) =>
          Number(right.prefix) - Number(left.prefix) ||
          left.matchIndex - right.matchIndex ||
          right.count - left.count ||
          left.name.localeCompare(right.name),
      )
      .slice(0, MAX_SUGGESTIONS)
      .map(({ name, count }) => ({ name, count }));
  }, [normalizedToken, selectedSet, suggestions]);

  const showSuggestions = open && !disabled && matching.length > 0;
  const tokenAlreadySelected =
    normalizedToken !== "" && selectedSet.has(normalizedToken);
  const showCreateHint =
    open &&
    !disabled &&
    normalizedToken !== "" &&
    matching.length === 0 &&
    !tokenAlreadySelected;
  const safeActiveIndex =
    showSuggestions && activeIndex >= 0 && activeIndex < matching.length
      ? activeIndex
      : -1;

  // Keep the highlighted suggestion visible while navigating with the arrow keys.
  useEffect(() => {
    if (safeActiveIndex < 0 || !listRef.current) {
      return;
    }

    listRef.current
      .querySelector<HTMLElement>('[data-active="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [safeActiveIndex, matching]);

  function emitTags(next: string[]) {
    const normalized = normalizeTagList(next);

    tagsRef.current = normalized;
    onChange(normalized);
  }

  function addTags(values: string[]) {
    const existing = tagsRef.current;
    const merged = normalizeTagList([...existing, ...values]);

    if (merged.length !== existing.length) {
      emitTags(merged);
    }
  }

  function closePopover() {
    setOpen(false);
    setActiveIndex(-1);
  }

  /** Commit every comma-separated token in the input (Enter / blur / comma). */
  function commitInput(): boolean {
    const values = splitAllTokens(inputValue);
    const hadText = inputValue.trim().length > 0;

    if (values.length > 0) {
      addTags(values);
    }

    setInputValue("");
    closePopover();
    return hadText;
  }

  /** Add the highlighted suggestion (plus any tokens typed before it). */
  function chooseSuggestion(name: string) {
    addTags([...committed, name]);
    setInputValue("");
    closePopover();
  }

  function removeTag(tag: string) {
    emitTags(tagsRef.current.filter((candidate) => candidate !== tag));
  }

  function handleInputChange(value: string) {
    setInputValue(value);
    setActiveIndex(-1);

    const nextToken = normalizeTagName(splitTagTokens(value).token);
    setOpen(nextToken.length > 0);
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) {
      return;
    }

    if (event.key === "ArrowDown") {
      if (matching.length === 0) {
        return;
      }

      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => {
        if (current < 0 || current >= matching.length) {
          return 0;
        }

        return (current + 1) % matching.length;
      });
      return;
    }

    if (event.key === "ArrowUp") {
      if (matching.length === 0) {
        return;
      }

      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => {
        if (current <= 0 || current >= matching.length) {
          return matching.length - 1;
        }

        return current - 1;
      });
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();

      if (showSuggestions && safeActiveIndex >= 0) {
        chooseSuggestion(matching[safeActiveIndex].name);
      } else {
        commitInput();
      }

      return;
    }

    if (event.key === "Tab") {
      if (showSuggestions && safeActiveIndex >= 0) {
        event.preventDefault();
        chooseSuggestion(matching[safeActiveIndex].name);
      }

      // Otherwise let Tab move focus: the input's blur handler commits text.
      return;
    }

    if (event.key === "Escape") {
      if (open || inputValue !== "") {
        event.preventDefault();
        event.stopPropagation();
        closePopover();
      }

      return;
    }

    if (event.key === "Backspace" && inputValue === "") {
      const current = tagsRef.current;

      if (current.length > 0) {
        event.preventDefault();
        emitTags(current.slice(0, -1));
      }

      return;
    }

    if (event.key === "," || event.key === "，") {
      event.preventDefault();
      commitInput();
    }
  }

  function handleBlur() {
    // Commit unfinished text so blurring the field (clicking a chip, moving to
    // the editor, leaving the window) never drops a tag the user typed.
    commitInput();
    onBlur?.();
  }

  return (
    <div className="tag-editor" data-disabled={disabled ? "true" : undefined}>
      <div className="tag-editor-label">
        <TagIcon size={14} />
        <span>Tags</span>
      </div>

      <div className="tag-combobox">
        <div
          className="tag-input-frame"
          onClick={() => {
            if (!disabled) {
              inputRef.current?.focus();
            }
          }}
        >
          {tags.map((tag) => (
            <span
              key={tag}
              className="tag-chip tag-editor-chip"
              data-testid="tag-chip"
              data-tag={tag}
            >
              <span className="tag-editor-chip-label">#{tag}</span>
              <button
                type="button"
                className="tag-chip-remove"
                aria-label={`Remove tag ${tag}`}
                title={`Remove tag ${tag}`}
                disabled={disabled}
                data-testid="tag-chip-remove"
                data-tag={tag}
                onClick={(event) => {
                  event.stopPropagation();
                  removeTag(tag);
                }}
              >
                <CloseIcon size={11} />
              </button>
            </span>
          ))}

          <input
            ref={inputRef}
            id={inputId}
            className="tag-editor-input"
            type="text"
            role="combobox"
            aria-label="Add tags"
            aria-expanded={showSuggestions || showCreateHint}
            aria-controls={showSuggestions ? listboxId : undefined}
            aria-autocomplete="list"
            aria-haspopup="listbox"
            aria-activedescendant={
              showSuggestions && safeActiveIndex >= 0
                ? `${baseId}-option-${safeActiveIndex}`
                : undefined
            }
            placeholder={tags.length === 0 ? "Add tags…" : "Add tag…"}
            value={inputValue}
            disabled={disabled}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            data-testid="tag-input"
            onChange={(event) => handleInputChange(event.currentTarget.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              if (splitTagTokens(inputValue).token.trim()) {
                setOpen(true);
              }
            }}
            onBlur={handleBlur}
          />
        </div>

        {showSuggestions ? (
          <ul
            ref={listRef}
            id={listboxId}
            className="tag-suggestions"
            role="listbox"
            aria-label="Tag suggestions"
            data-testid="tag-suggestions"
          >
            {matching.map((suggestion, index) => {
              const isActive = index === safeActiveIndex;

              return (
                <li key={suggestion.name} role="none">
                  <button
                    type="button"
                    id={`${baseId}-option-${index}`}
                    role="option"
                    aria-selected={isActive}
                    tabIndex={-1}
                    className={
                      isActive
                        ? "tag-suggestion is-active"
                        : "tag-suggestion"
                    }
                    data-testid="tag-suggestion"
                    data-tag={suggestion.name}
                    data-active={isActive ? "true" : "false"}
                    title={`Add tag #${suggestion.name}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => chooseSuggestion(suggestion.name)}
                  >
                    <span className="tag-suggestion-name">
                      <span className="tag-suggestion-hash" aria-hidden="true">
                        #
                      </span>
                      {suggestion.name}
                    </span>
                    <span
                      className="tag-suggestion-count"
                      aria-label={`${suggestion.count} ${
                        suggestion.count === 1 ? "note" : "notes"
                      }`}
                    >
                      {suggestion.count}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}

        {showCreateHint ? (
          <div
            className="tag-create-hint"
            role="status"
            data-testid="tag-create-hint"
          >
            <span>
              Press <kbd>Enter</kbd> to add
            </span>
            <span className="tag-create-name">#{normalizedToken}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
