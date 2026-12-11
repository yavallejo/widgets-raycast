import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { NoDbError, readOpenCodeMonth } from "./opencodeLocal";
import { zenGauge } from "./opencodeZen";

const NOW = new Date("2026-12-11T12:00:00Z");
const dir = mkdtempSync(join(tmpdir(), "oc-db-"));
const v2Path = join(dir, "v2.db");
const legacyPath = join(dir, "legacy.db");

function v2row(
  createdMs: number,
  input: number,
  output: number,
  cacheR: number,
  cost: number,
) {
  return `INSERT INTO session_v2 (id, time_created, cost, tokens_input, tokens_output, tokens_reasoning, tokens_cache_read, tokens_cache_write)
           VALUES ('s${createdMs}', ${createdMs}, ${cost}, ${input}, ${output}, 0, ${cacheR}, 0);`;
}

const V2_COLS =
  "id TEXT PRIMARY KEY, time_created INTEGER, cost REAL, tokens_input INTEGER, tokens_output INTEGER, tokens_reasoning INTEGER, tokens_cache_read INTEGER, tokens_cache_write INTEGER";

execFileSync("sqlite3", [
  v2Path,
  `CREATE TABLE session_v2 (${V2_COLS});`,
  v2row(Date.UTC(2026, 11, 5), 1000, 10, 500, 0.5), // in month
  v2row(Date.UTC(2026, 11, 9), 2000, 20, 1000, 0.25), // in month
  v2row(Date.UTC(2026, 10, 30, 23, 59), 99999, 999, 88888, 99), // Nov 30 — excluded (month idx 10 = November)
]);

execFileSync("sqlite3", [
  legacyPath,
  `CREATE TABLE session (${V2_COLS});`,
  `INSERT INTO session (id, time_created, cost, tokens_input, tokens_output, tokens_reasoning, tokens_cache_read, tokens_cache_write)
   VALUES ('l1', ${Date.UTC(2026, 11, 3)}, 0.4, 4000, 40, 0, 700, 0);`,
]);

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("readOpenCodeMonth", () => {
  it("sums current-month session_v2 rows, excludes previous months", async () => {
    const r = await readOpenCodeMonth(v2Path, NOW);
    expect(r.inputTokens).toBe(3000);
    expect(r.outputTokens).toBe(30);
    expect(r.cacheReadTokens).toBe(1500);
    expect(r.costUsd).toBeCloseTo(0.75);
    expect(r.sessions).toBe(2);
    expect(r.total).toBe(3000 + 30 + 1500 + 0);
  });
  it("falls back to legacy session table when session_v2 is absent", async () => {
    const r = await readOpenCodeMonth(legacyPath, NOW);
    expect(r.inputTokens).toBe(4000);
    expect(r.cacheReadTokens).toBe(700);
    expect(r.costUsd).toBeCloseTo(0.4);
  });
  it("missing db → NoDbError", async () => {
    await expect(readOpenCodeMonth(join(dir, "nope.db"), NOW)).rejects.toThrow(
      NoDbError,
    );
  });
});

function stubFetch(status: number, body: unknown) {
  return async () => ({ status, ok: status < 300, json: async () => body });
}

describe("zenGauge", () => {
  it("no key → null (item omitted)", async () => {
    expect(await zenGauge("", NOW)).toBeNull();
  });
  it("401 → stale gauge pointing at Preferences", async () => {
    const g = await zenGauge("k", NOW, {
      fetchFn: stubFetch(401, {}) as never,
    });
    expect(g?.isStale).toBe(true);
    expect(g?.subtitle).toMatch(/key/i);
    expect(g?.id).toBe("opencode-plan");
  });
  it("tolerates unknown 200 shapes: gauge present but honestly stale", async () => {
    const g = await zenGauge("k", NOW, {
      fetchFn: stubFetch(200, { weird: [1, 2, { deep: true }] }) as never,
    });
    expect(g).not.toBeNull();
    expect(g?.isStale).toBe(true);
    expect(g?.value).toBe("—");
  });
  it("reads a windows-shaped payload, widest window wins (utilization → pct left)", async () => {
    const g = await zenGauge("k", NOW, {
      fetchFn: stubFetch(200, {
        five_hour: { utilization: 20, resets_at: "2026-12-12T00:00:00Z" },
        month: { utilization: 45, resets_at: "2027-01-01T00:00:00Z" },
      }) as never,
    });
    expect(g?.value).toBe("55%");
    expect(g?.fraction).toBeCloseTo(0.45);
  });
});
