import {
  Action,
  ActionPanel,
  Color,
  copyTextToClipboard,
  getPreferenceValues,
  Icon,
  showHUD,
  Widget,
} from "@raycast/api";
import { getFavicon, useCachedPromise } from "@raycast/utils";
import { homedir } from "node:os";
import { join } from "node:path";

import { readClaudeToken } from "../lib/credentials";
import { readClaudeMonth } from "../lib/claudeLocal";
import {
  fetchClaudeUsage,
  toGauges,
  UsageAuthError,
  UsageRateLimited,
  UsageUnavailable,
} from "../lib/claudeUsage";
import {
  composeGauges,
  formatMonthDetails,
  hudMonthSummary,
  type ClaudeRead,
  type Readings,
} from "../lib/compose";
import { expandTilde, type GaugeSpec } from "../lib/model";
import { readOpenCodeMonth } from "../lib/opencodeLocal";
import { zenGauge } from "../lib/opencodeZen";

interface Prefs {
  claudeYanDir?: string;
  claudeFpsDir?: string;
  opencodeConsoleKey?: string;
  showYan?: boolean;
  showFps?: boolean;
  showOpenCode?: boolean;
}

const COLOR_MAP: Record<NonNullable<GaugeSpec["color"]>, Color.ColorLike> = {
  green: Color.Green,
  orange: Color.Orange,
  red: Color.Red,
  blue: Color.Blue,
};

const DEFAULT_DIRS = { yan: "~/.claude-yan", fps: "~/.claude-fps" };
const OC_DB = join(homedir(), ".local/share/opencode/opencode.db");

function claudeDir(prefs: Prefs, account: "yan" | "fps"): string {
  return expandTilde(
    prefs[account === "yan" ? "claudeYanDir" : "claudeFpsDir"] ||
      DEFAULT_DIRS[account],
    homedir(),
  );
}

async function readClaudeAccount(
  prefs: Prefs,
  accountId: "yan" | "fps",
): Promise<ClaudeRead> {
  let token: string;
  try {
    token = await readClaudeToken(claudeDir(prefs, accountId));
  } catch {
    // Keychain denied or entry missing → Ruling: never interactive, honest stale pair.
    return { ok: false, reason: "keychain" };
  }
  const now = new Date();
  try {
    const usage = await fetchClaudeUsage(token);
    return { ok: true, gauges: toGauges(usage, accountId, now) };
  } catch (e) {
    if (e instanceof UsageAuthError) return { ok: false, reason: "auth" };
    if (e instanceof UsageRateLimited)
      return { ok: false, reason: "rate-limited" };
    if (e instanceof UsageUnavailable) return { ok: false, reason: "network" };
    return { ok: false, reason: "network" };
  }
}

async function gather(prefs: Prefs): Promise<Readings> {
  const now = new Date();
  // all four readers concurrent: worst case ≈ max(15s fetch, 8s exec),
  // never a 30+ s sequential chain → no refresh timeout
  const [yan, fps, local, zen] = await Promise.all([
    readClaudeAccount(prefs, "yan"),
    readClaudeAccount(prefs, "fps"),
    readOpenCodeMonth(OC_DB, now).catch(() => null),
    zenGauge(prefs.opencodeConsoleKey ?? "", now).catch(() => null),
  ]);
  return {
    yan,
    fps,
    opencode: { zen, local, hasKey: Boolean(prefs.opencodeConsoleKey) },
  };
}

function gaugeActions(actions: GaugeSpec["actions"]) {
  if (!actions || actions.length === 0) return undefined;
  return (
    <ActionPanel>
      {actions.map((a, i) =>
        a.kind === "open" ? (
          <Action.OpenInBrowser
            key={`${a.kind}-${i}`}
            title={a.title}
            url={a.url}
          />
        ) : (
          <Action.CopyToClipboard
            key={`${a.kind}-${i}`}
            title={a.title}
            content={a.content ?? ""}
          />
        ),
      )}
    </ActionPanel>
  );
}

export default function WidgetTokenMeter() {
  const prefs = getPreferenceValues<Prefs>();
  const visible = {
    showYan: prefs.showYan !== false,
    showFps: prefs.showFps !== false,
    showOpenCode: prefs.showOpenCode !== false,
  };
  const { data, isLoading, revalidate } = useCachedPromise(
    (yanDir?: string, fpsDir?: string, ocKey?: string) =>
      gather({
        claudeYanDir: yanDir,
        claudeFpsDir: fpsDir,
        opencodeConsoleKey: ocKey,
      }),
    [prefs.claudeYanDir, prefs.claudeFpsDir, prefs.opencodeConsoleKey],
    { keepPreviousData: true },
  );

  async function localDetails() {
    const now = new Date();
    const [yan, fps, oc] = await Promise.all([
      readClaudeMonth(claudeDir(prefs, "yan"), now).catch(() => null),
      readClaudeMonth(claudeDir(prefs, "fps"), now).catch(() => null),
      readOpenCodeMonth(OC_DB, now).catch(() => null),
    ]);
    await copyTextToClipboard({
      text: formatMonthDetails({ yan, fps, opencode: oc }),
    });
    await showHUD(
      hudMonthSummary({ yan, fps, opencode: oc }) + " · copied details",
    );
  }

  const gauges = data
    ? composeGauges(data, visible, new Date(), {
        claude: "https://claude.ai",
        opencode: "https://opencode.ai",
      })
    : [];

  return (
    <Widget.Gauges
      isLoading={isLoading}
      actions={
        <ActionPanel>
          <Action
            title="Refresh Now"
            icon={Icon.ArrowClockwise}
            onAction={revalidate}
          />
          <Action
            title="Local Month Details"
            icon={Icon.List}
            onAction={localDetails}
          />
        </ActionPanel>
      }
    >
      <Widget.EmptyState
        title="No data yet"
        subtitle="Open claude once to renew its token, or add the OpenCode API key in Preferences"
      />
      {gauges.map((g) => (
        <Widget.Gauges.Item
          key={g.id}
          id={g.id}
          title={g.title}
          value={g.value}
          fraction={g.fraction}
          subtitle={g.subtitle}
          tooltip={g.tooltip}
          isStale={g.isStale}
          icon={g.icon ? getFavicon(g.icon) : undefined}
          color={g.color ? COLOR_MAP[g.color] : undefined}
          actions={gaugeActions(g.actions)}
        />
      ))}
    </Widget.Gauges>
  );
}
