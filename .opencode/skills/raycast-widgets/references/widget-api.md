# Widget API — the seven templates

A widget's default export is a React component returning **one** template. Raycast lays it out for the size the user picks. Distilled from `https://developers.raycast.com/api-reference/widget.md` (see Sources).

## Shared props

Every template takes:

| Prop | Type | Notes |
| --- | --- | --- |
| `isLoading` | `boolean` | **Required.** The first render with `false` completes the run and saves the card. Must also become `false` on errors. |
| `actions` | `ActionPanel` | Card actions; the **first** one is the primary (Enter / card click). Raycast appends its own (Move, Resize, Configure, Remove). |

Templates take **no title or icon props** — the card shows the manifest `title` (while loading, empty, failed) and the manifest `icon` (corner of empty/failed cards and `Widget.Status`).

## Item actions (Charts, Gauges, List, Stats)

Items can have their own `actions`. Rules:

- Give the item an `id` that is **stable and unique on the card** (never the array index). Item with actions but no `id`, or duplicate ids → **render fails**.
- When a page shows a single item that has actions → Enter and ⌘K lead with that item's actions; otherwise Enter runs the card's first action.
- Clicking an actionable item runs its first action at any width.
- While the card is selected, ⌘1–⌘9 run the first action of visible actionable items **by position** (items without actions keep their slot but get no number).

## Widget.Charts

Small line charts side by side; each chart = a text line (title + accessories) over a line through its points. A single chart draws edge to edge.

Card props: shared props + `children` = up to 12 `Widget.Charts.Item` + optional empty state.

`Widget.Charts.Item` props:

| Prop | Type | Notes |
| --- | --- | --- |
| `title` | `string` | Required. First thing truncated on narrow cards. |
| `points` | `(number \| null)[]` or `Widget.Charts.Point[]` | Required. Plain numbers = evenly spaced, oldest first (max 120 drawn). Points = placed by time (thinned past 120 without warning). `null` breaks the line (gap); `NaN`/`Infinity` are skipped and the line joins around them. <2 readings → text line only, no line. |
| `id` | `string` | Required when item has `actions`. |
| `accessories` | `Widget.Accessory[]` | Text/icons at the end of the text line (price, change). |
| `color` | `Color.ColorLike` | Line color. **Raycast never picks colors from values — color rising/falling yourself.** Default: secondary text. |
| `min` / `max` | `number` | Fix the value range (e.g. `0`/`100` for % so 9% draws low). Points past an edge draw at the edge. Needs `min < max` or both ignored. |
| `referenceLine` | `number` | Faint dashed line (goal/SLO/close). Stretches range without `min`/`max`; outside them → omitted. |
| `start` / `end` | `Date` \| `number` (ms epoch) | Fix time edges (e.g. last hour). **Timed points only** — with plain numbers both are ignored. `start < end` or both ignored. |
| `actions` | `ActionPanel` | Item's own actions (needs `id`). |

## Widget.Gauges

Values 0–1 drawn as rings or dials. Card props: shared + `variant`:

| Variant | On the card | In the tooltip |
| --- | --- | --- |
| `"ring"` (default) with `icon` | icon inside ring, then value and `subtitle`; with neither value nor subtitle → `title` | `title` (when not on card), then `tooltip` |
| `"ring"` without `icon` | value and `title` | `subtitle`, then `tooltip` |
| `"dial"` | value inside arc, `title` below | `subtitle`, then `tooltip` |

`Widget.Gauges.Item` props: `title`* · `id` (with actions) · `subtitle` · `fraction` (0–1; `0.62` = 62%; NaN → no reading; out of range clamped) · `value` (display string, e.g. `"62°C"`; default = rounded percentage; dials fit ~5 chars) · `icon` (inside ring only; color via `tintColor`) · `color` (Raycast never picks by value) · `isStale` (fades gauge + value) · `tooltip` · `actions`.

## Widget.List

Up to 12 items as tiles or rows. Card props: shared + `layout`: `"tiles"` (default) or `"rows"`.

- **tiles**: side by side, 1–4 per page by width; icon, subtitle and accessories above the title.
- **rows**: one line per item, columns of three rows, accessories at line end.

`Widget.List.Item` props: `title`* · `id` (with actions) · `subtitle` (`Widget.Text`, can be colored) · `icon` (`Image.ImageLike`, or `{ value, tooltip }`) · `accessories` (`Widget.Accessory[]`; beside subtitle in tiles, at line end in rows) · `actions`. Similar to `List.Item` but no `details`.

## Widget.Media

What's playing: artwork, title, artist, progress. Raycast advances progress between updates while the card is visible. Playback is described as a **sample**: `position` seconds at time `observedAt`.

Card props: shared + `media` + callbacks:

| Media property | Type | Notes |
| --- | --- | --- |
| `title`* | `string` | Track title. |
| `position`* | `number` | Seconds at `observedAt`, ≥ 0. |
| `observedAt`* | `number` | When `position` was read (ms epoch, `Date.now()`). |
| `isPlaying`* | `boolean` | State at `observedAt`. Raycast never changes playback state on its own — update `media` on play/pause/seek/new track. |
| `artist` | `string` | Artist or show. |
| `artwork` | `Image.ImageLike` | Missing/broken → placeholder. |
| `duration` | `number` | Seconds; omit for live/unknown. Progress bar needs it and appears from two-thirds width. |
| `appIcon` | `Image.ImageLike` | Corner icon of the playing app; empty corner when omitted or nothing playing. |

