import type { ClaudeMonth } from "./claudeLocal";
import type { ClaudeUsage } from "./claudeUsage";
import { toGauges } from "./claudeUsage";
import { formatTokens, gaugeTitle, type GaugeSpec } from "./model";
import type { OpenCodeMonth } from "./opencodeLocal";
import { zenGauge } from "./opencodeZen";

export type ClaudeFailReason =
  "auth" | "keychain" | "network" | "shape" | "rate-limited";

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

const LONG_HINTS: Record<ClaudeFailReason, string> = {
  auth: "token expired — open claude once to renew",
  keychain: "Keychain blocked — approve access, or open claude once",
  network: "unreachable — retried on refresh",
  shape: "no windows in response — endpoint changed?",
  "rate-limited": "rate limited by Claude — retrying on next refresh",
};
const SHORT_HINTS: Record<ClaudeFailReason, string> = {
  auth: "token expired",
  keychain: "keychain blocked",
  network: "unreachable",
  shape: "no windows in response",
  "rate-limited": "rate limited",
};

/**
 * Stale placeholder pair. With a provider icon the card hides the title, so the
 * compact form carries identity + short hint in the subtitle (review I1).
 */
function placeholders(
  acct: string,
  reason: ClaudeFailReason,
  compact: boolean,
): GaugeSpec[] {
  return (["weekly", "5h"] as const).map((key) => {
    const title = gaugeTitle(acct, key);
    return {
      id: `${acct}-${key}`,
      title,
      value: "—",
      isStale: true,
      subtitle: compact
        ? `${title} — ${SHORT_HINTS[reason]}`
        : LONG_HINTS[reason],
      tooltip: compact ? LONG_HINTS[reason] : SHORT_HINTS[reason],
    };
  });
}

function monthGauge(local: OpenCodeMonth, zenHint?: string): GaugeSpec {
  const title = gaugeTitle("opencode", "month");
  const detail = `in ${formatTokens(local.inputTokens)} · out ${formatTokens(local.outputTokens)} · cache ${formatTokens(
    local.cacheReadTokens + local.cacheWriteTokens,
  )}`;
  if (zenHint) {
    // card must say WHY the plan % is missing, not only in the tooltip
    return {
      id: "opencode-month",
      title,
      value: formatTokens(local.total),
      subtitle: `${title} — ${zenHint}`,
      color: "blue",
      tooltip: `cost $${local.costUsd.toFixed(2)} · ${local.sessions} sessions · ${detail}`,
    };
  }
  return {
    id: "opencode-month",
    title,
    value: formatTokens(local.total),
    subtitle: `cost $${local.costUsd.toFixed(2)} · ${local.sessions} sessions`,
    color: "blue",
    tooltip: detail,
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
    const compact = Boolean(icons.claude);
    if (read.ok && read.gauges.length > 0) {
      live = true;
      out.push(...read.gauges.map((g) => withActions(g, LINKS.claude)));
    } else if (read.ok) {
      // 200 but no usable windows (undocumented endpoint drift) → honest stale, NOT live
      out.push(
        ...placeholders(acct, "shape", compact).map((g) =>
          withActions(g, LINKS.claude),
        ),
      );
    } else {
      out.push(
        ...placeholders(acct, read.reason, compact).map((g) =>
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
      const zenHint = zen && zen.isStale ? zen.subtitle : undefined;
      out.push(withActions(monthGauge(local, zenHint), LINKS.opencode));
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
  // short account label: full titles ("Yan · Weekly") truncate at quarter width;
  // the full title always survives in the tooltip
  const shortLabel = (id: string) =>
    id.startsWith("yan") ? "Yan" : id.startsWith("fps") ? "FPS" : "OpenCode";
  return out.map((g) => {
    const icon = g.icon ?? iconFor(g.id);
    if (!icon) return g;
    const short = shortLabel(g.id);
    const withTitle = [g.title, g.tooltip].filter(Boolean).join(" · ");
    if (g.isStale) {
      const sub = g.subtitle?.startsWith(g.title)
        ? short + g.subtitle.slice(g.title.length)
        : g.subtitle;
      return { ...g, icon, subtitle: sub, tooltip: withTitle };
    }
    // subtitle already carries "<title> — <hint>" (e.g. local gauge + expired zen key)
    if (g.subtitle?.startsWith(g.title)) {
      return {
        ...g,
        icon,
        subtitle: short + g.subtitle.slice(g.title.length),
        tooltip: withTitle,
      };
    }
    return {
      ...g,
      icon,
      subtitle: short,
      tooltip: [g.title, g.tooltip, g.subtitle].filter(Boolean).join(" · "),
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
  return `Yan ${t(m.yan)} · FPS ${t(m.fps)} · OpenCode ${t(m.opencode)}`;
}

// re-export for convenience of gather wiring in the widget
export { toGauges, zenGauge };
export type { ClaudeUsage };
