/** Shared types and pure utilities for the Token Meter widget. */

export type GaugeAction =
  | { kind: "open"; title: string; url: string }
  | { kind: "copy"; title: string; content: string };

export interface GaugeSpec {
  /** stable, unique id on the card — never an array index */
  id: string;
  title: string;
  value: string;
  fraction?: number;
  /** "green" | "orange" | "red" — mapped to Color.* in the UI layer */
  color?: "green" | "orange" | "red" | "blue";
  /** provider site URL — UI resolves it with getFavicon into the ring */
  icon?: string;
  subtitle?: string;
  tooltip?: string;
  isStale?: boolean;
  actions?: GaugeAction[];
}

/** 12_400_000 → "12.4M" · 984_000 → "984K" · 420 → "420" */
export function formatTokens(n: number): string {
  const compact = (v: number, suffix: string) => {
    const s = v.toFixed(1);
    return `${s.endsWith(".0") ? s.slice(0, -2) : s}${suffix}`;
  };
  if (n >= 1_000_000) return compact(n / 1_000_000, "M");
  if (n >= 1_000) return compact(n / 1_000, "K");
  return String(n);
}

/** Severity by % of window USED (not remaining). */
export function severityFor(utilPct: number): GaugeSpec["color"] {
  if (utilPct >= 90) return "red";
  if (utilPct >= 60) return "orange";
  return "green";
}

/** % remaining, clamped to [0, 100], rounded. */
export function pctLeft(utilPct: number): number {
  return Math.min(100, Math.max(0, Math.round(100 - utilPct)));
}

/** "2026-12-12T01:00:00Z" + tz → localized h:mm (weekday prefixed when >24h away); null when no date. */
export function formatReset(
  iso: string | null | undefined,
  now: Date,
  timeZone?: string,
): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const farOut = date.getTime() - now.getTime() > 24 * 60 * 60 * 1000;
  const fmt = (withWeekday: boolean) =>
    new Intl.DateTimeFormat(undefined, {
      ...(withWeekday ? { weekday: "short" as const } : {}),
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    }).format(date);
  try {
    return fmt(farOut);
  } catch {
    try {
      return fmt(false);
    } catch {
      return null;
    }
  }
}

/** Display names — card text is title-cased; ids stay lowercase and stable. */
const ACCOUNT_NAMES: Record<string, string> = {
  yan: "Yan",
  fps: "FPS",
  opencode: "OpenCode",
};
const WINDOW_NAMES: Record<string, string> = {
  weekly: "Weekly",
  "5h": "5h",
  credits: "Credits",
  month: "Month",
  plan: "Plan",
};

export function gaugeTitle(account: string, label: string): string {
  return `${ACCOUNT_NAMES[account] ?? account} · ${WINDOW_NAMES[label] ?? label}`;
}

/** Expands a leading `~`, `$HOME/` or `${HOME}/` against `home` (prefs do not expand). */
export function expandTilde(path: string, home: string): string {
  const h = home.replace(/\/$/, "");
  if (path === "~") return h;
  if (path.startsWith("~/")) return `${h}${path.slice(1)}`;
  if (path.startsWith("$HOME/")) return `${h}${path.slice(5)}`;
  if (path.startsWith("${HOME}/")) return `${h}${path.slice(7)}`;
  return path;
}