Callbacks add actions **after** your own `actions`: `onTogglePlayback` (Play/Pause ⌘P), `onNext` (⌥→), `onPrevious` (⌥←). Without `actions`, Play/Pause is primary; to make Enter play/pause with your own actions, put your own Play/Pause first. Omit `media` when nothing is playing → empty state shows; `onTogglePlayback` can still resume.

## Widget.Stats

Numbers with a title under each, optional rings. One item = one big number (use this for a single stat).

`Widget.Stats.Item` props: `title`* · `value`* (display string, e.g. `"8,214"`) · `id` (with actions) · `fraction` (0–1 draws a ring) · `color` (ring; default cycle red, green, blue, purple from outside in) · `isStale` (a clock follows it) · `tooltip` · `actions`.

With >1 number per page, each ringed number gets a dot in its ring color; hovering the number highlights its ring.

## Widget.Status

A status card: title + optional supporting line. Use when the status IS the point (dashboards). Do **not** use it for other templates' empty/signed-out/error states — use their `Widget.EmptyState` so the card type stays stable.

Props: `title`* · `isLoading`* · `subtitle` · `actions`. Takes **no empty-state child** (title/subtitle are the content). The manifest icon appears in its corner.

## Widget.Timer

Countdown to `endsAt` or stopwatch from `startedAt`. Raycast ticks the display every second — re-render only when the timer itself changes. Format `m:ss`, `h:mm:ss` from one hour.

| Prop | Type | Notes |
| --- | --- | --- |
| `title`* | `string` | What's being timed. |
| `isLoading`* | `boolean` | Shared. |
| `subtitle` | `string` | Supporting text. |
| `endsAt` | `Date` \| `number` | Countdown target; sticks at zero after. |
| `startedAt` | `Date` \| `number` | Stopwatch start (used when no `endsAt`). |
| `duration` | `number` (ms) | Countdown's full length → fills a progress bar as `endsAt` nears. |
| `pausedAt` | `Date` \| `number` | Freezes the display. Resume: clear it **and move `endsAt`/`startedAt` forward by the paused time**. |
| `color` | `Color.ColorLike` | Bar color (time color when no bar). |
| `actions` / children | | Empty state shows without `endsAt`/`startedAt`; keep a Start action there. |

## Empty state (`Widget.EmptyState`)

What the card shows when it has nothing to display. Props: `title`* · `subtitle`.

- Pass it as a child of every template **except** `Widget.Status`.
- **Render it unconditionally** — Raycast shows it only when the card is empty, never during first load.
- Reuse it for **signed-out and error states** by changing its text; don't switch templates. The card keeps its actions, so offer a sign-in or retry action.
- Without one, the card shows widget name + "Nothing here yet".

## Types

```typescript
type Widget.Text = string | { value: string; color?: Color.ColorLike };
type Widget.Accessory = { text?: Widget.Text; icon?: Image.ImageLike; tooltip?: string }; // at least one of text/icon
type Widget.Charts.Point = { time: Date | number /* ms epoch */; value: number | null }; // any input order; drawn in time order
```

Enums: `Widget.Gauges.Variant` = `Ring | Dial`; `Widget.List.Layout` = `Tiles | Rows` (string values accepted). Props types are exported per component: `Widget.List.Props`, `Widget.List.Item.Props`, `Widget.Charts.Item.Props`, `Widget.EmptyState.Props`, `Widget.Props` (shared).

## Sizes

Users choose size (⌘+/⌘−, or by dragging the gap between cards — widgets/getting-started.md); widgets can't choose or limit it. Units of a 12-unit row: 3 quarter · 4 third · 6 half · 8 two-thirds · 9 three-quarters · 12 full.

Items per page, quarter → full width:

| Template | 3 | 4 | 6 | 8 | 9 | 12 |
| --- | --- | --- | --- | --- | --- | --- |
| `Widget.Charts` | 1 | 1 | 2 | 2 | 3 | 4 |
| `Widget.Gauges` | 1 | 2 | 3 | 4 | 4 | 4 |
| `Widget.List` tiles | 1 | 1 | 2 | 2 | 3 | 4 |
| `Widget.List` rows | 3 | 3 | 6 | 6 | 9 | 9 |
| `Widget.Stats` | 1 | 1 | 2 | 3 | 3 | 4 |

Overflow pages with ⌘⇧↑/⌘⇧↓ (up to 4 pages). Narrow cards **drop** remaining items — most important first. Keep supporting text short.

## Limits & auto-fixes (warn in `npm run dev`, don't fail)

| Mistake | Behavior |
| --- | --- |
| >12 items/charts/gauges/stats | First 12 shown. |
| `NaN`/`Infinity` in points | Skipped, line joins around them (`null` = intentional gap). |
| >120 plain numbers | Last 120 drawn; timed points thinned across time (keeps low/high per stretch, no warning). |
| Points past `min`/`max` | Drawn at the edge. |
| `min >= max` or `start >= end` | Both ignored. |
| `start`/`end` with plain-number points | Ignored (timed points only). |
| `referenceLine` outside `min`/`max` | Omitted. |
| `fraction` <0 or >1 | Clamped. |
| Missing required prop, item actions without `id`, duplicate ids | **Render fails** → card's "Show Widget Error" action explains. |

## Sources

- https://developers.raycast.com/api-reference/widget.md (all props/limits/sizes above)
- https://developers.raycast.com/widgets/getting-started.md (widgets vs commands)
- Re-check live with `.md` fetch or `?ask=<q>&goal=<g>` when a prop looks off.
