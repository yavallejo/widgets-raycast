import { execFile } from "node:child_process";
import { existsSync } from "node:fs";

export class NoDbError extends Error {
  constructor(path: string) {
    super(`OpenCode database not found at ${path}`);
    this.name = "NoDbError";
  }
}

export interface OpenCodeMonth {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
  sessions: number;
  total: number;
}

export interface SqliteDeps {
  execFile: (cmd: string, args: string[]) => Promise<string>;
}

const defaultDeps: SqliteDeps = {
  execFile: (cmd, args) =>
    new Promise((resolve, reject) => {
      execFile(
        cmd,
        args,
        { maxBuffer: 1 << 24, timeout: 8000 },
        (err, stdout) => (err ? reject(err) : resolve(stdout)),
      );
    }),
};

const SUM_COLS =
  "count(*), sum(tokens_input), sum(tokens_output), sum(tokens_cache_read), sum(tokens_cache_write), sum(cost)";

function query(table: string, monthStart: number): string {
  return `SELECT ${SUM_COLS} FROM ${table} WHERE time_created >= ${monthStart};`;
}

function parseRow(out: string): OpenCodeMonth {
  const [sessions, input, output, cacheRead, cacheWrite, cost] = (
    out.trim().split("\n")[0] ?? ""
  ).split("|");
  const inputTokens = Number(input) || 0;
  const outputTokens = Number(output) || 0;
  const cacheReadTokens = Number(cacheRead) || 0;
  const cacheWriteTokens = Number(cacheWrite) || 0;
  return {
    sessions: Number(sessions) || 0,
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    costUsd: Number(cost) || 0,
    total: inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens,
  };
}

/**
 * Sum current-UTC-month usage from OpenCode's local SQLite database (read-only).
 * V2 stores per-session aggregates in `session_v2`; older builds used `session`.
 */
export async function readOpenCodeMonth(
  dbPath: string,
  now: Date,
  deps: SqliteDeps = defaultDeps,
): Promise<OpenCodeMonth> {
  if (!existsSync(dbPath)) throw new NoDbError(dbPath);
  const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  let out: string;
  try {
    out = await deps.execFile("sqlite3", [
      "-readonly",
      dbPath,
      query("session_v2", monthStart),
    ]);
  } catch {
    try {
      out = await deps.execFile("sqlite3", [
        "-readonly",
        dbPath,
        query("session", monthStart),
      ]);
    } catch {
      throw new Error(
        "Failed to read OpenCode database (locked, missing, or schema changed)",
      );
    }
  }
  return parseRow(out);
}
