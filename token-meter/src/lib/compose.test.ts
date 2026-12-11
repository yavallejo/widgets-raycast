import { describe, expect, it } from "vitest";

import type { ClaudeUsage } from "./claudeUsage";
import { toGauges } from "./claudeUsage";
import {
  composeGauges,
  formatMonthDetails,
  hudMonthSummary,
  type Readings,
} from "./compose";
import type { GaugeSpec } from "./model";

const NOW = new Date("2026-12-11T12:00:00Z");
const PREFS = { showYan: true, showFps: true, showOpenCode: true };

const enabledUsage = {
  five_hour: { utilization: 1, resets_at: "2026-12-11T15:59:59Z" },
  seven_day: { utilization: 17, resets_at: "2026-12-12T18:59:59Z" },
  extra_usage: { is_enabled: true, monthly_limit: 10000, used_credits: 2500 },
} as ClaudeUsage;
const disabledUsage = {
  five_hour: { utilization: 0, resets_at: null },
  seven_day: { utilization: 39, resets_at: "2026-12-12T01:00:00Z" },
  extra_usage: { is_enabled: false },
} as ClaudeUsage;

const zenGaugeSpec: GaugeSpec = {
  id: "opencode-plan",
  title: "opencode · plan",
  value: "55%",
  fraction: 0.45,
  isStale: false,
};
const localMonth = {
  inputTokens: 1000,
  outputTokens: 500,
  cacheReadTokens: 3000,
  cacheWriteTokens: 0,
  costUsd: 1.2,
  sessions: 3,
  total: 4500,
};
const ok = (u: ClaudeUsage, acct: string): Readings["yan"] => ({
  ok: true,
  gauges: toGauges(u, acct, NOW),
});

