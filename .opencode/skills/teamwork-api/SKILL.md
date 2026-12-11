---
name: teamwork-api
description: Use when building or reviewing a Raycast widget/command that reads Teamwork.com data — "my tasks", pending/assigned tasks, Late/Today/Later grouping, responsiblePartyIds, Teamwork API token or site subdomain, /me.json, tasks.json. Covers V3 auth, the my-tasks endpoint pattern, and client-side due-date bucketing.
---

# Teamwork API (for Raycast widgets)

Reference skill for reading Teamwork.com from a Raycast widget. Pair it
with the `raycast-widgets` skill (templates, lifecycle, manifest) — this
skill owns only the Teamwork side. Official docs win:
https://apidocs.teamwork.com/ (guides + V3 OAS). Field shapes below were
verified against the official V3 OAS on 2026-12-11; live-response checks
(auth accepted, task URL) happen on the first dev run with real prefs.

## Core recipe (my pending tasks)

1. **Resolve me:** `GET https://{site}.teamwork.com/projects/api/v3/me.json`
   → `{ person: { id, ... } }`. Never ask the user to find their user id.
2. **Fetch my tasks (one call):**
   `GET /projects/api/v3/tasks.json` with
   `responsiblePartyIds={person.id}`, `orderBy=duedate&orderMode=asc`,
   `include=users`, `includeTasksWithoutDueDates=true`, `pageSize=50`,
   sparse fields (below). Bucketing is client-side — do **not** make
   three `taskFilter` calls (their start-date semantics differ from
   due-date bucketing).
3. **Filter pending client-side:** drop tasks with `completedAt`/
   `completedOn` set or `status` containing "complet". Keep subtasks
   assigned to me. Keep no-due-date tasks (tail of Later).
4. **Bucket by local date** (device timezone, date components only):
   due < today → Late; due == today → Today; due > today or null →
   Later. See `references/grouping.md`.
5. **Render strict order** Late → Today → Later, ≤12 items, intra-bucket
   dueDate ascending (nulls last). No quotas unless the user asks.
   `Widget.List` has no section headers — encode the bucket in a colored
   subtitle; people from `included.users`.

## Hard rules

- **Token only in a `password` preference** (`getPreferenceValues`),
  never in source, never hardcoded "temporarily". Site = `textfield`
  preference; accept `foo` or full URL, normalize to subdomain.
- **Auth:** `Authorization: Basic base64({apiToken}:password)` exactly
  as the official guide words it. (`:X` circulates in old examples —
  if the first live call 401s, try `:x` next and record which worked.)
  Bearer is OAuth-only; do not use it for a personal API token.
  Details: `references/auth.md`.
- **Never on load:** no toasts/HUDs during automatic runs — 401 and
  missing prefs render `Widget.EmptyState` with a Configure action.
- Don't invent fields: name=`name`, due=`dueDate`, people via
  `assigneeUserIds` + `included.users[id].firstName/lastName`. There is
  no task URL field in the API — web URL pattern is in
  `references/tasks-endpoint.md` (verify on first run).

## Reference map

| Read this | When |
| --- | --- |
| `references/auth.md` | Auth header, prefs declaration, 401 handling |
| `references/tasks-endpoint.md` | Endpoints, params, response shapes, paging, sparse fieldsets, task URL |
| `references/grouping.md` | Late/Today/Later rules, ordering, 12-cap, people labels |

## Sources

- https://apidocs.teamwork.com/guides/teamwork/authentication
- https://apidocs.teamwork.com/docs/teamwork/v3/tasks/get-projects-api-v3-tasks-json
- https://apidocs.teamwork.com/guides/teamwork/how-does-paging-work
- https://apidocs.teamwork.com/guides/teamwork/sparse-fieldsets
- V3 OAS: `https://apidocs.teamwork.com/api/oas/download?slug=teamwork&api_version=v3`
