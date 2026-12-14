# SDD ledger — plan: docs/superpowers/plans/2026-12-11-teamwork-my-tasks.md

Pre-flight interfaces:
- Task 3 lib signatures (`bucketTasks`, `selectForCard`, `normalizeSite`, `peopleLabel`, `fetchMyTasks`, `taskUrl`) -> Task 4 widget consumes verbatim. No conflict.
- Task 1 skill name `teamwork-api` -> Task 5 routing rule loads by that id. No conflict.
- Spec D1-D5 -> Task 3/4 types. Conflict found: plan assumed a live-token spike to resolve D1-D5; no credentials in session. Resolved by ruling below (official V3 OAS download instead); D1/D5 stay live-unverified until Task 6 first dev run.

Rulings:
- Branch `feat/teamwork-my-tasks` instead of main (executing-plans setup rule) — reversible, no push.
- D-spike via official OAS (`apidocs.teamwork.com/api/oas/download?slug=teamwork&api_version=v3`, 328 paths) instead of live token — evidence-backed field names; cost if wrong: D1 auth header or D5 URL corrected at Task 6 live gate, one-line fixes.
- D2: `GET /projects/api/v3/me.json` -> `{person:{id}}`; no `userId` preference (user only promised site+token) — cost if wrong: 401/404 at live gate, then add pref.
- D4: completed excluded client-side (`completedAt`/`completedOn` or status contains "complet"); subtasks assigned to me kept; no-dueDate closes Later — cost if wrong: user sees a completed/subtask item, filter tweak.
- Bucketing client-side by local date components (not fields[groups], not taskFilter calls) — deterministic + testable; cost: one page of tasks (pageSize=50, duedate asc) could theoretically miss a today task if >50 late tasks exist; accepted, noted in spec.

Task 1: complete (skill teamwork-api RED-GREEN: baseline A mostly-pass/B pass/C diverged-quota; GREEN 3/3 after skill; evals recorded in .opencode/skills/teamwork-api/evals/evals.md)
Task 1: Ruling: adopt includeTasksWithoutDueDates=true + tie-break id-asc for equal dueDates + card action "Open Teamwork" (site root) as overflow path — baseline surfaced the param, GREEN flagged the other two gaps — cost if wrong: extra no-date tasks appear in Later tail (desired), tie-break only reorders same-day tasks, overflow action opens site home (always valid URL).
Task 2: complete (scaffold teamwork-tasks/ mirando token-meter; npm install ok 284 pkgs; npm run build -> built successfully, entry src/widgets/my-tasks.tsx)
Task 3: complete (lib grouping/format/teamwork TDD RED module-missing -> GREEN; npm test 35/35 across 3 files; harness fix: vitest imports explicit like token-meter)
Task 4: complete (widget my-tasks.tsx Widget.List rows; lint clean after ray lint --fix Prettier; build ok; tests 35/35)
Task 5: complete (agent routing rule added after First-action paragraph; README tree+table rows added; regions re-read)
Task 5: Ruling: no per-task git commits (plan omitted commit steps; workspace agent rules say never push/merge) — work left on branch feat/teamwork-my-tasks for user review; cost if wrong: user commits themselves, nothing lost.
Task 6: complete (dev gate: ray develop compiled entry, zero warnings, process left running pid 20146 for user's live card test; quarter/full-width visual + real-token checks pending user first run — see Final I2 ruling)
Task 7: final review (fresh subagent, verdict ship-with-fixes, 0 Critical): Review Focus 1/2/3/5 correct, 4 correct cold-cache only.
Final: fixed I1 warm-cache error masking stale items — visibleCardItems test RED->GREEN, suite 37/37, lint+build green, dev hot-rebuild clean.
Final: fixed M1 (folded into I1 pass per reviewer rec) — Configure action now openCommandPreferences() (widget prefs) instead of openExtensionPreferences().
Final: Ruling: I2 (live gate: D1 auth literal + D5 task URL unverified without real token in session) — deferred to user's first dev run with prefs set; code needs no change unless it fails, then one-line fix in teamwork.ts/auth.md — cost if wrong: card shows honest 401 EmptyState or Open Task misses, user reports, fix + CHANGELOG.
Final: minor (deferred): M2 403/429 collapse into generic retry (skill auth.md promises distinct 403 surface) — fix: TeamworkForbiddenError + EmptyState text.
Final: minor (deferred): M3 no Z-suffix/midnight-boundary tests; invalid date components (2026-12-40) roll over instead of null in parseDueDate.
Final: minor (deferred): M4 page-1-only fetch (pageSize=50); >50 dated tasks makes no-date tail unreachable — negligible for 12-cap card.
Final: minor (deferred): M5 no fetch timeout in fetchJson (hung server burns 30s budget -> Raycast timeout card).
Final: minor (deferred): M6 skill grouping.md paging wording nit (Raycast does paginate supplied 12); peopleLabel count includes unnamed users (cosmetic).
Task 6: LIVE GATE COMPLETE (user-confirmed 2026-12-14): card renders Late/Today/Later with people on the custom-domain host; Open Task deep link /app/tasks/{id} verified working. D1 (auth fallback) and D5 (task URL) closed live. Supersedes the I2 deferral ruling above.
Final: dist/ + .rayext regenerated at v1.0.3; dev server stopped at user request for permanent Import Extension install (user UI step: Import Extension -> teamwork-tasks/dist, then re-enter site/token prefs in the imported copy — dev prefs do not transfer).
Final: ledger tracked in git at user request (scoped .gitignore negation for this file only).
