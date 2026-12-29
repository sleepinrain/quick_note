/**
 * Pure shortcut helpers shared by the settings UI and unit tests.
 *
 * Stored shortcuts use the `global-hotkey` string syntax, e.g.
 * `"Ctrl+Alt+Space"` or `"Ctrl+Shift+K"`. Modifiers always come first in the
 * canonical order Ctrl, Alt, Shift, Super, followed by exactly one key token.
 * An empty string means "no global shortcut".
 *
 * The recorder requires at least one modifier (Ctrl / Alt / Shift / Super) and
 * supports letters, digits, F1-F24, Space, Enter, Tab, Backspace, Delete,
 * Insert, Home, End, PageUp, PageDown, the four arrow keys and common
 * punctuation. Escape is reserved for cancelling a recording.
 *
 * This module only depends on the shape of a keyboard event, so it can be
 * imported and tested in a plain Node environment.
 */

export const MODIFIER_KEYS = ["Ctrl", "Alt", "Shift", "Super"] as const;
export type ShortcutModifier = (typeof MODIFIER_KEYS)[number];

/** The subset of `KeyboardEvent` the shortcut helpers read. */
export type ShortcutKeyboardEvent = {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  metaKey?: boolean;
};

const MODIFIER_ALIASES: Record<string, ShortcutModifier> = {
  ctrl: "Ctrl",
  control: "Ctrl",
  alt: "Alt",
  option: "Alt",
  shift: "Shift",
  super: "Super",
  cmd: "Super",
  command: "Super",
  meta: "Super",
  win: "Super",
  windows: "Super",
};

/** `KeyboardEvent.code` values that map to a global-hotkey key token. */
const CODE_TO_KEY_TOKEN: Record<string, string> = {
  Space: "Space",
  Enter: "Enter",
  NumpadEnter: "Enter",
  Tab: "Tab",
  Backspace: "Backspace",
  Delete: "Delete",
  Insert: "Insert",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  Comma: "Comma",
  Period: "Period",
  Minus: "Minus",
  Equal: "Equal",
  Slash: "Slash",
  Backquote: "Backquote",
  BracketLeft: "BracketLeft",
  BracketRight: "BracketRight",
  Backslash: "Backslash",
  Semicolon: "Semicolon",
  Quote: "Quote",
};

/** Key names, used when `KeyboardEvent.code` is missing or `"Unidentified"`. */
const KEY_TO_KEY_TOKEN: Record<string, string> = {
  " ": "Space",
  Spacebar: "Space",
  Enter: "Enter",
  Tab: "Tab",
  Backspace: "Backspace",
  Delete: "Delete",
  Del: "Delete",
  Insert: "Insert",
  Ins: "Insert",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  ArrowUp: "Up",
  Up: "Up",
  ArrowDown: "Down",
  Down: "Down",
  ArrowLeft: "Left",
  Left: "Left",
  ArrowRight: "Right",
  Right: "Right",
  ",": "Comma",
  ".": "Period",
  "-": "Minus",
  "=": "Equal",
  "/": "Slash",
  "`": "Backquote",
  "[": "BracketLeft",
  "]": "BracketRight",
  "\\": "Backslash",
  ";": "Semicolon",
  "'": "Quote",
};

/** Canonical key names (backend tokens) and the friendly labels shown in the UI. */
const KEY_TOKEN_ALIASES: Record<string, string> = {
  space: "Space",
  spacebar: "Space",
  enter: "Enter",
  return: "Enter",
  tab: "Tab",
  backspace: "Backspace",
  delete: "Delete",
  del: "Delete",
  insert: "Insert",
  ins: "Insert",
  home: "Home",
  end: "End",
  pageup: "PageUp",
  pagedown: "PageDown",
  up: "Up",
  down: "Down",
  left: "Left",
  right: "Right",
  uparrow: "Up",
  downarrow: "Down",
  leftarrow: "Left",
  rightarrow: "Right",
  arrowup: "Up",
  arrowdown: "Down",
  arrowleft: "Left",
  arrowright: "Right",
  comma: "Comma",
  period: "Period",
  minus: "Minus",
  equal: "Equal",
  slash: "Slash",
  backquote: "Backquote",
  bracketleft: "BracketLeft",
  bracketright: "BracketRight",
  backslash: "Backslash",
  semicolon: "Semicolon",
  quote: "Quote",
  ",": "Comma",
  ".": "Period",
  "-": "Minus",
  "=": "Equal",
  "/": "Slash",
  "`": "Backquote",
  "[": "BracketLeft",
  "]": "BracketRight",
  "\\": "Backslash",
  ";": "Semicolon",
  "'": "Quote",
  esc: "Esc",
  escape: "Esc",
};

