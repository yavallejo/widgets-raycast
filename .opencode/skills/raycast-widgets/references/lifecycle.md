# Widget Lifecycle — when widgets run and the rules they live by

Widgets aren't long-lived processes. Distilled from `https://developers.raycast.com/widgets/lifecycle.md`.

## Run model

- Each refresh **starts your widget code fresh**. Nothing in memory survives between runs → keep reusable data in `Cache` or `LocalStorage` (e.g. via `useCachedPromise`).
- Inside a widget: `environment.launchType` is **always** `LaunchType.Background`; `environment.commandName` = the widget's manifest `name`.
- Raycast runs the widget when: Raycast starts / extension updated or enabled · user adds the widget · card shown and widget not already running · `interval` comes up while Raycast is hidden · widget or extension preferences change · you save code during `npm run dev`.
- **While the card is visible** the widget keeps running: effects, timers, and subscriptions work, so the card updates live. Return cleanup functions from effects. When the card hides, Raycast stops the widget after a **5-second grace period** (a quick reopen keeps it running).
- **While Raycast is hidden** hidden widgets aren't kept running; with an `interval` Raycast runs it in the background, waits for the first complete card, saves it, stops it. System sleep stops all widgets.
- Manage Widgets and the settings page run the widget for its **preview**. Previews render without actions — never mutate on load (mark read, send, etc.); do that from an action.

## Loading

- `isLoading` is required on every template. Render `true` while fetching; the **first render with `false` completes the run** — the card is saved; for a background refresh the widget stops.
- React Suspense counts as loading.
- While a new run loads, Raycast keeps showing the **last complete card**. No saved card → widget name + "Loading…" (or content already supplied).
- A run that doesn't finish within **30 seconds** fails with "Widget refresh timed out." Make `isLoading` become `false` on errors too — guarantee it in `catch`/`finally` paths.
- `@raycast/utils` hooks keep `isLoading` true while revalidating cached data — pass their `isLoading` straight through so the card isn't saved half-loaded.

## Caching

- Raycast saves the last complete card to disk → shown immediately after restart. The saved card is **display only**: actions belong to the running widget and aren't saved. Until the widget runs again, the card offers only Raycast's own actions.
- A card reopened after its widget stopped keeps its primary actions while the widget starts; running one waits for the first complete card.
- Changing a widget's code during development discards that widget's saved card.

## Refreshing

- Manifest `interval` (e.g. `"5m"`, `"1h"`; units `s|m|h|d`, minimum **10 seconds**) refreshes the widget **while Raycast is hidden**.
- The interval applies only while hidden — a visible widget is already running; update it with your own effects/timers.
- Without `interval` the widget refreshes only when shown or when preferences change — the card can be stale on open.
- After many consecutive background failures Raycast backs off between attempts.
- Choose the **longest interval that keeps data useful** — every run restarts the widget and may call your service.

## Actions

Supported in widgets: `Action` (callback), `Action.OpenInBrowser`, `Action.CopyToClipboard`, `Action.Open`, `ActionPanel.Submenu`.

**Banned** (stop the widget with an error — launch a command instead): `Action.Push`, `Action.SubmitForm`, `Action.PickDate`. A widget can't show a view or form.

- First action in the panel is the primary (Enter / card click; see item actions in `widget-api.md`).
- Actions belong to what's on screen: pressing one right after a re-render still runs **if the same item still has it**; once gone → "This widget action has expired. Try again after refreshing."
- An action has ~**30 seconds** to finish (sign-in/alert time excluded) → longer → "Widget action timed out."
- An action throwing shows a failure toast; the card stays.

**Feedback and setup need an action.** These throw if called during an automatic run: `showToast` (updating an already-shown toast is fine), `showHUD`, `confirmAlert`, `openExtensionPreferences`, `openCommandPreferences`, `launchCommand` with `LaunchType.UserInitiated`, interactive OAuth authorization, and the Browser Extension API while not connected. Error text: "… cannot open feedback or setup UI automatically. Invoke it from a widget action, or launch a normal command to complete setup."

`updateCommandMetadata` is not available in widgets.

**Launching commands** (the way to open the rest of your extension, e.g. the full list behind a widget):

- `LaunchType.UserInitiated` — must be inside an action; Raycast returns to Root Search and opens the command.
- `LaunchType.Background` — works anytime.
- The target command must be **enabled** in the manifest, else "No enabled command" error.
- Launching another extension's command may prompt the user to confirm.

## Signing in

Widgets use the normal OAuth API with one rule: **only start authorization from an action.**

- Automatic runs may read and refresh already-stored tokens.
- Signed-out: render the same template with no items + a signed-out `Widget.EmptyState` + a sign-in action. After authorizing, load data again in the same action.
- If the user cancels authorization, Raycast restarts the widget so the sign-in action is available again.

## Preferences

- Widget preferences work like command preferences: the widget inherits extension preferences and can override entries with the same `name`; read them with `getPreferenceValues` — the generated type is `Preferences.Widgets.<WidgetName>` (e.g. `Preferences.Widgets.TopStories`).
- **A widget with unfilled *required* preferences never runs.** Its card shows "Set Up Extension" and "Complete setup to see live data."; Enter opens its settings. Adding the widget does not prompt for them.
- Users edit them in **Manage Widgets** or the extension settings page (the card's **Configure Widget** action opens it). `openCommandPreferences()` opens the widget's prefs, `openExtensionPreferences()` the extension's — **from an action only**.
- Changing preferences restarts the extension's widgets.

## Errors

- An error thrown while rendering, or an unhandled promise rejection, **stops the widget**; the card marks it couldn't refresh with a "Show Widget Error" action. Raycast retries when the card is shown or its interval comes up.
- Expected problems (offline, signed out, API 404): catch them and keep the template with an empty state explaining what happened + a fix/retry action.
- Soft mistakes (>12 items, out-of-range values) are auto-fixed with warnings in the `npm run dev` console — see Limits in `widget-api.md`.

## Best practices (official)

- Always pass `isLoading`; make sure it becomes `false` on success **and** failure.
- Show cached data while fetching fresh (`useCachedPromise`, `useFetch`).
- Do nothing on load the user would notice; input/feedback/sign-in from actions.
- Primary action = the one people want most (usually open the item or full list).
- Design for every size; most important items first; short supporting text.
- Every template gets an empty state; reuse its text for signed-out/error instead of switching templates.
- Longest `interval` that keeps data useful.

## Sources

- https://developers.raycast.com/widgets/lifecycle.md (all rules above)
- https://developers.raycast.com/widgets/create-your-first-widget.md (manifest + dev flow)
- https://developers.raycast.com/information/best-practices.md
