import type { ClaudeMonth } from "./claudeLocal";
import type { ClaudeUsage } from "./claudeUsage";
import { toGauges } from "./claudeUsage";
import { formatTokens, gaugeTitle, type GaugeSpec } from "./model";
import type { OpenCodeMonth } from "./opencodeLocal";
import { zenGauge } from "./opencodeZen";

export type ClaudeFailReason = "auth" | "keychain" | "network";

export type ClaudeRead =
  { ok: true; gauges: GaugeSpec[] } | { ok: false; reason: ClaudeFailReason };

export interface Readings {
  yan: ClaudeRead;
  fps: ClaudeRead;
  opencode: {
    zen: GaugeSpec | null;
    local: OpenCodeMonth | null;
    hasKey: boolean;
  };
}

export interface ComposePrefs {
  showYan: boolean;
  showFps: boolean;
  showOpenCode: boolean;
}

const LINKS = {
  claude: "https://claude.ai/settings/usage",
  opencode: "https://opencode.ai/console/",
};

function withActions(g: GaugeSpec, url: string): GaugeSpec {
  if (g.actions?.length) return g;
  return {
    ...g,
    actions: [
      { kind: "open", title: "Open usage page", url },
      {
        kind: "copy",
        title: "Copy detail",
        content: `${g.title}: ${g.value}${g.subtitle ? ` (${g.subtitle})` : ""}`,
      },
    ],
  };
}

function placeholders(acct: string, reason: ClaudeFailReason): GaugeSpec[] {
  const hint =
    reason === "auth"
      ? "token expired — open claude once to renew"
      : reason === "keychain"
        ? "Keychain blocked — approve access, or open claude once"
        : "unreachable — retried on refresh";
  return (["weekly", "5h"] as const).map((key) => ({
    id: `${acct}-${key}`,
    title: gaugeTitle(acct, key),
    value: "—",
    isStale: true,
    subtitle: hint,
  }));
}

function monthGauge(local: OpenCodeMonth): GaugeSpec {
  return {
    id: "opencode-month",
    title: gaugeTitle("opencode", "month"),
    value: formatTokens(local.total),
    subtitle: `cost $${local.costUsd.toFixed(2)} · ${local.sessions} sessions`,
    color: "blue",
    tooltip: `in ${formatTokens(local.inputTokens)} · out ${formatTokens(local.outputTokens)} · cache ${formatTokens(
      local.cacheReadTokens + local.cacheWriteTokens,
    )}`,
  };
}

/**
 * Merge per-source readings into the final ordered GaugeSpec[] for the card.
 * Rules: pinned order (yan, fps, opencode); failed Claude account → stale
 * placeholder pair (never a crash); opencode prefers zen > local month >
 * honest placeholder; when NOTHING produced live data → [] (empty state).
 */
export function composeGauges(
  readings: Readings,
  prefs: ComposePrefs,
  now: Date,
  icons: { claude?: string; opencode?: string } = {},
): GaugeSpec[] {
  void now;
  const out: GaugeSpec[] = [];
  let live = false;

  const pushClaude = (acct: "yan" | "fps", read: ClaudeRead) => {
    if (read.ok) {
      live = true;
      out.push(...read.gauges.map((g) => withActions(g, LINKS.claude)));
    } else {
      out.push(
        ...placeholders(acct, read.reason).map((g) =>
          withActions(g, LINKS.claude),
        ),
      );
    }
  };

  if (prefs.showYan) pushClaude("yan", readings.yan);
  if (prefs.showFps) pushClaude("fps", readings.fps);

  if (prefs.showOpenCode) {
    const { zen, local, hasKey } = readings.opencode;
    if (zen && !zen.isStale) {
      live = true;
      out.push(withActions(zen, LINKS.opencode));
    } else if (local && local.total > 0) {
      live = true;
      out.push(withActions(monthGauge(local), LINKS.opencode));
    } else if (hasKey) {
      out.push(
        withActions(
          {
            id: "opencode-month",
            title: gaugeTitle("opencode", "month"),
            value: "—",
            isStale: true,
            subtitle: "usage unreachable — check API key (Preferences)",
          },
          LINKS.opencode,
        ),
      );
    } else {
      out.push(
        withActions(
          {
            id: "opencode-month",
            title: gaugeTitle("opencode", "month"),
            value: "—",
            isStale: true,
            subtitle: "add Console API key (Preferences) for plan %",
          },
          LINKS.opencode,
        ),
      );
    }
  }

  if (!live) return [];
  const iconFor = (id: string) =>
    id.startsWith("opencode") ? icons.opencode : icons.claude;
  return out.map((g) => {
    const icon = g.icon ?? iconFor(g.id);
    if (!icon) return g;
    // ring+icon renders value+subtitle and HIDES the title → keep the account
    // identity visible by moving it to the subtitle; details go to the tooltip.
    if (g.isStale) return { ...g, icon };
    return {
      ...g,
      icon,
      subtitle: g.title,
      tooltip: [g.tooltip, g.subtitle].filter(Boolean).join(" · "),
    };
  });
}

export interface MonthTotals {
  yan: ClaudeMonth | null;
  fps: ClaudeMonth | null;
  opencode: OpenCodeMonth | null;
}

/** Plain-text month breakdown for the copy-to-clipboard details action. */
export function formatMonthDetails(m: MonthTotals): string {
  const claudeLine = (label: string, c: ClaudeMonth | null): string =>
    c === null
      ? `${label}: no logs`
      : `${label}: in ${formatTokens(c.inputTokens)} · out ${formatTokens(c.outputTokens)} · cache ${formatTokens(c.cacheReadTokens + c.cacheWriteTokens)} (${c.total.toLocaleString("en-US")} total)`;
  const oc = m.opencode;
  return [
    claudeLine("claude-yan", m.yan),
    claudeLine("claude-fps", m.fps),
    oc === null
      ? "opencode: no local data"
      : `opencode: ${formatTokens(oc.inputTokens + oc.outputTokens + oc.cacheReadTokens + oc.cacheWriteTokens)} tokens · cost $${oc.costUsd.toFixed(2)} · ${oc.sessions} sessions`,
  ].join("\n");
}

/** One-line compact summary usable as a showHUD title (v2 HUD has no markdown). */
export function hudMonthSummary(m: MonthTotals): string {
  const t = (x: { total: number } | null) => (x ? formatTokens(x.total) : "—");
  return `yan ${t(m.yan)} · fps ${t(m.fps)} · oc ${t(m.opencode)}`;
}

// re-export for convenience of gather wiring in the widget
export { toGauges, zenGauge };
export type { ClaudeUsage };
