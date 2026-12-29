import { describe, expect, it } from "vitest";
import {
  containsPattern,
  escapeLikePattern,
} from "../../src/search/like";

describe("escapeLikePattern", () => {
  it("escapes LIKE wildcards and the escape character itself", () => {
    expect(escapeLikePattern("100%")).toBe("100!%");
    expect(escapeLikePattern("a_b")).toBe("a!_b");
    expect(escapeLikePattern("wow!")).toBe("wow!!");
    expect(escapeLikePattern("a%b_c!d")).toBe("a!%b!_c!!d");
  });

  it("leaves plain text unchanged", () => {
    expect(escapeLikePattern("work")).toBe("work");
    expect(escapeLikePattern("会议记录")).toBe("会议记录");
    expect(escapeLikePattern("")).toBe("");
  });
});

describe("containsPattern", () => {
  it("wraps the escaped literal in % wildcards", () => {
    expect(containsPattern("work")).toBe("%work%");
    expect(containsPattern("50%")).toBe("%50!%%");
    expect(containsPattern("a_b")).toBe("%a!_b%");
    expect(containsPattern("wow!")).toBe("%wow!!%");
    expect(containsPattern("")).toBe("%%");
  });
});
