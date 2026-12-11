import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export interface ClaudeMonth {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  total: number;
}

interface Usage {
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
}

const MAX_DEPTH = 4; // projects/<proj>/<session>/subagents/*.jsonl

function walk(dir: string, depth: number, out: string[]): void {
  if (depth > MAX_DEPTH) return;
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(full, depth + 1, out);
    else if (entry.endsWith(".jsonl")) out.push(full);
  }
}

function monthStartUtc(now: Date): number {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
}

/**
 * Sum current-UTC-month token usage from a Claude Code config dir's project logs.
 * Only `assistant` entries count; `isSidechain` copies are skipped (subagent logs
 * live as their own files); malformed lines are ignored.
 */
export async function readClaudeMonth(
  configDirAbs: string,
  now: Date,
): Promise<ClaudeMonth> {
  const result: ClaudeMonth = {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    total: 0,
  };
  const projectsDir = join(configDirAbs, "projects");
  if (!existsSync(projectsDir)) return result;

  const files: string[] = [];
  walk(projectsDir, 1, files);
  const start = monthStartUtc(now);
  const nextStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  const num = (v: unknown): number =>
    typeof v === "number" && Number.isFinite(v) ? v : 0;

  for (const file of files) {
    let content: string;
    try {
      content = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    for (const line of content.split("\n")) {
      if (!line.trim()) continue;
      let entry: {
        type?: string;
        timestamp?: string;
        isSidechain?: boolean;
        message?: { usage?: Usage };
      };
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }
      if (entry.type !== "assistant" || entry.isSidechain) continue;
      const ts = entry.timestamp ? new Date(entry.timestamp).getTime() : NaN;
      if (!Number.isFinite(ts) || ts < start || ts >= nextStart) continue;
      const u = entry.message?.usage;
      if (!u) continue;
      result.inputTokens += num(u.input_tokens);
      result.outputTokens += num(u.output_tokens);
      result.cacheReadTokens += num(u.cache_read_input_tokens);
      result.cacheWriteTokens += num(u.cache_creation_input_tokens);
    }
  }
  result.total =
    result.inputTokens +
    result.outputTokens +
    result.cacheReadTokens +
    result.cacheWriteTokens;
  return result;
}