describe("composeGauges", () => {
  it("happy path: pinned order across accounts", () => {
    const r: Readings = {
      yan: ok(disabledUsage, "yan"),
      fps: ok(enabledUsage, "fps"),
      opencode: { zen: zenGaugeSpec, local: localMonth, hasKey: true },
    };
    expect(composeGauges(r, PREFS, NOW).map((g) => g.id)).toEqual([
      "yan-weekly",
      "yan-5h",
      "fps-weekly",
      "fps-5h",
      "fps-credits",
      "opencode-plan",
    ]);
  });

  it("yan auth-failed: stale placeholders, others intact, opencode falls to month gauge", () => {
    const r: Readings = {
      yan: { ok: false, reason: "auth" },
      fps: ok(enabledUsage, "fps"),
      opencode: { zen: null, local: localMonth, hasKey: false },
    };
    const g = composeGauges(r, PREFS, NOW);
    expect(g.map((x) => x.id)).toEqual([
      "yan-weekly",
      "yan-5h",
      "fps-weekly",
      "fps-5h",
      "fps-credits",
      "opencode-month",
    ]);
    expect(g[0].isStale).toBe(true);
    expect(g[0].subtitle).toMatch(/renew/i);
    expect(g[2].isStale ?? false).toBe(false);
    expect(g[5].value).toBe("4.5K");
    expect(g[5].subtitle).toContain("$1.20");
  });

  it("fps keychain-denied + zen present: yan normal, fps stale pair, opencode plan wins", () => {
    const r: Readings = {
      yan: ok(disabledUsage, "yan"),
      fps: { ok: false, reason: "keychain" },
      opencode: { zen: zenGaugeSpec, local: localMonth, hasKey: true },
    };
    const g = composeGauges(r, PREFS, NOW);
    expect(g.map((x) => x.id)).toEqual([
      "yan-weekly",
      "yan-5h",
      "fps-weekly",
      "fps-5h",
      "opencode-plan",
    ]);
    expect(g[2].isStale).toBe(true);
  });

  it("everything dead, no data at all → [] (empty-state path)", () => {
    const r: Readings = {
      yan: { ok: false, reason: "keychain" },
      fps: { ok: false, reason: "keychain" },
      opencode: { zen: null, local: null, hasKey: false },
    };
    expect(composeGauges(r, PREFS, NOW)).toEqual([]);
  });

  it("opencode with key but failed zen and no local → honest placeholder", () => {
    const r: Readings = {
      yan: ok(disabledUsage, "yan"),
      fps: ok(disabledUsage, "fps"),
      opencode: { zen: null, local: null, hasKey: true },
    };
    const g = composeGauges(r, PREFS, NOW);
    const oc = g.find((x) => x.id === "opencode-month");
    expect(oc?.isStale).toBe(true);
    expect(oc?.subtitle).toMatch(/key|unreachable/i);
  });

  it("toggles hide accounts", () => {
    const r: Readings = {
      yan: ok(disabledUsage, "yan"),
      fps: ok(enabledUsage, "fps"),
      opencode: { zen: null, local: localMonth, hasKey: false },
    };
    const g = composeGauges(
      r,
      { ...PREFS, showYan: false, showOpenCode: false },
      NOW,
    );
    expect(
      g.every((x) => !x.id.startsWith("yan") && !x.id.startsWith("opencode")),
    ).toBe(true);
  });

  it("every gauge carries stable id + at least an open action", () => {
    const r: Readings = {
      yan: ok(disabledUsage, "yan"),
      fps: ok(enabledUsage, "fps"),
      opencode: { zen: null, local: localMonth, hasKey: false },
    };
    for (const g of composeGauges(r, PREFS, NOW)) {
      expect(g.id).toBeTruthy();
      expect(g.actions?.some((a) => a.kind === "open")).toBe(true);
    }
  });

  it("attaches provider icons when supplied (claude accounts + opencode items)", () => {
    const r: Readings = {
      yan: ok(disabledUsage, "yan"),
      fps: ok(enabledUsage, "fps"),
      opencode: { zen: zenGaugeSpec, local: localMonth, hasKey: true },
    };
    const g = composeGauges(r, PREFS, NOW, {
      claude: "https://claude.ai",
      opencode: "https://opencode.ai",
    });
    expect(g.find((x) => x.id === "yan-weekly")?.icon).toBe(
      "https://claude.ai",
    );
    expect(g.find((x) => x.id === "fps-credits")?.icon).toBe(
      "https://claude.ai",
    );
    expect(g.find((x) => x.id === "opencode-plan")?.icon).toBe(
      "https://opencode.ai",
    );
    // ring+icon hides the title → identity must survive in the subtitle, details in tooltip
    const yan = g.find((x) => x.id === "yan-weekly");
    expect(yan?.subtitle).toBe("Yan"); // short label: never truncates at quarter width
    expect(yan?.tooltip).toContain("Yan · Weekly"); // full window identity survives in tooltip
    expect(yan?.tooltip).toContain("resets");
  });

  it("stale placeholders keep provider icons and show identity + short hint", () => {
    const r: Readings = {
      yan: { ok: false, reason: "auth" },
      fps: ok(disabledUsage, "fps"),
      opencode: { zen: null, local: null, hasKey: false },
    };
    const g = composeGauges(r, PREFS, NOW, { claude: "https://claude.ai" });
    const stale = g.find((x) => x.id === "yan-5h");
    expect(stale?.icon).toBe("https://claude.ai");
    // ring+icon hides title → identity must survive on-card with the failure hint
    expect(stale?.subtitle).toBe("Yan — token expired");
    expect(stale?.tooltip).toMatch(/renew/i);
  });

  it("200 with zero usable windows → honest stale pair, not a vanished account", () => {
    const r: Readings = {
      yan: { ok: true, gauges: [] },
      fps: ok(disabledUsage, "fps"),
      opencode: { zen: null, local: null, hasKey: false },
    };
    const g = composeGauges(r, PREFS, NOW);
    expect(g.find((x) => x.id === "yan-weekly")?.isStale).toBe(true);
    expect(g.find((x) => x.id === "yan-weekly")?.subtitle).toMatch(/windows/i);
    expect(g.some((x) => x.id === "fps-weekly")).toBe(true);
  });

  it("zen expired key never hides behind local data — hint reaches the card subtitle", () => {
    const staleZen: GaugeSpec = {
      id: "opencode-plan",
      title: "OpenCode · Plan",
      value: "—",
      isStale: true,
      subtitle: "API key invalid — update Preferences",
    };
    const r: Readings = {
      yan: ok(disabledUsage, "yan"),
      fps: ok(disabledUsage, "fps"),
      opencode: { zen: staleZen, local: localMonth, hasKey: true },
    };
    const g = composeGauges(r, PREFS, NOW, { opencode: "https://opencode.ai" });
    const oc = g.find((x) => x.id === "opencode-month");
    expect(oc?.value).toBe("4.5K"); // local data still shown
    expect(oc?.subtitle).toMatch(/OpenCode — API key invalid/i); // short identity + reason on-card
    expect(oc?.tooltip).toContain("OpenCode · Month"); // full title preserved in tooltip
    expect(oc?.tooltip).toContain("$1.20"); // cost detail moved to tooltip
  });

  it("rate-limited placeholders say so on-card", () => {
    const r: Readings = {
      yan: { ok: false, reason: "rate-limited" },
      fps: ok(disabledUsage, "fps"),
      opencode: { zen: null, local: null, hasKey: false },
    };
    const g = composeGauges(r, PREFS, NOW, { claude: "https://claude.ai" });
    const stale = g.find((x) => x.id === "yan-weekly");
    expect(stale?.subtitle).toBe("Yan — rate limited");
    expect(stale?.tooltip).toMatch(/retry/i);
  });
});

describe("formatMonthDetails", () => {
  it("lists three accounts with token totals and opencode cost", () => {
    const t = formatMonthDetails({
      yan: {
        inputTokens: 10,
        outputTokens: 20,
        cacheReadTokens: 30,
        cacheWriteTokens: 40,
        total: 100,
      },
      fps: {
        inputTokens: 1,
        outputTokens: 2,
        cacheReadTokens: 3,
        cacheWriteTokens: 4,
        total: 10,
      },
      opencode: localMonth,
    });
    expect(t).toContain("claude-yan");
    expect(t).toContain("claude-fps");
    expect(t).toContain("opencode");
    expect(t).toContain("4.5K"); // opencode month total
    expect(t).toContain("$1.20"); // opencode recorded cost
  });

  it("renders one-line compact totals for the HUD title", () => {
    expect(
      hudMonthSummary({
        yan: {
          inputTokens: 10,
          outputTokens: 20,
          cacheReadTokens: 30,
          cacheWriteTokens: 40,
          total: 100,
        },
        fps: {
          inputTokens: 1,
          outputTokens: 2,
          cacheReadTokens: 3,
          cacheWriteTokens: 4,
          total: 10,
        },
        opencode: localMonth,
      }),
    ).toBe("Yan 100 · FPS 10 · OpenCode 4.5K");
  });
});
