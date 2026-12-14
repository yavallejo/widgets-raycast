# Teamwork V3 tasks endpoint (my pending tasks)

Sources:
- https://apidocs.teamwork.com/docs/teamwork/v3/tasks/get-projects-api-v3-tasks-json
- https://apidocs.teamwork.com/guides/teamwork/how-does-paging-work
- https://apidocs.teamwork.com/guides/teamwork/sparse-fieldsets
- Official V3 OAS (verified 2026-12-11): schemas `me.Response2`,
  `view.UserMe`, `task.tasksResponseV205`, `view.TaskV205`, `view.User`.

## Endpoints

```
GET https://{site}.teamwork.com/projects/api/v3/me.json
→ { "person": { "id": 123, "firstName": "...", ... } }

GET https://{site}.teamwork.com/projects/api/v3/tasks.json
→ { "tasks": [TaskV205...], "included": { "users": { "123": User } }, "meta": {...} }
```

`/me/personaltasks.json` is a *different* resource (personal to-do
items, not project tasks) — do not use it for assigned project tasks.

## Request recipe

```
GET /projects/api/v3/tasks.json?
  responsiblePartyIds={meId}
  &orderBy=duedate&orderMode=asc
  &include=users
  &includeTasksWithoutDueDates=true
  &pageSize=50&page=1
  &fields[tasks]=id,name,dueDate,status,completedAt,completedOn,assigneeUserIds,parentTaskId
  &fields[users]=id,firstName,lastName,avatarUrl
```

- `responsiblePartyIds` — documented filter "filter by responsible
  party ids". (Converse `excludeAssignedToMe` also exists.)
- `includeTasksWithoutDueDates=true` — without it, no-due-date tasks
  may be dropped server-side; our Later bucket must include them.
- Leave `includeCompletedTasks` unset; completed are filtered
  client-side anyway (see grouping.md).
- `include=projects` is **not** needed (names of projects are out of
  scope) — it only bloats the payload.

## Response fields relied on

Task (`view.TaskV205`): `id` (int), `name`, `dueDate` (string date),
`status` (string, no documented enum — never match exact values beyond
a "complet" substring check), `completedAt`, `completedOn` (strings,
null/absent when pending), `assigneeUserIds` (int[]), `parentTaskId`.

People: `task.assignees`/`assigneeUsers` are relationships `{id,type}`
with **no names**. Names live in `included.users` (map id → `view.User`
with `firstName`, `lastName`, `avatarUrl`) — that's why `include=users`
is mandatory. Resolve each `assigneeUserIds` entry through that map;
skip ids with no entry (deleted users).

## Paging

`meta.page = { pageOffset, pageSize, count, hasMore }`. Default
`pageSize=50`, max 500 for most V3 endpoints. With `orderBy=duedate`
asc, page 1 holds the most overdue tasks, which is all a 12-item card
needs. Only follow `hasMore` if you must count beyond page 1 — and
never chain pages inside the widget's 30s budget without a cap.

## Sparse fieldsets

`fields[type]=a,b` restricts returned fields per type (V3 only).
Keep `id` in every field list or relationships/`included` maps break.

## Task web URL (observed live)

The API returns no URL field. The app path route used by
`teamwork-tasks`, observed live 2026-12-14 on a custom-domain
installation:

```
https://{apiHost}/app/tasks/{taskId}
```

(e.g. `https://desk.frontporchsolutions.com/app/tasks/49499477`).
This supersedes the earlier legacy `/#tasks/{taskId}` hash guess,
which was never verified. Keep the pattern in the one `taskUrl`
helper.
