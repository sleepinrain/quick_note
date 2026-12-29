import { describe, expect, it } from "vitest";
import {
  eventHasModifier,
  formatShortcut,
  isModifierOnlyEvent,
  normalizeShortcut,
  shortcutFromKeyboardEvent,
  shortcutTokens,
  shortcutToParts,
  type ShortcutKeyboardEvent,
} from "../../src/settings/shortcut";

describe("shortcutFromKeyboardEvent", () => {
  it("builds the default Ctrl+Alt+Space shortcut", () => {
    expect(
      shortcutFromKeyboardEvent({
        key: " ",
        code: "Space",
        ctrlKey: true,
        altKey: true,
      }),
    ).toBe("Ctrl+Alt+Space");
  });

  it("uses the physical code for letters so non-Latin layouts still work", () => {
    expect(
      shortcutFromKeyboardEvent({
        key: "л",
        code: "KeyK",
        ctrlKey: true,
        shiftKey: true,
      }),
    ).toBe("Ctrl+Shift+K");
    expect(
      shortcutFromKeyboardEvent({ key: "K", code: "KeyK", ctrlKey: true }),
    ).toBe("Ctrl+K");
  });

  it("treats physical key codes case-insensitively", () => {
    expect(
      shortcutFromKeyboardEvent({ key: "k", code: "keyk", ctrlKey: true }),
    ).toBe("Ctrl+K");
    expect(
      shortcutFromKeyboardEvent({ key: "5", code: "digit5", altKey: true }),
    ).toBe("Alt+5");
    expect(
      shortcutFromKeyboardEvent({ key: "1", code: "numpad1", ctrlKey: true }),
    ).toBeNull();
    expect(
      shortcutFromKeyboardEvent({ key: "+", code: "NUMPADADD", ctrlKey: true }),
    ).toBeNull();
  });

  it("puts modifiers in canonical Ctrl, Alt, Shift, Super order", () => {
    expect(
      shortcutFromKeyboardEvent({
        key: "k",
        code: "KeyK",
        metaKey: true,
        shiftKey: true,
        altKey: true,
        ctrlKey: true,
      }),
    ).toBe("Ctrl+Alt+Shift+Super+K");
    expect(
      shortcutFromKeyboardEvent({
        key: "k",
        code: "KeyK",
        metaKey: true,
        shiftKey: true,
      }),
    ).toBe("Shift+Super+K");
    expect(
      shortcutFromKeyboardEvent({ key: "k", code: "KeyK", metaKey: true }),
    ).toBe("Super+K");
  });

  it("maps Shift+digit to the digit key instead of the shifted symbol", () => {
    expect(
      shortcutFromKeyboardEvent({ key: "!", code: "Digit1", shiftKey: true }),
    ).toBe("Shift+1");
    expect(
      shortcutFromKeyboardEvent({
        key: "@",
        code: "Digit2",
        shiftKey: true,
        ctrlKey: true,
      }),
    ).toBe("Ctrl+Shift+2");
  });

  it("supports Shift-only, Super-only and multi-modifier Space shortcuts", () => {
    expect(
      shortcutFromKeyboardEvent({ key: "K", code: "KeyK", shiftKey: true }),
    ).toBe("Shift+K");
    expect(
      shortcutFromKeyboardEvent({ key: "Space", code: "Space", shiftKey: true }),
    ).toBe("Shift+Space");
    expect(
      shortcutFromKeyboardEvent({
        key: " ",
        code: "Space",
        ctrlKey: true,
        shiftKey: true,
      }),
    ).toBe("Ctrl+Shift+Space");
  });

  it("supports every function key from F1 to F24 and rejects F25", () => {
    for (let number = 1; number <= 24; number += 1) {
      expect(
        shortcutFromKeyboardEvent({
          key: `F${number}`,
          code: `F${number}`,
          ctrlKey: true,
        }),
      ).toBe(`Ctrl+F${number}`);
    }

    expect(
      shortcutFromKeyboardEvent({ key: "F25", code: "F25", ctrlKey: true }),
    ).toBeNull();
  });

  it.each([
    ["ArrowUp", "ArrowUp", "Ctrl+Up"],
    ["ArrowDown", "ArrowDown", "Alt+Down"],
    ["ArrowLeft", "ArrowLeft", "Shift+Left"],
    ["ArrowRight", "ArrowRight", "Ctrl+Alt+Right"],
  ])("maps arrow key %s to the canonical token", (key, code, expected) => {
    expect(
      shortcutFromKeyboardEvent({
        key,
        code,
        ctrlKey: expected.includes("Ctrl"),
        altKey: expected.includes("Alt"),
        shiftKey: expected.includes("Shift"),
      }),
    ).toBe(expected);
  });

  it.each([
    ["Enter", "Enter", "Alt+Enter"],
    ["Enter", "NumpadEnter", "Alt+Enter"],
    ["Tab", "Tab", "Ctrl+Tab"],
    ["Backspace", "Backspace", "Ctrl+Backspace"],
    ["Delete", "Delete", "Ctrl+Delete"],
    ["Insert", "Insert", "Ctrl+Insert"],
    ["Home", "Home", "Ctrl+Home"],
    ["End", "End", "Ctrl+End"],
    ["PageUp", "PageUp", "Ctrl+PageUp"],
    ["PageDown", "PageDown", "Ctrl+PageDown"],
  ])("maps %s (code %s) to the canonical token", (key, code, expected) => {
    expect(
      shortcutFromKeyboardEvent({
        key,
        code,
        ctrlKey: expected.startsWith("Ctrl"),
        altKey: expected.startsWith("Alt"),
      }),
    ).toBe(expected);
  });

  it.each([
    [",", "Comma"],
    [".", "Period"],
    ["-", "Minus"],
    ["=", "Equal"],
    ["/", "Slash"],
    ["`", "Backquote"],
    ["[", "BracketLeft"],
    ["]", "BracketRight"],
    ["\\", "Backslash"],
    [";", "Semicolon"],
    ["'", "Quote"],
  ])("maps punctuation %s to %s using its code", (key, token) => {
    expect(
      shortcutFromKeyboardEvent({ key, code: token, ctrlKey: true }),
    ).toBe(`Ctrl+${token}`);
  });

  it("uses the physical key for shifted punctuation", () => {
    expect(
      shortcutFromKeyboardEvent({ key: "+", code: "Equal", shiftKey: true }),
    ).toBe("Shift+Equal");
    expect(
      shortcutFromKeyboardEvent({ key: "?", code: "Slash", shiftKey: true }),
    ).toBe("Shift+Slash");
    expect(
      shortcutFromKeyboardEvent({ key: ":", code: "Semicolon", shiftKey: true }),
    ).toBe("Shift+Semicolon");
  });

  it("falls back to key names when code is missing or Unidentified", () => {
    expect(shortcutFromKeyboardEvent({ key: "k", ctrlKey: true })).toBe(
      "Ctrl+K",
    );
    expect(shortcutFromKeyboardEvent({ key: "K", ctrlKey: true })).toBe(
      "Ctrl+K",
    );
    expect(shortcutFromKeyboardEvent({ key: "5", altKey: true })).toBe(
      "Alt+5",
    );
    expect(shortcutFromKeyboardEvent({ key: " ", altKey: true })).toBe(
      "Alt+Space",
    );
    expect(shortcutFromKeyboardEvent({ key: "Spacebar", altKey: true })).toBe(
      "Alt+Space",
    );
    expect(shortcutFromKeyboardEvent({ key: "ArrowUp", ctrlKey: true })).toBe(
      "Ctrl+Up",
    );
    expect(shortcutFromKeyboardEvent({ key: "Up", ctrlKey: true })).toBe(
      "Ctrl+Up",
    );
    expect(shortcutFromKeyboardEvent({ key: "Enter", ctrlKey: true })).toBe(
      "Ctrl+Enter",
    );
    expect(shortcutFromKeyboardEvent({ key: ",", ctrlKey: true })).toBe(
      "Ctrl+Comma",
    );
    expect(
      shortcutFromKeyboardEvent({
        key: "k",
        code: "Unidentified",
        ctrlKey: true,
      }),
    ).toBe("Ctrl+K");
    expect(
      shortcutFromKeyboardEvent({ key: "", code: "KeyQ", ctrlKey: true }),
    ).toBe("Ctrl+Q");
  });

  it.each([
    { key: "a", code: "KeyA" },
    { key: " ", code: "Space" },
    { key: "F5", code: "F5" },
    { key: "ArrowDown", code: "ArrowDown" },
    { key: "Enter", code: "Enter" },
    { key: ",", code: "Comma" },
  ])("returns null when no modifier is held ($key)", (event) => {
    expect(shortcutFromKeyboardEvent(event)).toBeNull();
  });

  it.each([
    ["Control", "ControlLeft", { ctrlKey: true }],
    ["Control", "ControlRight", { ctrlKey: true }],
    ["Shift", "ShiftLeft", { shiftKey: true }],
    ["Shift", "ShiftRight", { shiftKey: true }],
    ["Alt", "AltLeft", { altKey: true }],
    ["Alt", "AltRight", { altKey: true }],
    ["Meta", "MetaLeft", { metaKey: true }],
    ["Meta", "MetaRight", { metaKey: true }],
    ["AltGraph", "AltRight", { ctrlKey: true, altKey: true }],
    ["OS", "OSLeft", { metaKey: true }],
    ["Super", "", { metaKey: true }],
    ["Hyper", "", { metaKey: true }],
    ["Fn", "", { ctrlKey: true }],
    ["FnLock", "", { ctrlKey: true }],
  ])(
    "returns null for a modifier-only press (%s)",
    (key, code, flags: Partial<ShortcutKeyboardEvent>) => {
      expect(shortcutFromKeyboardEvent({ key, code, ...flags })).toBeNull();
    },
  );

  it("recognises a modifier-only press by its code even if key differs", () => {
    expect(
      shortcutFromKeyboardEvent({
        key: "x",
        code: "ShiftLeft",
        shiftKey: true,
      }),
    ).toBeNull();
  });

  it("reserves Escape for cancelling a recording", () => {
    expect(
      shortcutFromKeyboardEvent({
        key: "Escape",
        code: "Escape",
        ctrlKey: true,
      }),
    ).toBeNull();
    expect(
      shortcutFromKeyboardEvent({
        key: "Escape",
        ctrlKey: true,
        altKey: true,
      }),
    ).toBeNull();
    expect(
      shortcutFromKeyboardEvent({ key: "Esc", code: "Escape", ctrlKey: true }),
    ).toBeNull();
  });

  it("rejects unsupported keys even when a modifier is held", () => {
    for (const [key, code] of [
      ["Dead", "Unknown"],
      ["Unidentified", "Unidentified"],
      ["MediaPlayPause", "MediaPlayPause"],
      ["ContextMenu", "ContextMenu"],
      ["IntlBackslash", "IntlBackslash"],
      ["F25", "F25"],
    ]) {
      expect(
        shortcutFromKeyboardEvent({ key, code, ctrlKey: true }),
      ).toBeNull();
    }
  });

  it("rejects numpad keys other than Enter", () => {
    expect(
      shortcutFromKeyboardEvent({ key: "1", code: "Numpad1", ctrlKey: true }),
    ).toBeNull();
    expect(
      shortcutFromKeyboardEvent({ key: "+", code: "NumpadAdd", ctrlKey: true }),
    ).toBeNull();
    expect(
      shortcutFromKeyboardEvent({
        key: ".",
        code: "NumpadDecimal",
        ctrlKey: true,
      }),
    ).toBeNull();
    expect(
      shortcutFromKeyboardEvent({
        key: "Enter",
        code: "NumpadEnter",
        ctrlKey: true,
      }),
    ).toBe("Ctrl+Enter");
  });
});

