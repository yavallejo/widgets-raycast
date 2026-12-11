import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterAll, describe, expect, it } from "vitest";

import { readClaudeMonth } from "./claudeLocal";

const NOW = new Date("2026-12-11T12:00:00Z");
const root = mkdtempSync(join(tmpdir(), "claude-logs-"));
const projects = join(root, "projects");
const nested = join(projects, "projA", "sess1", "subagents");
mkdirSync(nested, { recursive: true });

function asst(
  ts: string,
  u: Partial<Record<string, number>>,
  extra: Record<string, unknown> = {},
) {
  return JSON.stringify({
    type: "assistant",
    timestamp: ts,
    message: {
      usage: {
        input_tokens: u.input_tokens ?? 0,
        output_tokens: u.output_tokens ?? 0,
        cache_read_input_tokens: u.cache_read_input_tokens ?? 0,
        cache_creation_input_tokens: u.cache_creation_input_tokens ?? 0,
      },
    },
    ...extra,
  });
}

writeFileSync(
  join(projects, "projA", "sess1.jsonl"),
  [
    asst("2026-12-05T10:00:00Z", {
      input_tokens: 100,
      output_tokens: 250,
      cache_read_input_tokens: 3000,
      cache_creation_input_tokens: 500,
    }),
    "NOT JSON — junk line must be skipped",
    asst("not-a-date", { input_tokens: 55555, output_tokens: 555 }), // invalid timestamp — excluded
    asst("2027-01-15T10:00:00Z", { input_tokens: 66666, output_tokens: 666 }), // future month — excluded
    JSON.stringify({
      type: "assistant",
      timestamp: "2026-12-07T10:00:00Z",
      message: { usage: { input_tokens: "9001", output_tokens: null } }, // non-numeric usage — treated as 0
    }),
    asst("2026-11-30T23:00:00Z", { input_tokens: 99999, output_tokens: 999 }), // previous month — excluded
    asst(
      "2026-12-06T10:00:00Z",
      { input_tokens: 777, output_tokens: 777 },
      { isSidechain: true },
    ), // duplicated subagent turn — excluded
    JSON.stringify({
      type: "user",
      timestamp: "2026-12-06T10:00:00Z",
      message: { role: "user" },
    }),
    "",
  ].join("\n") + "\n",
);

writeFileSync(
  join(nested, "agent-x.jsonl"), // depth 3 from projects
  asst("2026-12-09T10:00:00Z", {
    input_tokens: 1,
    output_tokens: 2,
    cache_read_input_tokens: 3,
    cache_creation_input_tokens: 4,
  }) + "\n",
);

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("readClaudeMonth", () => {
  it("sums current-month assistant usage, recurses ≤3, skips junk/sidechain/other-month", async () => {
    const r = await readClaudeMonth(root, NOW);
    expect(r.inputTokens).toBe(101); // 100 + 1
    expect(r.outputTokens).toBe(252);
    expect(r.cacheReadTokens).toBe(3003);
    expect(r.cacheWriteTokens).toBe(504);
    expect(r.total).toBe(101 + 252 + 3003 + 504);
  });
  it("missing projects dir → zeros", async () => {
    const r = await readClaudeMonth(join(root, "nope"), NOW);
    expect(r.total).toBe(0);
  });
});
