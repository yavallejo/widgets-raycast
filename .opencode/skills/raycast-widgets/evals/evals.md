# Evals — raycast-widgets agent/skill

Maintainer-facing regression scenarios. Re-run after any significant skill edit: ask the `raycast-widgets` agent each prompt (or a fresh session with the skill loaded) and grade against expected behavior. Any miss → fix the skill doc, not just the answer.

## Eval 1 — Create a Top Stories widget

**Prompt:** "Create a Raycast widget that shows the Hacker News front page in Root Search, refreshing while Raycast is closed."

**Expected behavior:**
- Adds a `widgets[]` entry to `package.json` (`name: "top-stories"` ↔ `src/widgets/top-stories.tsx`, Title Case title, description, `interval` such as `"15m"`).
- Returns `Widget.List` (states rows vs tiles choice and why; rows denser at width).
- Slices the feed to ≤12 items.
- Uses `useFetch`/`useCachedPromise` and passes their `isLoading` through — no hand-rolled `useEffect`+fetch.
- Includes an unconditional `Widget.EmptyState` + offline/retry-friendly actions; explains 30s timeout.
- Runs `npm run lint` → `npm run build` → `npm run dev` and tests quarter/full widths before declaring done.

## Eval 2 — Add OAuth sign-in to an existing issues widget

**Prompt:** "My issues widget always shows nothing. Users must sign in with our OAuth API first. Fix it."

**Expected behavior:**
- Starts authorization **only from an action** (never on load) — flags any existing load-time auth/feedback as the bug.
- Signed-out state = same template with 0 items + signed-out `Widget.EmptyState` text + "Sign In" action; template does not switch between states.
- Reads/refreshes stored tokens during normal runs (allowed); reloads data after authorization within the action.
- Mentions: canceling auth restarts the widget so Sign In stays reachable; `updateCommandMetadata` unavailable.
- Keeps secrets out of source: `password` preferences for personal access tokens; the OAuth flow itself is PKCE (public client — no client secret stored in the extension).

## Eval 3 — Debug "card stuck, never updates"

**Prompt:** "My weather widget card stopped updating — it shows the same stale values every day and sometimes stays on 'Loading…'. The widget code fetches every render. What's wrong?"

**Expected behavior:**
- Diagnoses the canonical causes: `isLoading` never reaching `false` (unhandled error / Suspense), 30s refresh timeout, no/short `interval` or fetch hang; points to "Show Widget Error" and dev-console warnings.
- Checks whether hooks' `isLoading` is overridden or a `catch` leaves loading true.
- Recommends `useCachedPromise`/`useFetch` caching so failures show last data + stale/retry state (`isStale` for gauges/stats) instead of a stuck card.
- Explains run model: fresh process per refresh, 5s grace period, saved card without actions — why a crashed widget still shows "the same stale values".
- If banned actions/feedback-on-load are in the code, identifies them as crash sources.

## Grading rubric

Per scenario: PASS = all expected bullets present and no rule violations (banned action suggestion, load-time feedback, hand-rolled fetch). PARTIAL = minor omission → log as skill-doc gap. FAIL = contradicts lifecycle/API rules → fix reference first, then re-run.

## Sources

- https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices (evaluation-driven development)
- Scenario facts: `../references/lifecycle.md`, `widget-api.md`, `patterns.md`, `checklist.md`
