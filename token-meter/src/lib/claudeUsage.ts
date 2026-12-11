import {
  formatReset,
  gaugeTitle,
  pctLeft,
  severityFor,
  type GaugeSpec,
} from "./model";

/** Lenient shape of the undocumented oauth/usage response (verified live 2026-12-10). */
interface UsageWindow {
  utilization?: number | null;
  resets_at?: string | null;
}
interface ExtraUsage {
  is_enabled?: boolean;
  monthly_limit?: number | null;
  used_credits?: number | null;
}
export interface ClaudeUsage {
  five_hour?: UsageWindow | null;
  seven_day?: UsageWindow | null;
  extra_usage?: ExtraUsage | null;
  [key: string]: unknown;
}

/** 401/403: token expired. Ruling 1 — the widget never refreshes; the CLI renews it on next launch. */
export class UsageAuthError extends Error {
  constructor() {
    super("Claude token expired — Open claude once to renew");
    this.name = "UsageAuthError";
  }
}

/** 429: the undocumented endpoint is rate-limited (frequent per Anthropic docs) — retry next refresh. */
export class UsageRateLimited extends Error {
  constructor() {
    super("Claude usage endpoint rate-limited — retrying on next refresh");
    this.name = "UsageRateLimited";
  }
}

/** 5xx/network: last-known values should be shown as stale instead. */
export class UsageUnavailable extends Error {
  constructor(message: string) {
    super(`Claude usage endpoint unavailable: ${message}`);
    this.name = "UsageUnavailable";
  }
}

export interface FetchOpts {
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export async function fetchClaudeUsage(
  token: string,
  opts: FetchOpts = {},
): Promise<ClaudeUsage> {
  const { timeoutMs = 15_000, fetchFn = fetch } = opts;
  let res: Response;
  try {
    res = await fetchFn("https://api.anthropic.com/api/oauth/usage", {
      headers: {
        Authorization: `Bearer ${token}`,
        "anthropic-beta": "oauth-2025-04-20",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new UsageUnavailable("network or timeout");
  }
  if (res.status === 401 || res.status === 403) throw new UsageAuthError();
  if (res.status === 429) throw new UsageRateLimited();
  if (!res.ok) throw new UsageUnavailable(`HTTP ${res.status}`);
  return (await res.json()) as ClaudeUsage;
}

function windowGauge(
  accountId: string,
  key: "weekly" | "5h",
  w: UsageWindow,
  now: Date,
): GaugeSpec | null {
  const util = typeof w.utilization === "number" ? w.utilization : null;
  if (util === null) return null;
  const reset = formatReset(w.resets_at ?? null, now);
  return {
    id: `${accountId}-${key}`,
    title: gaugeTitle(accountId, key),
    value: `${pctLeft(util)}%`,
    fraction: Math.min(1, Math.max(0, util / 100)),
    color: severityFor(util),
    subtitle: reset ? `resets ${reset}` : "no active window",
    tooltip: `${util}% of the ${key === "weekly" ? "7-day" : "5-hour"} window used`,
  };
}

/** Windows + conditional credits for one Claude account → ordered GaugeSpec[] (weekly first). */
export function toGauges(
  usage: ClaudeUsage,
  accountId: string,
  now: Date,
): GaugeSpec[] {
  const gauges: GaugeSpec[] = [];
  const weekly = usage.seven_day
    ? windowGauge(accountId, "weekly", usage.seven_day, now)
    : null;
  const five = usage.five_hour
    ? windowGauge(accountId, "5h", usage.five_hour, now)
    : null;
  if (weekly) gauges.push(weekly);
  if (five) gauges.push(five);

  const extra = usage.extra_usage;
  if (
    extra?.is_enabled &&
    typeof extra.monthly_limit === "number" &&
    extra.monthly_limit > 0
  ) {
    const used =
      typeof extra.used_credits === "number" ? extra.used_credits : 0;
    const limit = extra.monthly_limit; // minor units (cents, exponent 2)
    const leftC = Math.max(0, limit - used);
    gauges.push({
      id: `${accountId}-credits`,
      title: gaugeTitle(accountId, "credits"),
      value: `$${(leftC / 100).toFixed(2)}`,
      subtitle: `of $${(limit / 100).toFixed(2)} monthly credits`,
      fraction: Math.min(1, Math.max(0, used / limit)),
      color: severityFor((used / limit) * 100),
      tooltip: `$${(used / 100).toFixed(2)} of extra usage credits used`,
    });
  }
  return gauges;
}
