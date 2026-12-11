# Canonical Widget Patterns

TypeScript strict + React 19 (TSX). **No DOM/CSS** — `Widget.*` elements render to native UI. `npm i @raycast/api @raycast/utils react` and `@raycast/eslint-config` are the standard deps. Every skeleton assumes a manifest `widgets[]` entry with the same `name` as the file.

## (a) Cached-fetch List (the default shape)

```tsx
// src/widgets/top-stories.tsx  — manifest: { "name": "top-stories", "interval": "15m" }
import { Action, ActionPanel, Icon, Widget } from "@raycast/api";
import { useFetch } from "@raycast/utils";
import { useEffect } from "react";

type Story = { objectID: string; title: string; url: string | null; points: number };
type Response = { hits: Story[] };
// Algolia HN: one request → 12 story objects (Firebase needs one per story)
const API = "https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=12";
const VISIBLE_REFRESH_MS = 60_000; // interval only covers the hidden state

export default function WidgetTopStories() {
  const { data, isLoading, refresh } = useFetch<Response>(API); // useCachedPromise for custom clients

  // Visible card: refresh on your own timer — return cleanup so it stops when hidden
  useEffect(() => {
    const t = setInterval(() => void refresh(), VISIBLE_REFRESH_MS);
    return () => clearInterval(t);
  }, [refresh]);

  const stories = data?.hits ?? []; // ≤12; rank order kept — narrow cards drop the tail
  return (
    <Widget.List
      isLoading={isLoading}
      layout={Widget.List.Layout.Rows} // rows: 3–9 items/page across sizes; tiles: 1–4
      actions={
        <ActionPanel>
          <Action.OpenInBrowser title="Open Hacker News" url="https://news.ycombinator.com" />
        </ActionPanel>
      }
    >
      <Widget.EmptyState title="No stories" subtitle="Check your connection and retry" />
      {stories.map((s) => (
        <Widget.List.Item
          key={s.objectID}
          id={s.objectID} // stable unique id — never the array index
          title={s.title}
          accessories={[{ text: `${s.points}`, icon: Icon.ArrowUp, tooltip: "Points" }]}
          actions={
            <ActionPanel>
              <Action.OpenInBrowser url={s.url ?? `https://news.ycombinator.com/item?id=${s.objectID}`} />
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
import { Action, ActionPanel, Icon, OAuth, Widget } from "@raycast/api";
import { useEffect, useState } from "react";

const client = new OAuth.PKCEClient({
  redirectMethod: OAuth.RedirectMethod.Web, // register the raycast.com redirect URI with your provider
  providerName: "MyProvider",
  providerIcon: "provider.png",
  description: "Connect your account",
});

async function signIn(): Promise<string> {
  const authRequest = await client.authorizationRequest({
    endpoint: "https://provider.example/oauth/authorize",
    clientId: "your-client-id",
    scope: "read",
  });
  const { authorizationCode } = await client.authorize(authRequest); // opens the OAuth overlay
  const res = await fetch("https://provider.example/oauth/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: authRequest.clientId, code: authorizationCode,
      code_verifier: authRequest.codeVerifier, grant_type: "authorization_code",
      redirect_uri: authRequest.redirectURI,
    }),
  });
  const tokens = (await res.json()) as OAuth.TokenResponse;
  await client.setTokens(tokens); // logout preference appears automatically once stored
  return tokens.accessToken;
}

export default function WidgetIssues() {
  const [token, setToken] = useState<string>();
  const [isLoading, setIsLoading] = useState(true);
  useEffect(() => {
    // reading/refreshing a stored token IS allowed on load
    client.getTokens().then((t) => { setToken(t?.accessToken); setIsLoading(false); });
  }, []);
  if (!token) {
    return (
      <Widget.List isLoading={isLoading} actions={
        <ActionPanel>
          <Action title="Sign In" icon={Icon.Person} onAction={async () => setToken(await signIn())} />
        </ActionPanel>
      }>
        <Widget.EmptyState title="Signed out" subtitle="Sign in to see your issues" />
      </Widget.List>
    );
  }
  return <Issues token={token} />; // fetch with Authorization: Bearer <token>; reload happens on rerun
}
```

Rules: never start `authorize()` outside an action (throws during automatic runs). Signed-out and empty reuse the SAME template + empty state. If the user cancels, Raycast restarts the widget so Sign In is available again. `@raycast/utils`'s `OAuthService` is the wrapper alternative for `useAuthorization`-style flows in commands — for widgets, the docs example above is canonical.

## (c) Open the full list from a widget

```tsx
import { Action, ActionPanel, Icon, LaunchType, Widget, launchCommand } from "@raycast/api";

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
import { Icon, Widget } from "@raycast/api";
import { useEffect, useState } from "react";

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
