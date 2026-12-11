import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  fetchClaudeUsage,
  toGauges,
  UsageAuthError,
  UsageRateLimited,
} from "./claudeUsage";

const NOW = new Date("2026-12-11T12:00:00Z");
const enabled = JSON.parse(
  readFileSync(
    new URL("../fixtures/claudeUsage.json", import.meta.url),
    "utf8",
  ),
);
const disabled = JSON.parse(
  readFileSync(
    new URL("../fixtures/claudeUsageDisabled.json", import.meta.url),
    "utf8",
  ),
);

describe("toGauges", () => {
  it("yan (credits disabled): weekly first, 61% left, fraction .39", () => {
    const gauges = toGauges(disabled, "yan", NOW);
    expect(gauges).toHaveLength(2);
    expect(gauges[0].id).toBe("yan-weekly");
    expect(gauges[0].title).toBe("Yan · Weekly");
    expect(gauges[0].value).toBe("61%");
    expect(gauges[0].fraction).toBeCloseTo(0.39);
    expect(gauges[0].color).toBe("green");
    expect(gauges[0].subtitle).toContain("resets");
    expect(gauges[1].id).toBe("yan-5h");
  });

  it("5h window with zero utilization and null reset reads as no active window", () => {
    const gauges = toGauges(disabled, "yan", NOW);
    expect(gauges[1].value).toBe("100%");
    expect(gauges[1].subtitle).toBe("no active window");
  });

  it("fps (credits enabled): adds a credits gauge with used/limit fraction", () => {
    const gauges = toGauges(enabled, "fps", NOW);
    expect(gauges).toHaveLength(3);
    expect(gauges[0].value).toBe("83%"); // 17% weekly used
    expect(gauges[2].id).toBe("fps-credits");
    expect(gauges[2].title).toBe("FPS · Credits");
    expect(gauges[2].fraction).toBeCloseTo(0.25); // 2500/10000
    expect(gauges[2].value).toBe("$75.00"); // 7500 minor cents, cents always shown
    expect(gauges[2].subtitle).toContain("$100.00");
  });
});

function stubFetch(status: number, body: unknown = {}) {
  return async () => ({
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  });
}

describe("fetchClaudeUsage", () => {
  it("401 → UsageAuthError with the renew hint", async () => {
    await expect(
      fetchClaudeUsage("t", { fetchFn: stubFetch(401) as never }),
    ).rejects.toThrow(UsageAuthError);
    await expect(
      fetchClaudeUsage("t", { fetchFn: stubFetch(401) as never }),
    ).rejects.toThrow(/renew/);
  });
  it("429 → UsageRateLimited (distinct from generic unavailable)", async () => {
    await expect(
      fetchClaudeUsage("t", { fetchFn: stubFetch(429) as never }),
    ).rejects.toThrow(UsageRateLimited);
  });
  it("200 returns the parsed body", async () => {
    await expect(
      fetchClaudeUsage("t", { fetchFn: stubFetch(200, enabled) as never }),
    ).resolves.toMatchObject({
      seven_day: { utilization: 17 },
    });
  });
});