describe("normalizeShortcut", () => {
  it.each([
    ["control+alt+space", "Ctrl+Alt+Space"],
    ["ALT+CTRL+K", "Ctrl+Alt+K"],
    ["option+shift+k", "Alt+Shift+K"],
    ["cmd+k", "Super+K"],
    ["command+k", "Super+K"],
    ["meta+k", "Super+K"],
    ["win+k", "Super+K"],
    ["windows+k", "Super+K"],
    ["super+k", "Super+K"],
    ["SHIFT+CTRL+ALT+SUPER+K", "Ctrl+Alt+Shift+Super+K"],
  ])("normalizes modifier aliases and order: %s", (input, expected) => {
    expect(normalizeShortcut(input)).toBe(expected);
  });

  it.each([
    ["ctrl+spacebar", "Ctrl+Space"],
    ["ctrl+return", "Ctrl+Enter"],
    ["alt+arrowup", "Alt+Up"],
    ["alt+arrowdown", "Alt+Down"],
    ["alt+arrowleft", "Alt+Left"],
    ["alt+arrowright", "Alt+Right"],
    ["alt+up", "Alt+Up"],
    ["alt+uparrow", "Alt+Up"],
    ["ctrl+del", "Ctrl+Delete"],
    ["ctrl+ins", "Ctrl+Insert"],
    ["ctrl+pageup", "Ctrl+PageUp"],
    ["ctrl+pagedown", "Ctrl+PageDown"],
    ["ctrl+,", "Ctrl+Comma"],
    ["alt+.", "Alt+Period"],
    ["ctrl+minus", "Ctrl+Minus"],
    ["ctrl+equal", "Ctrl+Equal"],
    ["ctrl+/", "Ctrl+Slash"],
    ["ctrl+[", "Ctrl+BracketLeft"],
    ["ctrl+]", "Ctrl+BracketRight"],
    ["ctrl+\\", "Ctrl+Backslash"],
    ["ctrl+;", "Ctrl+Semicolon"],
    ["ctrl+'", "Ctrl+Quote"],
    ["ctrl+escape", "Ctrl+Esc"],
  ])("normalizes key aliases and punctuation: %s", (input, expected) => {
    expect(normalizeShortcut(input)).toBe(expected);
  });

  it("uppercases letters, digits and function keys", () => {
    expect(normalizeShortcut("ctrl+k")).toBe("Ctrl+K");
    expect(normalizeShortcut("alt+7")).toBe("Alt+7");
    expect(normalizeShortcut("alt+f5")).toBe("Alt+F5");
    expect(normalizeShortcut("alt+f24")).toBe("Alt+F24");
    expect(normalizeShortcut("ctrl+KeyK")).toBe("Ctrl+K");
    expect(normalizeShortcut("ctrl+Digit5")).toBe("Ctrl+5");
  });

  it("accepts physical key code tokens in any case", () => {
    expect(normalizeShortcut("ctrl+keyk")).toBe("Ctrl+K");
    expect(normalizeShortcut("alt+keyz")).toBe("Alt+Z");
    expect(normalizeShortcut("ctrl+digit5")).toBe("Ctrl+5");
    expect(normalizeShortcut("shift+DIGIT0")).toBe("Shift+0");
  });

  it("removes duplicate modifiers and keeps canonical order", () => {
    expect(normalizeShortcut("super+shift+alt+ctrl+k")).toBe(
      "Ctrl+Alt+Shift+Super+K",
    );
    expect(normalizeShortcut("ctrl+control+alt+k")).toBe("Ctrl+Alt+K");
    expect(normalizeShortcut("shift+shift+a")).toBe("Shift+A");
    expect(normalizeShortcut("meta+cmd+win+k")).toBe("Super+K");
  });

  it("trims whitespace around tokens", () => {
    expect(normalizeShortcut("  ctrl  +  alt  +  k  ")).toBe("Ctrl+Alt+K");
  });

  it("returns an empty string for empty or whitespace-only shortcuts", () => {
    expect(normalizeShortcut("")).toBe("");
    expect(normalizeShortcut("   ")).toBe("");
    expect(normalizeShortcut(" + + ")).toBe("");
  });

  it("leaves already canonical shortcuts unchanged", () => {
    for (const shortcut of [
      "Ctrl+Alt+Space",
      "Ctrl+Shift+K",
      "Shift+Super+K",
      "Ctrl+Alt+Shift+Super+F24",
    ]) {
      expect(normalizeShortcut(shortcut)).toBe(shortcut);
    }
  });

  it("is idempotent", () => {
    for (const shortcut of [
      "option + control + K",
      "cmd+shift+space",
      "alt+arrowup",
      "Ctrl+Alt+Space",
    ]) {
      const once = normalizeShortcut(shortcut);

      expect(normalizeShortcut(once)).toBe(once);
    }
  });
});

