---
name: Raycast Widgets
description: Builds, reviews, and debugs Raycast widgets — the Root Search cards declared in a Raycast extension's `widgets[]` manifest and rendered with the seven `Widget.*` templates (`Widget.Charts`, `Widget.Gauges`, `Widget.List`, `Widget.Media`, `Widget.Stats`, `Widget.Status`, `Widget.Timer`). Covers the widget API, run lifecycle and loading rules, manifest fields, and `@raycast/api`/`@raycast/utils` patterns in TypeScript + React. Use when the user mentions a Raycast widget, widget card, Root Search widget, `Widget.List` or other `Widget.*` component, `widgets[]` in package.json, or asks to add, fix, size-adapt, or publish-check a widget for a Raycast extension — even if they don't say "@raycast/api" explicitly.
---

# Raycast Widgets

Widgets put an extension's data in Raycast's Root Search as a card. The widget returns **one of seven templates**; Raycast owns the layout and the user picks the size. You own data, actions, and empty/error states. This skill is the spine; pull a reference when the task touches it.

## Operating rules

1. **Official docs win over this skill.** When unsure of a prop, rule, or new feature, query them live — prefer the `raycast-docs` MCP tools (`searchDocumentation`, `getPage`); fallback: fetch `https://developers.raycast.com/<page>.md` (e.g. `/api-reference/widget.md`) or the ask endpoint `?ask=<question>&goal=<user_goal>`. The API evolves; this skill is a snapshot.
2. **Use `@raycast/utils` hooks for all data** (`useCachedPromise`, `useFetch`, `useLocalStorage`, …) — never hand-roll `useEffect` + `fetch` + `useState`. The hooks supply `isLoading`, caching, error handling, and revalidation, and pass `isLoading` through so the card is never saved half-loaded.
3. **Feedback, setup, and sign-in only inside actions.** `showToast`, `showHUD`, `confirmAlert`, `openExtensionPreferences`, `launchCommand` with `LaunchType.UserInitiated`, and interactive OAuth throw if called during an automatic run. Do nothing on load the user would notice.
4. **Verify before declaring done:** `npm run lint` → `npm run build` (full type-check `dev` skips) → `npm run dev`, then test the live card: sizes, empty state, error path. Run `references/checklist.md` before delivery.
5. **Ask before adding runtime dependencies** (CLIs, local apps, extra npm packages). Widgets should lean on `@raycast/api`, `@raycast/utils`, `fetch`, and Node built-ins.

## Template decision

| What the user wants to see | Template |
| --- | --- |
| Small line charts (prices, usage over time) | `Widget.Charts` |
| Values 0–1 as rings or dials (battery, quotas) | `Widget.Gauges` |
| A short list of items (PRs, issues, stories) | `Widget.List` |
| What's playing, with progress + controls | `Widget.Media` |
| A few numbers, optionally with rings | `Widget.Stats` |
| A single status line ("All systems operational") | `Widget.Status` |
| A countdown or stopwatch Raycast keeps ticking | `Widget.Timer` |

## Workflow

1. **Intake** — what data, from where (API, app, local files)? Refresh need (→ manifest `interval`)? Auth needed (→ signed-out empty state + sign-in action)? Which size will users mostly see?
2. **Declare** the widget in `package.json` → `widgets[]` (`name`, `title`, `description`, optional `icon`, `interval`, `preferences`). See `references/manifest.md`.
3. **Create** `src/widgets/<name>.tsx` — default export is a React component returning one template.
4. **Implement** data, actions, empty state. Copy a skeleton from `references/patterns.md`. Props per template: `references/widget-api.md`; run rules: `references/lifecycle.md`.
5. **Run the dev server** (`npm run dev`), add the card in Raycast via Manage Widgets, and test quarter-width and full-width, empty state, error path, and every action.
6. **Run the delivery gate** in `references/checklist.md`.

## Reference map

| Read this | When |
| --- | --- |
| `references/widget-api.md` | Writing or reviewing template JSX: props, item rules, sizes, limits, types |
| `references/lifecycle.md` | When widgets run, loading/`isLoading` contract, caching, `interval`, allowed actions, OAuth, timeouts, errors |
| `references/manifest.md` | Writing/auditing `widgets[]` entries, preferences, icons, file structure |
| `references/patterns.md` | Canonical TSX skeletons: cached fetch, OAuth, launchCommand, Media, Timer, stale readings |
| `references/checklist.md` | Before declaring any widget done; debugging "my card is stuck/broken" |

## Quick facts

- Max **12** items/charts/gauges/stats per card (first 12 shown; extra logs a warning).
- Max **120** points per chart line; a `null` value breaks the line (gap), `NaN`/`Infinity` are skipped and the line joins around them.
- Gauge/stat `fraction` is **0–1** (`0.62` = 62%); out-of-range is clamped.
- Card widths: **3, 4, 6, 8, 9, 12** units of a 12-unit row; narrow cards drop trailing items — put the most important first.
- Background refresh `interval` minimum **10s** (`s|m|h|d`); a full run that doesn't render `isLoading={false}` within **30s** times out.
- Item actions require a **stable, unique `id`** on the card (never the array index); duplicates or missing ids fail the render.
- Templates take **no** title/icon props — those come from the manifest.
