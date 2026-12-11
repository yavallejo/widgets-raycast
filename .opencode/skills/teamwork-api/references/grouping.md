# Grouping: Late / Today / Later

Pure logic, unit-tested in the extension (`src/lib/grouping.ts` in
`teamwork-tasks`). Rules below are the contract the tests pin.

## Bucket assignment

Compare **local calendar dates** (device timezone, via date
components — never UTC string slicing):

| Condition | Bucket |
| --- | --- |
| `dueDate` < today | **Late** |
| `dueDate` == today | **Today** |
| `dueDate` > today | **Later** |
| `dueDate` null/absent/unparseable | **Later** (tail) |

Parse dates defensively: `dueDate` is a string in the schema with no
documented format — accept ISO date (`2026-12-11`) and ISO datetime;
anything unparseable is treated like null (Later tail), never thrown.

## Pending filter (before bucketing)

Exclude a task when any holds:

- `completedAt` is a non-empty string, or `completedOn` is non-empty
- `status` (lowercased) contains `complet`

Keep subtasks (`parentTaskId` set) assigned to me — they are my tasks.
Keep tasks with no assignee names resolvable (people label is empty).

## Ordering + cap

1. Late (dueDate ascending — most overdue first)
2. Today (dueDate ascending)
3. Later (dated ascending, then no-date tasks last, stable by id)

Tie-break for equal dueDates within a bucket: `id` ascending
(deterministic; server `orderBy=duedate` order is not relied on).

Take the first **12** (`Widget.List` cap). **Strict order, no quotas**
by default: with >12 late tasks, Today/Later are simply not shown on
the card (paging ⌘⇧↑/↓ has nothing extra — the cap is ours). Add a
balancing quota only when the user explicitly asks for one, and label
it as a proposal in the PR/report. This strictness is a deliberate
trade-off, pinned by test — see spec Review Focus #1.

## People label

From `assigneeUserIds` resolved through `included.users`:

- 0 people → `""` (subtitle shows bucket only)
- 1 → `"Ana Ruiz"`
- ≥2 → `"Ana Ruiz +2"` (first by `assigneeUserIds` order, count of rest)

Full names untruncated in `tooltip`; the subtitle stays short because
narrow cards truncate from the title end.

## Rendering encoding (Widget.List rows)

No section headers exist in `Widget.List`. Per item:

- `title` = task `name`
- `subtitle` = colored text `{ value: "Late · Ana Ruiz +1", color }`
  (Late `Color.Red`, Today `Color.Orange`, Later default/secondary)
- accessory = short due label (`"Today"`, `"Dec 12"`, `"No date"`)
- `id` = `String(task.id)` (stable, unique — required for item actions)
- item action = open task in browser (`taskUrl` helper; pattern in
  tasks-endpoint.md, pending live verification)
- card action "Open Teamwork" = site root `https://{site}.teamwork.com/`
  (the overflow path: tasks hidden by the 12-cap are reachable there;
  a full-list companion command is out of scope for v1)