describe("shortcutTokens", () => {
  it("returns modifiers in canonical order and canonical keys", () => {
    expect(
      shortcutTokens("super+shift+alt+ctrl+space"),
    ).toEqual({
      modifiers: ["Ctrl", "Alt", "Shift", "Super"],
      keys: ["Space"],
    });
    expect(shortcutTokens("alt+arrowdown")).toEqual({
      modifiers: ["Alt"],
      keys: ["Down"],
    });
  });

  it("deduplicates modifiers and ignores empty tokens", () => {
    expect(shortcutTokens("ctrl + control + alt + k")).toEqual({
      modifiers: ["Ctrl", "Alt"],
      keys: ["K"],
    });
  });

  it("returns empty lists for empty input", () => {
    expect(shortcutTokens("")).toEqual({ modifiers: [], keys: [] });
    expect(shortcutTokens(" + ")).toEqual({ modifiers: [], keys: [] });
  });
});

describe("shortcutToParts", () => {
  it.each([
    ["Ctrl+Alt+Space", ["Ctrl", "Alt", "Space"]],
    ["Ctrl+Shift+K", ["Ctrl", "Shift", "K"]],
    ["Super+K", ["Super", "K"]],
    ["Ctrl+Up", ["Ctrl", "↑"]],
    ["Ctrl+ArrowUp", ["Ctrl", "↑"]],
    ["Alt+Down", ["Alt", "↓"]],
    ["Shift+Left", ["Shift", "←"]],
    ["Ctrl+Right", ["Ctrl", "→"]],
    ["Ctrl+PageUp", ["Ctrl", "Page Up"]],
    ["Ctrl+PageDown", ["Ctrl", "Page Down"]],
    ["Ctrl+Comma", ["Ctrl", ","]],
    ["Ctrl+Period", ["Ctrl", "."]],
    ["Ctrl+Minus", ["Ctrl", "-"]],
    ["Ctrl+Equal", ["Ctrl", "="]],
    ["Ctrl+Slash", ["Ctrl", "/"]],
    ["Ctrl+Backquote", ["Ctrl", "`"]],
    ["Ctrl+BracketLeft", ["Ctrl", "["]],
    ["Ctrl+BracketRight", ["Ctrl", "]"]],
    ["Ctrl+Backslash", ["Ctrl", "\\"]],
    ["Ctrl+Semicolon", ["Ctrl", ";"]],
    ["Ctrl+Quote", ["Ctrl", "'"]],
    ["Ctrl+Esc", ["Ctrl", "Esc"]],
    ["Alt+F12", ["Alt", "F12"]],
    ["Ctrl+1", ["Ctrl", "1"]],
  ])("splits %s into display parts", (shortcut, expected) => {
    expect(shortcutToParts(shortcut)).toEqual(expected);
  });

  it("normalizes aliases, case and modifier order before splitting", () => {
    expect(
      shortcutToParts("alt + control + shift + win + k"),
    ).toEqual(["Ctrl", "Alt", "Shift", "Super", "K"]);
  });

  it("returns an empty list for an empty shortcut", () => {
    expect(shortcutToParts("")).toEqual([]);
    expect(shortcutToParts("   ")).toEqual([]);
    expect(shortcutToParts(" + ")).toEqual([]);
  });

  it("returns a fresh array on every call", () => {
    const first = shortcutToParts("Ctrl+Alt+Space");
    const second = shortcutToParts("Ctrl+Alt+Space");

    expect(first).toEqual(second);
    expect(first).not.toBe(second);
  });
});

