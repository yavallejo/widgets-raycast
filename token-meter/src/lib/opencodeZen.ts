import {
  formatReset,
  gaugeTitle,
  pctLeft,
  severityFor,
  type GaugeSpec,
} from "./model";

interface WindowLike {
  utilization?: number | null;
  percent?: number | null;
  resets_at?: string | null;
}

export interface ZenOpts {
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

/** The Zen endpoint is undocumented; prefer the widest window with a numeric utilization. */
const WINDOW_KEYS = [
  "month",
  "weekly",
  "seven_day",
  "week",
  "five_hour",
] as const;

const UNKNOWN: GaugeSpec = {
  id: "opencode-plan",
  title: gaugeTitle("opencode", "plan"),
  value: "—",
  isStale: true,
  subtitle: "API key invalid — update Preferences",
};

/** Plan gauge for OpenCode; null when no key is configured (item omitted from the card). */
export async function zenGauge(
  key: string,
  now: Date,
  opts: ZenOpts = {},
): Promise<GaugeSpec | null> {
  if (!key) return null;
  const fetchFn = opts.fetchFn ?? fetch;
  let body: Record<string, unknown>;
  try {
    const res = await fetchFn("https://opencode.ai/zen/go/v1/usage", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
    });
    if (res.status === 401 || res.status === 403) return UNKNOWN;
    if (!res.ok) return { ...UNKNOWN, subtitle: "OpenCode unreachable" };
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    return { ...UNKNOWN, subtitle: "OpenCode unreachable" };
  }
  for (const k of WINDOW_KEYS) {
    const w = body?.[k] as WindowLike | undefined;
    const util =
      typeof w?.utilization === "number"
        ? w.utilization
        : typeof w?.percent === "number"
          ? w.percent
          : null;
    if (util === null) continue;
    const reset = formatReset(w?.resets_at ?? null, now);
    return {
      id: "opencode-plan",
      title: gaugeTitle("opencode", "plan"),
      value: `${pctLeft(util)}%`,
      fraction: Math.min(1, Math.max(0, util / 100)),
      color: severityFor(util),
      subtitle: reset ? `resets ${reset}` : "active window",
      tooltip: `${util}% of the ${k} window used`,
      isStale: false,
    };
  }
  return { ...UNKNOWN, subtitle: "no plan windows in response" };
}
