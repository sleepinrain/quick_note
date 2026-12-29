import { useEffect, useRef, useState } from "react";
import { normalizeTags } from "../tags/normalizeTags";

type TagInputProps = {
  tags: string[];
  onChange: (tags: string[]) => void;
};

/**
 * Comma-separated tag editor. Tags are normalised and committed on blur or
 * when Enter is pressed, which matches the editor's save-on-blur behaviour.
 *
 * While the field has focus its local draft wins over incoming `tags` props:
 * background list refreshes and blur-saves triggered by the title/content
 * fields must never wipe out a tag the user is still typing.
 */
export function TagInput({ tags, onChange }: TagInputProps) {
  const [value, setValue] = useState(tags.join(", "));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (focusedRef.current) {
      return;
    }

    setValue(tags.join(", "));
  }, [tags]);

  function commit() {
    const normalizedTags = normalizeTags(value);

    setValue(normalizedTags.join(", "));
    onChange(normalizedTags);
  }

  return (
    <label className="field-group">
      <span className="field-label">Tags</span>
      <input
        className="text-input tag-input"
        value={value}
        onFocus={() => {
          focusedRef.current = true;
        }}
        onChange={(event) => setValue(event.currentTarget.value)}
        onBlur={() => {
          focusedRef.current = false;
          commit();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        placeholder="work, idea, todo"
        aria-describedby="note-tags-hint"
        autoComplete="off"
        spellCheck={false}
        data-testid="note-tags-input"
      />
      <span className="field-hint" id="note-tags-hint">
        Separate tags with commas. Tags are saved when you leave the field.
      </span>
    </label>
  );
}