describe("formatShortcut", () => {
  it.each([
    ["Ctrl+Alt+Space", "Ctrl + Alt + Space"],
    ["Ctrl+Shift+K", "Ctrl + Shift + K"],
    ["Super+K", "Super + K"],
    ["Ctrl+Up", "Ctrl + ↑"],
    ["Alt+Down", "Alt + ↓"],
    ["Shift+Left", "Shift + ←"],
    ["Ctrl+Right", "Ctrl + →"],
    ["Ctrl+PageUp", "Ctrl + Page Up"],
    ["Ctrl+PageDown", "Ctrl + Page Down"],
    ["Ctrl+Comma", "Ctrl + ,"],
    ["Ctrl+Period", "Ctrl + ."],
    ["Ctrl+Minus", "Ctrl + -"],
    ["Ctrl+Equal", "Ctrl + ="],
    ["Ctrl+Slash", "Ctrl + /"],
    ["Ctrl+Backquote", "Ctrl + `"],
    ["Ctrl+BracketLeft", "Ctrl + ["],
    ["Ctrl+BracketRight", "Ctrl + ]"],
    ["Ctrl+Backslash", "Ctrl + \\"],
    ["Ctrl+Semicolon", "Ctrl + ;"],
    ["Ctrl+Quote", "Ctrl + '"],
    ["Ctrl+Esc", "Ctrl + Esc"],
    ["Alt+F12", "Alt + F12"],
    ["Ctrl+1", "Ctrl + 1"],
  ])("formats %s as %s", (shortcut, expected) => {
    expect(formatShortcut(shortcut)).toBe(expected);
  });

  it("formats aliases, mixed case and unsorted modifiers", () => {
    expect(formatShortcut("alt + control + k")).toBe("Ctrl + Alt + K");
    expect(formatShortcut("option+shift+arrowup")).toBe(
      "Alt + Shift + ↑",
    );
    expect(formatShortcut("cmd+spacebar")).toBe("Super + Space");
  });

  it("returns an empty string for disabled shortcuts", () => {
    expect(formatShortcut("")).toBe("");
    expect(formatShortcut("   ")).toBe("");
    expect(formatShortcut(" + ")).toBe("");
  });
});

