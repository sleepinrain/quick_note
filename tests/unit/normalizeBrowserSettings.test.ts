import { describe, expect, it } from "vitest";
import { normalizeBrowserSettings } from "../../src/platform/browserDesktop";
import {
  DEFAULT_SETTINGS,
  type AppSettings,
} from "../../src/types/settings";

const validSettings: AppSettings = {
  shortcut: "Ctrl+Shift+K",
  theme: "dark",
  closeBehavior: "quit",
  searchPositionMode: "remembered",
  searchWindowPosition: { x: 120, y: 80 },
};

describe("normalizeBrowserSettings", () => {
  describe("fallbacks for missing or invalid input", () => {
    it.each([
      ["undefined", undefined],
      ["null", null],
      ["a string", "not-settings"],
      ["a number", 42],
      ["a boolean", true],
      ["an array", []],
    ])("falls back to defaults for %s", (_label, input) => {
      expect(normalizeBrowserSettings(input)).toEqual(DEFAULT_SETTINGS);
    });

    it("falls back to defaults for an empty object", () => {
      expect(normalizeBrowserSettings({})).toEqual(DEFAULT_SETTINGS);
    });

    it("returns a fresh object instead of the shared defaults", () => {
      const result = normalizeBrowserSettings({});

      expect(result).not.toBe(DEFAULT_SETTINGS);
      expect(result).toEqual(DEFAULT_SETTINGS);
    });

    it("does not mutate the input object", () => {
      const input = {
        shortcut: "  Ctrl+K  ",
        theme: "light",
        closeBehavior: "quit",
        searchPositionMode: "remembered",
        searchWindowPosition: { x: 1.6, y: 2.4 },
      };
      const snapshot = structuredClone(input);

      normalizeBrowserSettings(input);

      expect(input).toEqual(snapshot);
    });

    it("drops unknown keys", () => {
      const result = normalizeBrowserSettings({
        ...validSettings,
        unknownKey: "ignored",
      });

      expect(result).toEqual(validSettings);
      expect(Object.keys(result).sort()).toEqual([
        "closeBehavior",
        "searchPositionMode",
        "searchWindowPosition",
        "shortcut",
        "theme",
      ]);
    });
  });

  describe("shortcut", () => {
    it("keeps a valid shortcut and trims surrounding whitespace", () => {
      expect(
        normalizeBrowserSettings({ shortcut: "  Ctrl+Alt+Space  " }).shortcut,
      ).toBe("Ctrl+Alt+Space");
      expect(
        normalizeBrowserSettings({ shortcut: "Ctrl+Shift+K" }).shortcut,
      ).toBe("Ctrl+Shift+K");
    });

    it("keeps an empty shortcut, because '' means disabled", () => {
      expect(normalizeBrowserSettings({ shortcut: "" }).shortcut).toBe("");
      expect(normalizeBrowserSettings({ shortcut: "   " }).shortcut).toBe("");
    });

    it("falls back to the default when the shortcut is missing or not a string", () => {
      expect(normalizeBrowserSettings({}).shortcut).toBe(
        DEFAULT_SETTINGS.shortcut,
      );
      expect(normalizeBrowserSettings({ shortcut: null }).shortcut).toBe(
        DEFAULT_SETTINGS.shortcut,
      );
      expect(normalizeBrowserSettings({ shortcut: 123 }).shortcut).toBe(
        DEFAULT_SETTINGS.shortcut,
      );
    });
  });

  describe("enumerated settings", () => {
    it.each(["system", "light", "dark"] as const)(
      "accepts theme %s",
      (theme) => {
        expect(normalizeBrowserSettings({ theme }).theme).toBe(theme);
      },
    );

    it("falls back to the default theme for unknown or non-string values", () => {
      for (const theme of ["solarized", "Dark", "", 1, null, true]) {
        expect(normalizeBrowserSettings({ theme }).theme).toBe(
          DEFAULT_SETTINGS.theme,
        );
      }
    });

    it.each(["tray", "quit"] as const)(
      "accepts closeBehavior %s",
      (closeBehavior) => {
        expect(
          normalizeBrowserSettings({ closeBehavior }).closeBehavior,
        ).toBe(closeBehavior);
      },
    );

    it("falls back to the default closeBehavior for unknown values", () => {
      for (const closeBehavior of ["hide", "QUIT", "", 1, null]) {
        expect(
          normalizeBrowserSettings({ closeBehavior }).closeBehavior,
        ).toBe(DEFAULT_SETTINGS.closeBehavior);
      }
    });

    it.each(["center", "remembered"] as const)(
      "accepts searchPositionMode %s",
      (searchPositionMode) => {
        expect(
          normalizeBrowserSettings({ searchPositionMode }).searchPositionMode,
        ).toBe(searchPositionMode);
      },
    );

    it("falls back to the default searchPositionMode for unknown values", () => {
      for (const searchPositionMode of ["last", "CENTER", "", 1, null]) {
        expect(
          normalizeBrowserSettings({ searchPositionMode }).searchPositionMode,
        ).toBe(DEFAULT_SETTINGS.searchPositionMode);
      }
    });
  });

  describe("searchWindowPosition", () => {
    it("keeps a valid position and rounds it to whole pixels", () => {
      expect(
        normalizeBrowserSettings({
          searchWindowPosition: { x: 10.6, y: 20.4 },
        }).searchWindowPosition,
      ).toEqual({ x: 11, y: 20 });
    });

    it("keeps zero and negative coordinates", () => {
      expect(
        normalizeBrowserSettings({ searchWindowPosition: { x: 0, y: 0 } })
          .searchWindowPosition,
      ).toEqual({ x: 0, y: 0 });
      expect(
        normalizeBrowserSettings({ searchWindowPosition: { x: -1920, y: -40 } })
          .searchWindowPosition,
      ).toEqual({ x: -1920, y: -40 });
    });

    it("returns a fresh position object and drops extra keys", () => {
      const inputPosition = { x: 5, y: 6, z: 7 };
      const result = normalizeBrowserSettings({
        searchWindowPosition: inputPosition,
      });

      expect(result.searchWindowPosition).toEqual({ x: 5, y: 6 });
      expect(result.searchWindowPosition).not.toBe(inputPosition);
      expect(Object.keys(result.searchWindowPosition ?? {}).sort()).toEqual([
        "x",
        "y",
      ]);
    });

    it.each([
      ["undefined", undefined],
      ["null", null],
      ["a string", "10,20"],
      ["an array", [10, 20]],
      ["a number", 10],
      ["missing y", { x: 10 }],
      ["missing x", { y: 20 }],
      ["a string x", { x: "10", y: 20 }],
      ["a string y", { x: 10, y: "20" }],
      ["a null y", { x: 10, y: null }],
      ["NaN", { x: Number.NaN, y: 20 }],
      ["Infinity", { x: 10, y: Number.POSITIVE_INFINITY }],
      ["-Infinity", { x: Number.NEGATIVE_INFINITY, y: 20 }],
    ])("treats %s as no remembered position", (_label, searchWindowPosition) => {
      expect(
        normalizeBrowserSettings({ searchWindowPosition })
          .searchWindowPosition,
      ).toBeNull();
    });
  });

  it("preserves a complete valid settings object", () => {
    expect(normalizeBrowserSettings(validSettings)).toEqual(validSettings);
    expect(normalizeBrowserSettings(validSettings)).not.toBe(validSettings);
  });

  it("normalizes mixed valid and invalid fields independently", () => {
    expect(
      normalizeBrowserSettings({
        shortcut: "  Ctrl+K  ",
        theme: "dark",
        closeBehavior: "bogus",
        searchPositionMode: "remembered",
        searchWindowPosition: { x: 12.5, y: -3.2 },
      }),
    ).toEqual({
      shortcut: "Ctrl+K",
      theme: "dark",
      closeBehavior: "tray",
      searchPositionMode: "remembered",
      searchWindowPosition: { x: 13, y: -3 },
    });
  });
});
