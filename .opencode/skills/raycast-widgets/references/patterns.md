# Canonical Widget Patterns

TypeScript strict + React 19 (TSX). **No DOM/CSS** — `Widget.*` elements render to native UI. `npm i @raycast/api @raycast/utils react` and `@raycast/eslint-config` are the standard deps. Every skeleton assumes a manifest `widgets[]` entry with the same `name` as the file.

## (a) Cached-fetch List (the default shape)

```tsx
// src/widgets/top-stories.tsx  — manifest: { "name": "top-stories", "interval": "15m" }
import { Action, ActionPanel, Icon, Widget } from "@raycast/api";
import { useFetch } from "@raycast/utils";

type Story = { id: number; title: string; url: string; score: number };

export default function WidgetTopStories() {
  const { data, isLoading } = useFetch<Story[]>(
    "https://hacker-news.firebaseio.com/v0/topstories.json"
  ); // swap for your real endpoint; useCachedPromise for custom clients

  const stories = (data ?? []).slice(0, 12); // widget cap
  return (
    <Widget.List
      isLoading={isLoading}
      layout={Widget.List.Layout.Rows}
      actions={
        <ActionPanel>
          <Action.OpenInBrowser title="Open Hacker News" url="https://news.ycombinator.com" />
        </ActionPanel>
      }
    >
      <Widget.EmptyState title="No stories" subtitle="Check your connection and retry" />
      {stories.map((s) => (
        <Widget.List.Item
          key={String(s.id)}
          id={String(s.id)}
          title={s.title}
          accessories={[{ text: `${s.score}`, icon: Icon.ArrowUp }]}
          actions={
            <ActionPanel>
              <Action.OpenInBrowser url={s.url} />
            </ActionPanel>
          }
        />
      ))}
    </Widget.List>
  );
}
```

`useFetch`/`useCachedPromise` keep `isLoading` true through revalidation — pass it straight through, never override.

## (b) Signed-out → sign-in action (OAuth only from actions)

```tsx
import { Action, ActionPanel, Icon, Widget } from "@raycast/api";
import { OAuthService } from "@raycast/api"; // or your token-in-header flow
import { useAuthToken } from "@raycast/utils"; // null until authorized

const service = new OAuthService({ /* endpoints, clientId */ });

export default function WidgetIssues() {
  const token = useAuthToken(service.id); // reading/refreshing a stored token is allowed on load
  const { data, isLoading } = useFetch<Issues>(API, { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
  const items = data?.items ?? [];

  return (
    <Widget.List isLoading={isLoading}
      actions={<ActionPanel>
        {!token ? (
          <Action title="Sign In" icon={Icon.Person}
            onAction={async () => { await service.authorization(); /* load happens on rerun */ }} />
        ) : (
          <Action.OpenInBrowser title="Open Issues" url={URL} />
        )}
      </ActionPanel>}>
      {/* signed-out and empty reuse the SAME template + empty state */}
      <Widget.EmptyState title={token ? "No issues" : "Signed out"} subtitle={token ? "You're all caught up" : "Sign in to see your issues"} />
      {items.map((i) => <Widget.List.Item key={i.id} id={i.id} title={i.title} />)}
    </Widget.List>
  );
}
```

Never call `service.authorization()` (interactive) outside an action. If the user cancels, Raycast restarts the widget and the sign-in action is there again.

## (c) Open the full list from a widget

```tsx
import { Action, ActionPanel, LaunchType, Widget, launchCommand } from "@raycast/api";

<Widget.List isLoading={false} actions={
  <ActionPanel>
    <Action title="Open All Pull Requests" icon={Icon.List}
      onAction={() => launchCommand({ name: "pull-requests", type: LaunchType.UserInitiated })} />
  </ActionPanel>
}>{/* … */}</Widget.List>
```

`UserInitiated` requires being inside an action; the target command must exist in `commands[]` and be enabled. `LaunchType.Background` works anytime for silent work.

## (d) Media — the playback sample

```tsx
export default function NowPlaying() {
  const [state, setState] = useState<PlayerState>();
  useEffect(() => player.subscribe(setState), []); // your bridge: AppleScript, MCP, SDK…

  return (
    <Widget.Media
      isLoading={state === undefined}
      media={state?.track && {
        title: state.track.title,
        artist: state.track.artist,
        artwork: state.track.artworkUrl,
        duration: state.track.duration,       // omit for live streams
        position: state.position,             // seconds AT observedAt
        observedAt: state.observedAt,         // Date.now() when you read position
        isPlaying: state.isPlaying,
        appIcon: Icon.Music,
      }}
      onTogglePlayback={() => { player.toggle(); /* then update media */ }}
      onNext={() => player.next()}
      onPrevious={() => player.previous()}
    >
      <Widget.EmptyState title="Nothing playing" subtitle="Start playback in My Player" />
    </Widget.Media>
  );
}
```

Update `media` whenever the player changes (play, pause, seek, new track). Raycast advances the bar between updates and never changes playback state itself.

## (e) Timer with persisted countdown (Pomodoro)

```tsx
import { Action, ActionPanel, Color, Icon, LocalStorage, Widget } from "@raycast/api";
import { useEffect, useState } from "react";

const LENGTH = 25 * 60_000;

export default function Pomodoro() {
  const [endsAt, setEndsAt] = useState<number>();
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    LocalStorage.getItem<number>("endsAt").then((v) => { setEndsAt(v); setIsLoading(false); });
  }, []);

  async function start() {
    const value = Date.now() + LENGTH;
    await LocalStorage.setItem("endsAt", value); // survives between runs
    setEndsAt(value);
  }

  return (
    <Widget.Timer isLoading={isLoading} title="Focus" subtitle="Write the docs"
      endsAt={endsAt} duration={LENGTH} color={Color.Red}
      actions={<ActionPanel><Action title="Start Session" icon={Icon.Play} onAction={start} /></ActionPanel>}>
      <Widget.EmptyState title="Ready to focus?" subtitle="Start a 25-minute session" />
    </Widget.Timer>
  );
}
```

Raycast ticks the display itself — you don't need an interval for the countdown animation. Pause = set `pausedAt`; resume = clear it and shift `endsAt` forward by the paused span.

## (f) Stale readings (Stats/Gauges)

```tsx
<Widget.Gauges isLoading={false}>
  <Widget.Gauges.Item title="GPU" value="40%" fraction={0.4} isStale tooltip="Last read 15 minutes ago" />
  {/* isStale also works on Stats: a clock appears; explain the age in tooltip */}
</Widget.Gauges>
```

Pattern: on refresh failure, keep the last reading, mark it `isStale`, and put the age in `tooltip`. Color warnings yourself (`color={Color.Red}` at >90% disk) — Raycast never infers severity from values.

## Sources

- https://developers.raycast.com/widgets/create-your-first-widget.md (a, manifest wiring)
- https://developers.raycast.com/widgets/lifecycle.md (b, c, e — action-only rules)
- https://developers.raycast.com/api-reference/widget.md (d, e, f prop shapes)
- Live prior art: `https://github.com/raycast/extensions` (grep for `Widget.List`, `Widget.Media`).