describe("isModifierOnlyEvent", () => {
  it.each([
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
  ])("returns true for the modifier key %s", (key) => {
    expect(isModifierOnlyEvent({ key, code: `Key${key}` })).toBe(true);
    expect(isModifierOnlyEvent({ key })).toBe(true);
  });

  it.each([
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
  ])("returns true for the modifier code %s even if key differs", (code) => {
    expect(isModifierOnlyEvent({ key: "k", code })).toBe(true);
  });

  it.each([
    { key: "k", code: "KeyK" },
    { key: " ", code: "Space" },
    { key: "F1", code: "F1" },
    { key: "Escape", code: "Escape" },
    { key: "ArrowUp", code: "ArrowUp" },
    { key: "k" },
    { key: "", code: "" },
  ])("returns false for ordinary key $key", (event) => {
    expect(isModifierOnlyEvent(event)).toBe(false);
  });
});

describe("eventHasModifier", () => {
  it.each([
    ["Ctrl", { ctrlKey: true }],
    ["Alt", { altKey: true }],
    ["Shift", { shiftKey: true }],
    ["Super", { metaKey: true }],
  ])("returns true when %s is held", (_name, flags) => {
    expect(eventHasModifier({ key: "k", ...flags })).toBe(true);
  });

  it("returns true for combinations of modifiers", () => {
    expect(
      eventHasModifier({ key: "k", ctrlKey: true, altKey: true }),
    ).toBe(true);
    expect(
      eventHasModifier({
        key: "k",
        ctrlKey: true,
        altKey: true,
        shiftKey: true,
        metaKey: true,
      }),
    ).toBe(true);
  });

  it("returns false when no modifier flag is set", () => {
    expect(eventHasModifier({ key: "k" })).toBe(false);
    expect(
      eventHasModifier({
        key: "k",
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        metaKey: false,
      }),
    ).toBe(false);
  });

  it("only looks at modifier flags, not at modifier key names", () => {
    expect(eventHasModifier({ key: "Control", code: "ControlLeft" })).toBe(
      false,
    );
  });
});
