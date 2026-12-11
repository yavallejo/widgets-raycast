# Teamwork My Tasks — Design

**Date:** 2026-12-11
**Status:** Approved (Option A — skill `teamwork-api` + routing in existing `raycast-widgets` agent)
**Extension:** `teamwork-tasks/` · **Widget:** `my-tasks` (Title: "My Tasks")

## Intent

Show, in Raycast Root Search, only the tasks assigned to me in Teamwork,
grouped Late → Today → Later, with the people responsible on each task.
Nothing else: no projects, no comments, no completion actions.

## Why this shape

- Raycast widgets render one fixed template; `Widget.List` (rows) is the
  list template. It has **no section headers**, so Late/Today/Later is
  encoded as: strict ordering (late first), a colored `subtitle` prefix
  per bucket (Late red, Today orange, Later secondary) plus the people,
  and a due-date accessory at line end.
- Card cap is 12 items. Ordering is strict — if more than 12 tasks are
  late, Today/Later items are not visible (accepted trade-off, pinned by
  test, reviewable later with quotas).
- One API call set per refresh: `GET /me.json` resolves my user id (no
  manual userId preference), then `GET /tasks.json` filtered by
  `responsiblePartyIds={me}`, `orderBy=duedate`, `include=users`,
  `includeTasksWithoutDueDates=true` (else no-date tasks may be dropped
  server-side; adopted from baseline evals, see `teamwork-api` skill).
  Bucketing is client-side over `dueDate` with local-date comparison —
  deterministic and unit-tested, independent of undocumented server
  grouping behavior (`fields[groups]` values exist in the docs but the
  global endpoint returning them is unverified).

## API decisions (verified against official Teamwork V3 OAS, 2026-12-11)

- **D1 Auth:** `Authorization: Basic base64({apiToken}:password)` per the
  official authentication guide. Token lives in a `password` preference.
  *(Live 401 check happens on first dev run with real prefs.)*
- **D2 Me:** `GET /projects/api/v3/me.json` → `{ person: { id, ... } }`.
  No userId preference needed. The two requests run sequentially inside
  the same `useCachedPromise` execute (well under the 30s widget budget).
- **D3 Task fields (response `view.TaskV205`):** `id`, `name`, `dueDate`
  (string date), `status`, `completedAt`/`completedOn`, `assigneeUserIds`,
  `assignees[]` relationships. People names come from
  `included.users[id] = { firstName, lastName, avatarUrl }` (view.User)
  when `include=users`. Sparse fieldsets keep the payload small:
  `fields[tasks]=id,name,dueDate,status,completedAt,assigneeUserIds` and
  `fields[users]=id,firstName,lastName,avatarUrl`.
- **D4 Pending only:** completed tasks are excluded client-side
  (`completedAt`/`completedOn` set, or `status` containing "complet") so
  the result is correct regardless of server defaults
  (`includeCompletedTasks` left unset). Subtasks assigned to me are kept —
  they are my tasks. Tasks without `dueDate` close the Later bucket;
  they are never dropped.
- **D5 Task URL:** the API exposes no URL field. Item action opens
  `https://{site}.teamwork.com/#tasks/{taskId}` (web-app hash route).
  *Unverified until first live run; one-line fix if wrong.*

## Preferences (manifest, widget-level)

| Name | Type | Required | Notes |
| --- | --- | --- | --- |
| `site` | textfield | yes | `foo` or `https://foo.teamwork.com` — normalized in code |
| `apiToken` | password | yes | Personal API key from Teamwork profile |

`interval: "15m"` (background refresh while hidden).

## States

- **Loading:** `useCachedPromise` `isLoading` passed through untouched.
- **Missing prefs:** unconditional `Widget.EmptyState` "Configure Teamwork"
  + action `openExtensionPreferences()` (actions only — never on load).
- **401:** same template/empty state, subtitle "Token rejected — check
  your API key in Preferences", same Configure action.
- **No pending tasks:** empty state "No pending tasks".
- **Error (network/other):** empty state with retry action.

## Non-goals

Completing/creating tasks from Raycast, project names, priorities,
comments, Teamwork Desk/Spaces, OAuth app registration, publishing to
the Store.

## Skill/agent structure (Option A)

- New skill `.opencode/skills/teamwork-api/`: `SKILL.md` spine +
  `references/auth.md`, `references/tasks-endpoint.md`,
  `references/grouping.md` + `evals/evals.md`. Written RED-GREEN per
  writing-skills: baseline subagent failures first, then minimal skill.
- Existing agent `.opencode/agents/raycast-widgets.md` gains one routing
  rule: data source = Teamwork → also load `teamwork-api`.

## Verification

`npm run lint` → `npm run build` → `npm run test` → `npm run dev`;
live card at widths 3 and 12; empty/error/no-prefs states; >12 tasks
cap with paging; open-task action reaches the task (validates D5);
real token accepted (validates D1).
