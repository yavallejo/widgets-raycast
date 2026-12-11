import { describe, expect, it } from "vitest";

import {
  expandTilde,
  formatReset,
  formatTokens,
  pctLeft,
  severityFor,
} from "./model";

describe("formatTokens", () => {
  it("compacts millions with one decimal", () => {
    expect(formatTokens(12_400_000)).toBe("12.4M");
  });
  it("compacts thousands with one decimal", () => {
    expect(formatTokens(984_000)).toBe("984K");
  });
  it("no suffix below a thousand", () => {
    expect(formatTokens(420)).toBe("420");
  });
  it("drops trailing .0", () => {
    expect(formatTokens(12_000_000)).toBe("12M");
  });
});

describe("severityFor", () => {
  it("red at 95% used", () => {
    expect(severityFor(95)).toBe("red");
  });
  it("orange at 72% used", () => {
    expect(severityFor(72)).toBe("orange");
  });
  it("green at 39% used", () => {
    expect(severityFor(39)).toBe("green");
  });
});

describe("pctLeft", () => {
  it("inverts utilization", () => {
    expect(pctLeft(39)).toBe(61);
  });
  it("clamps to 0 and 100", () => {
    expect(pctLeft(130)).toBe(0);
    expect(pctLeft(-5)).toBe(100);
  });
});

describe("formatReset", () => {
  it("renders 12-hour time with minutes", () => {
    expect(
      formatReset(
        "2026-12-12T01:00:00Z",
        new Date("2026-12-11T00:00:00Z"),
        "UTC",
      ),
    ).toContain("1:00");
  });
  it("adds the weekday when the reset is more than 24h away", () => {
    const iso = "2026-12-12T01:00:00Z"; // Saturday, 25h after now
    const weekday = new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      timeZone: "UTC",
    }).format(new Date(iso));
    expect(formatReset(iso, new Date("2026-12-11T00:00:00Z"), "UTC")).toContain(
      weekday,
    );
  });
  it("omits the weekday for resets within 24h", () => {
    const iso = "2026-12-11T03:00:00Z"; // Friday, 3h after now
    const weekday = new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      timeZone: "UTC",
    }).format(new Date(iso));
    expect(
      formatReset(iso, new Date("2026-12-11T00:00:00Z"), "UTC"),
    ).not.toContain(weekday);
  });
  it("null when there is no reset date", () => {
    expect(
      formatReset(null, new Date("2026-12-11T00:00:00Z"), "UTC"),
    ).toBeNull();
  });
});

describe("expandTilde", () => {
  it("expands ~ against home", () => {
    expect(expandTilde("~/.claude-yan", "/Users/yan")).toBe(
      "/Users/yan/.claude-yan",
    );
  });
  it("leaves absolute paths untouched", () => {
    expect(expandTilde("/tmp/x", "/Users/yan")).toBe("/tmp/x");
  });
  it("expands $HOME and ${HOME} prefixes", () => {
    expect(expandTilde("$HOME/.claude-yan", "/Users/yan")).toBe(
      "/Users/yan/.claude-yan",
    );
    expect(expandTilde("${HOME}/.claude-fps", "/Users/yan")).toBe(
      "/Users/yan/.claude-fps",
    );
  });
});
