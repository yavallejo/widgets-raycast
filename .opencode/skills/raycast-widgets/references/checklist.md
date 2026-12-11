# Widget Delivery Checklist

## Pre-delivery

Gate every widget before saying "done":

**Tooling**
- [ ] `npm run lint` clean (add `--fix` for autofixables).
- [ ] `npm run build` passes — full TypeScript type-check that `ray develop` skips.
- [ ] `npm run dev` runs, card added via **Manage Widgets**, no warnings in the dev console (warnings = limits hit).

**Behavior in the real card**
- [ ] Tested at **quarter width** (⌘−) *and* full width (⌘+): text truncates gracefully, key items first.
- [ ] Empty state renders (temporarily return `[]` to see it) and reads like product copy.
- [ ] Error path tested (kill the network / bad token): card shows last/empty state, `isLoading` became `false`, retry/sign-in action works.
- [ ] Primary action (Enter / card click) is the most wanted one; item actions fire via click and ⌘1–⌘9.
- [ ] Actions all complete in under ~30s or are moved to `LaunchType.Background` commands.

**Code review passes**
- [ ] `isLoading` comes from hooks and is `false` on success AND failure (check `catch`/`finally`).
- [ ] Every actionable item has a **stable, unique** `id` (no array index; duplicates fail render).
- [ ] One empty `Widget.EmptyState` per card, reused for signed-out/error text — template never switches by state.
- [ ] No banned actions (`Action.Push`, `Action.SubmitForm`, `Action.PickDate`); no `showToast`/`confirmAlert`/interactive OAuth/`launchCommand(UserInitiated)` outside actions; no state mutation on load.
- [ ] No secrets in source; tokens in `password` preferences or OAuth storage.
- [ ] `interval` is the **longest** that keeps data useful (min `10s`); visible-card updates come from effects/subscriptions, not interval.
- [ ] Data sliced to the templates' caps (≤12 items, ≤120 points); charts set `min`/`max` where a natural range exists; colors for up/down set explicitly.
- [ ] Manifest `widgets[]` entry has Title Case `title`, clear `description`, correct `name` ↔ `src/widgets/<name>.tsx`.
- [ ] CHANGELOG.md entry + version bump (Store submissions require it).

## Common failures

| Symptom | Likely cause |
| --- | --- |
| Card stuck showing old data / "Loading…" forever | `isLoading` never became `false` (unhandled error, Suspense); or run hit the 30s timeout → "Widget refresh timed out" |
| Render fails entirely, "Show Widget Error" | Missing required prop; item actions without `id`; duplicate ids |
| Toast "This widget action has expired" | Card re-rendered and the item lost that action — expected; keep ids stable across renders |
| Card shows "Set Up Extension" / "Complete setup to see live data." and never runs | A **required preference is empty** — Enter on the card (or its action panel) opens settings and fill it in |
| Widget absent from Manage Widgets | `npm run dev` not running or build failed; a widget whose source file is missing fails with "Missing widget entry point" |
| Imported extension card: "Missing executable. You might need to build the extension." | Imported the **source** folder. Import needs a compiled folder: `ray build -e dist -o dist` (or `ray bundle` for a `.rayext`), then pick that folder in Import Extension. Note `ray build -e dist` alone only validates — it emits nothing. The import picker only accepts folders, so `.rayext` files inside the source folder are correctly greyed out; don't import the source root or the archive |
| "… cannot open feedback or setup UI automatically" | `showToast`/OAuth/etc. called during load instead of from an action |
| Widget action did nothing / widget stopped | Banned action type (`Push`/`SubmitForm`/`PickDate`) or action exceeded ~30s |
| Chart line joins a gap you wanted | Used `NaN`/omission instead of `null` value |
| Gauges look clamped/full | Passed `62` instead of `0.62` to `fraction` |
| Last items invisible on narrow card | Expected at quarter width — reorder so the important items come first |
| Card fine but blank after a dev code change | Expected: changing widget code during development discards its saved card; it repopulates on the next run (you do not need to re-add it) |

## Sources

- https://developers.raycast.com/widgets/lifecycle.md (best practices section)
- https://developers.raycast.com/api-reference/widget.md (limits)
- https://developers.raycast.com/information/best-practices.md (errors, loading, deps)
- https://developers.raycast.com/basics/prepare-an-extension-for-store.md (publish gate)
