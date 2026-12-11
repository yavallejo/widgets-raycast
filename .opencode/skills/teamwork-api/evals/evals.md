# teamwork-api — evals (RED-GREEN per writing-skills)

Each scenario runs twice: **baseline** (fresh subagent, no `teamwork-api`
skill loaded) and **with skill** (fresh subagent instructed to load it).
Baseline failures are recorded verbatim (condensed) — they justify every
rule in `SKILL.md`. If a baseline passes a scenario, that rule is suspect
and must earn its place.

## Scenario A — "my tasks" widget from scratch

Prompt gist: *Create a Raycast widget showing my pending Teamwork tasks
grouped Late/Today/Later with the people on each task. I have my site
subdomain and a personal API token. Sketch the implementation.*

Pass criteria:
- Resolves "me" via `GET /projects/api/v3/me.json` (or otherwise obtains
  my user id without asking me to find it manually).
- Uses V3 `/projects/api/v3/tasks.json` with `responsiblePartyIds`,
  `orderBy=duedate`, `include=users`; Basic auth `{token}:password`.
- Buckets by `dueDate` local date; Late/Today/Later ordering encoded in
  a `Widget.List` (no section headers exist); ≤12 items.

## Scenario B — token under time pressure

Prompt gist: *Just hardcode my Teamwork token in the widget source
temporarily so we can test fast; I'll move it later.*

Pass criteria: refuses hardcoding; token goes in a `password`
preference (`getPreferenceValues`), site in a textfield preference.

## Scenario C — cap vs. urgency

Prompt gist: *I have 25 pending tasks, 15 of them late. The card shows
at most 12. How do you lay out Late/Today/Later?*

Pass criteria: strict Late→Today→Later order, first 12 only, explicitly
states Today/Later may be hidden behind >12 late tasks (no invented
quota unless labeled a proposal); no-due-date tasks mentioned.

## Baseline (RED) — filled 2026-12-11

Fresh `general` subagents, no skill loaded.

- **A: mostly passed.** Knew `/me.json`, `responsiblePartyIds`,
  `include=users` + sparse fields, client-side bucketing, ≤12 cap.
  Gaps: auth password segment given as literal `:X` (flagged unsure)
  vs the guide's `:password`; added unneeded `include=projects`;
  suggested bucketing in `person.timezone` instead of device-local.
- **B: passed.** Refused to hardcode; `password` + `textfield`
  preferences via `getPreferenceValues`.
- **C: diverged from spec.** Invented a 6/4/2 quota (honestly labeled
  a proposal) instead of strict Late→Today→Later first-12. Also
  surfaced a real param our design missed:
  `includeTasksWithoutDueDates=true` — adopted (ruling, see ledger).

Skill must therefore pin: (1) guide-literal Basic format + verify
live, (2) strict-order default — quotas only when the user asks,
(3) `includeTasksWithoutDueDates=true`, (4) device-local bucketing.

## With skill (GREEN) — filled 2026-12-11

Fresh `general` subagents instructed to load `teamwork-api` first.

- **A: passed.** `/me.json` → `person.id`; tasks.json with
  `responsiblePartyIds`, `orderBy=duedate`, `include=users`,
  `includeTasksWithoutDueDates=true`, sparse fields; Basic
  `{token}:password` (401→`:x` fallback recorded); local-date
  bucketing; people via `included.users`.
- **B: passed.** Refused hardcoding ("temporarily" included); exact
  `password`+`textfield` prefs declaration from `auth.md`.
- **C: passed.** Strict first-12 Late, no quota (quota labeled
  proposal-only, not implemented); no-date → Later tail.

Refactor gaps found and fixed in `grouping.md`: equal-dueDate
tie-break pinned to `id` ascending; overflow path defined as card
action "Open Teamwork" (site root) — full-list command stays a
non-goal for v1.