/** Friendly rendering for canonical key tokens. */
const DISPLAY_KEY_LABELS: Record<string, string> = {
  Comma: ",",
  Period: ".",
  Minus: "-",
  Equal: "=",
  Slash: "/",
  Backquote: "`",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  PageUp: "Page Up",
  PageDown: "Page Down",
  Up: "↑",
  Down: "↓",
  Left: "←",
  Right: "→",
};

const MODIFIER_EVENT_KEYS = new Set([
  "Control",
  "Shift",
  "Alt",
  "Meta",
  "AltGraph",
  "OS",
  "Super",
  "Hyper",
  "Fn",
  "FnLock",
]);

const MODIFIER_EVENT_CODES = new Set([
  "ControlLeft",
  "ControlRight",
  "ShiftLeft",
  "ShiftRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
  "OSLeft",
  "OSRight",
]);

const FUNCTION_KEY_PATTERN = /^F([1-9]|1[0-9]|2[0-4])$/;
const CODE_LETTER_PATTERN = /^Key([A-Z])$/i;
const CODE_DIGIT_PATTERN = /^Digit([0-9])$/i;
const KEY_LETTER_PATTERN = /^[a-zA-Z]$/;
const KEY_DIGIT_PATTERN = /^[0-9]$/;

function canonicalizeKeyToken(token: string): string {
  const trimmed = token.trim();

  if (!trimmed) {
    return "";
  }

  if (KEY_LETTER_PATTERN.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  if (
    KEY_DIGIT_PATTERN.test(trimmed) ||
    FUNCTION_KEY_PATTERN.test(trimmed.toUpperCase())
  ) {
    return trimmed.toUpperCase();
  }

  const codeLetter = CODE_LETTER_PATTERN.exec(trimmed);
  if (codeLetter) {
    return codeLetter[1].toUpperCase();
  }

  const codeDigit = CODE_DIGIT_PATTERN.exec(trimmed);
  if (codeDigit) {
    return codeDigit[1];
  }

  const alias = KEY_TOKEN_ALIASES[trimmed.toLowerCase()];
  if (alias) {
    return alias;
  }

  return trimmed;
}

function displayKeyLabel(canonicalToken: string): string {
  return DISPLAY_KEY_LABELS[canonicalToken] ?? canonicalToken;
}

function splitShortcut(shortcut: string): string[] {
  return shortcut
    .split("+")
    .map((token) => token.trim())
    .filter(Boolean);
}

function modifiersFromEvent(event: ShortcutKeyboardEvent): ShortcutModifier[] {
  const modifiers: ShortcutModifier[] = [];

  if (event.ctrlKey) {
    modifiers.push("Ctrl");
  }
  if (event.altKey) {
    modifiers.push("Alt");
  }
  if (event.shiftKey) {
    modifiers.push("Shift");
  }
  if (event.metaKey) {
    modifiers.push("Super");
  }

  return modifiers;
}

function keyTokenFromKeyValue(key: string): string | null {
  if (KEY_LETTER_PATTERN.test(key)) {
    return key.toUpperCase();
  }

  if (
    KEY_DIGIT_PATTERN.test(key) ||
    FUNCTION_KEY_PATTERN.test(key.toUpperCase())
  ) {
    return key.toUpperCase();
  }

  return KEY_TO_KEY_TOKEN[key] ?? null;
}

function keyTokenFromEvent(event: ShortcutKeyboardEvent): string | null {
  const code = event.code ?? "";

  if (code) {
    const letter = CODE_LETTER_PATTERN.exec(code);
    if (letter) {
      return letter[1].toUpperCase();
    }

    const digit = CODE_DIGIT_PATTERN.exec(code);
    if (digit) {
      return digit[1];
    }

    if (FUNCTION_KEY_PATTERN.test(code)) {
      return code;
    }

    const mapped = CODE_TO_KEY_TOKEN[code];
    if (mapped) {
      return mapped;
    }

    // Numpad keys other than Enter would otherwise silently fall back to the
    // main-row digit / operator key, so they are deliberately unsupported.
    if (/^Numpad/i.test(code)) {
      return null;
    }
  }

  return keyTokenFromKeyValue(event.key ?? "");
}

/**
 * True when the event only concerns a modifier key (Ctrl, Shift, Alt, Meta or
 * their variants). The recorder keeps listening after these events.
 */
export function isModifierOnlyEvent(
  event: Pick<ShortcutKeyboardEvent, "key" | "code">,
): boolean {
  return (
    MODIFIER_EVENT_KEYS.has(event.key) ||
    MODIFIER_EVENT_CODES.has(event.code ?? "")
  );
}

/** True when at least one of Ctrl / Alt / Shift / Super is held down. */
export function eventHasModifier(event: ShortcutKeyboardEvent): boolean {
  return Boolean(event.ctrlKey || event.altKey || event.shiftKey || event.metaKey);
}

/**
 * Convert a keyboard event into a global-hotkey string such as
 * `"Ctrl+Alt+Space"`. Returns `null` when the event cannot be used as a
 * shortcut: no modifier is held, only a modifier was pressed, Escape was
 * pressed, or the key is not supported.
 */
export function shortcutFromKeyboardEvent(
  event: ShortcutKeyboardEvent,
): string | null {
  if (event.key === "Escape" || event.code === "Escape") {
    return null;
  }

  const modifiers = modifiersFromEvent(event);

  if (modifiers.length === 0 || isModifierOnlyEvent(event)) {
    return null;
  }

  const keyToken = keyTokenFromEvent(event);

  if (!keyToken) {
    return null;
  }

  return [...modifiers, keyToken].join("+");
}

/**
 * Split a stored shortcut into backend tokens, normalising modifier order and
 * key aliases. Empty / malformed shortcuts produce an empty list.
 */
export function shortcutTokens(shortcut: string): {
  modifiers: ShortcutModifier[];
  keys: string[];
} {
  const modifiers: ShortcutModifier[] = [];
  const keys: string[] = [];

  for (const token of splitShortcut(shortcut)) {
    const modifier = MODIFIER_ALIASES[token.toLowerCase()];

    if (modifier) {
      if (!modifiers.includes(modifier)) {
        modifiers.push(modifier);
      }
      continue;
    }

    const key = canonicalizeKeyToken(token);

    if (key) {
      keys.push(key);
    }
  }

  return {
    modifiers: MODIFIER_KEYS.filter((modifier) => modifiers.includes(modifier)),
    keys,
  };
}

/**
 * Human-friendly parts for display, e.g. `["Ctrl", "Alt", "Space"]` or
 * `["Ctrl", "↑"]`. An empty shortcut yields an empty list.
 */
export function shortcutToParts(shortcut: string): string[] {
  const { modifiers, keys } = shortcutTokens(shortcut);

  return [...modifiers, ...keys.map(displayKeyLabel)];
}

/** Format a shortcut for display, e.g. `"Ctrl + Alt + Space"`. */
export function formatShortcut(shortcut: string): string {
  return shortcutToParts(shortcut).join(" + ");
}

/**
 * Canonical backend representation, e.g. `"control + alt + space"` becomes
 * `"Ctrl+Alt+Space"`. Returns `""` for an empty shortcut.
 */
export function normalizeShortcut(shortcut: string): string {
  const { modifiers, keys } = shortcutTokens(shortcut);

  return [...modifiers, ...keys].join("+");
}
