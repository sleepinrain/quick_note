import { describe, expect, it } from "vitest";
import {
  formatDateTime,
  formatUpdatedAt,
} from "../../src/utils/formatDate";

// ICU may emit narrow no-break spaces before AM/PM depending on the Node
// build; normalize them so assertions stay portable.
function normalizeSpaces(value: string): string {
  return value.replace(/[\u00a0\u202f]/g, " ");
}

describe("formatDateTime", () => {
  it("formats a valid date with a medium date and short time", () => {
    expect(normalizeSpaces(formatDateTime("2026-06-10T09:05:00"))).toBe(
      "Jun 10, 2026, 9:05 AM",
    );
  });

  it("returns 'Unknown time' for invalid input", () => {
    expect(formatDateTime("not-a-date")).toBe("Unknown time");
    expect(formatDateTime("")).toBe("Unknown time");
  });
});

describe("formatUpdatedAt", () => {
  const now = new Date(2026, 5, 15, 12, 0, 0, 0);
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

  it("shows 'Just now' for under a minute, including future timestamps", () => {
    expect(formatUpdatedAt(ago(0), now)).toBe("Just now");
    expect(formatUpdatedAt(ago(59_999), now)).toBe("Just now");
    expect(formatUpdatedAt(ago(-5 * 60_000), now)).toBe("Just now");
  });

  it("shows whole minutes for elapsed times under an hour", () => {
    expect(formatUpdatedAt(ago(60_000), now)).toBe("1 min ago");
    expect(formatUpdatedAt(ago(59 * 60_000 + 59_999), now)).toBe("59 min ago");
  });

  it("shows whole hours for elapsed times under a day", () => {
    expect(formatUpdatedAt(ago(60 * 60_000), now)).toBe("1 h ago");
    expect(formatUpdatedAt(ago(23 * 60 * 60_000 + 59 * 60_000), now)).toBe(
      "23 h ago",
    );
  });

  it("shows month and day for older dates in the same year", () => {
    expect(
      formatUpdatedAt(new Date(2026, 5, 10, 9, 5, 0).toISOString(), now),
    ).toBe("Jun 10");
    expect(formatUpdatedAt(ago(24 * 60 * 60_000), now)).toBe("Jun 14");
  });

  it("includes the year for dates from a different year", () => {
    expect(
      formatUpdatedAt(new Date(2025, 11, 31, 8, 0, 0).toISOString(), now),
    ).toBe("Dec 31, 2025");
  });

  it("returns 'Unknown time' for invalid input", () => {
    expect(formatUpdatedAt("not-a-date", now)).toBe("Unknown time");
    expect(formatUpdatedAt("", now)).toBe("Unknown time");
  });
});
