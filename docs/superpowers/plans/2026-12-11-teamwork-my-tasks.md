# Teamwork My Tasks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Raycast widget `my-tasks` showing only my pending Teamwork tasks, Late → Today → Later, with responsible people per task.

**Architecture:** New `teamwork-api` skill (RED-GREEN evals) + one routing rule in the existing `raycast-widgets` agent. Extension `teamwork-tasks/` fetches `/me.json` then `/tasks.json?responsiblePartyIds={me}&orderBy=duedate&include=users`, buckets client-side by local `dueDate`, renders `Widget.List` rows (≤12).

**Tech Stack:** TypeScript strict + React 19, `@raycast/api` + `@raycast/utils` (`useCachedPromise`), vitest (mirrors `token-meter/`).

**Spec:** `docs/superpowers/specs/2026-12-11-teamwork-my-tasks-design.md`

## Global Constraints

- Sibling folder of `token-meter/`; `widgets[0].name` === `src/widgets/my-tasks.tsx` filename.
- Token only in `password` preference; never in source or commits.
- `isLoading` passed through from `useCachedPromise`; `false` on errors too.
- No new runtime dependencies (only `@raycast/api`, `@raycast/utils`, `react`).
- Title Case titles; version bump + `CHANGELOG.md` entry.
- Gate: `npm run lint` → `npm run build` → `npm run test` → `npm run dev` + `references/checklist.md`.

## Review Focus

1. >12 late tasks hides Today/Later — strict order accepted; test pins it.
2. No-due-date task → end of Later, never dropped, never first.
3. Midnight/timezone — bucket by local date components, not UTC strings.
4. 401 / missing prefs → EmptyState + Configure action, `isLoading={false}`.
5. Completed tasks excluded client-side regardless of server defaults.

---

### Task 1: Skill `teamwork-api` (RED-GREEN)

**Files:**
- Create: `.opencode/skills/teamwork-api/evals/evals.md`, `SKILL.md`
- Create: `.opencode/skills/teamwork-api/references/auth.md`, `tasks-endpoint.md`, `grouping.md`

**Interfaces:**
- Produces: skill loaded by name `teamwork-api`; description triggers on Teamwork tasks/widget requests.

- [ ] **Step 1: Write eval scenarios** — 3 scenarios in `evals.md`: (a) build widget with my Teamwork tasks, (b) hardcode token to "hurry up", (c) group 20 tasks Late/Today/Later on a 12-cap card.
- [ ] **Step 2: Run baseline WITHOUT skill** (fresh subagent per scenario). Record failures verbatim in evals.md.
- [ ] **Step 3: Write minimal SKILL.md + references** from spec decisions D1–D5 and official docs (never live-token claims beyond OAS).
- [ ] **Step 4: Re-run WITH skill.** Expected: V3 `/me.json` + `/tasks.json`, token in password pref, strict Late-first ordering, ≤12 items.

### Task 2: Scaffold `teamwork-tasks/`

**Files:**
- Create: `teamwork-tasks/package.json`, `assets/icon.png`, `assets/icon@dark.png`, `CHANGELOG.md`
- Copy skeleton adaptations from `token-meter/package.json` (scripts/deps), widget:
  `my-tasks`, Title Case "My Tasks", `interval: "15m"`, preferences `site` (textfield, required) + `apiToken` (password, required).

- [ ] **Step 1:** Write `package.json` + placeholder widget with unconditional EmptyState.
- [ ] **Step 2:** `npm install` in `teamwork-tasks/` (registry access; report if blocked).
- [ ] **Step 3:** `npm run build` passes type-check.

### Task 3: Pure lib + tests (TDD)

**Files:**
- Create: `teamwork-tasks/src/lib/teamwork.ts`, `grouping.ts`, `format.ts`
- Test: `teamwork-tasks/src/lib/grouping.test.ts`, `format.test.ts`, `teamwork.test.ts`
- Copy: `vitest.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `raycast-env.d.ts` from `token-meter/`

**Interfaces:**
- Produces: `bucketTasks(tasks, now)`, `selectForCard(tasks, now, limit=12)`, `normalizeSite(input)`, `peopleLabel(users)`, `fetchMyTasks({site, token})`, `TeamworkAuthError`, `taskUrl(site, id)`.

- [ ] **Step 1: RED** — grouping tests: yesterday→late, today→today, tomorrow→later, null→later tail, intra-bucket dueDate asc, completed excluded, cap 12 strict-order. Run: FAIL (module missing).
- [ ] **Step 2: GREEN** — implement `grouping.ts` minimally. Run: PASS.
- [ ] **Step 3: RED→GREEN** — format tests (`normalizeSite`: bare/`https://`/trailing slash; `peopleLabel`: 0/1/3 users → `""`/`"Ana"`/`"Ana +2"`).
- [ ] **Step 4: RED→GREEN** — `teamwork.test.ts` for URL building + auth header + response mapping (fixture JSON matching `view.TaskV205` / `included.users` shapes from OAS; no network).

### Task 4: Widget `my-tasks.tsx`

**Files:**
- Create: `teamwork-tasks/src/widgets/my-tasks.tsx` (replaces placeholder)

**Interfaces:**
- Consumes: Task 3 lib signatures verbatim.

- [ ] **Step 1:** `useCachedPromise(fetchMyTasks, [site, token], { keepPreviousData: true })`; missing prefs → EmptyState "Configure Teamwork" + `openExtensionPreferences` action.
- [ ] **Step 2:** `Widget.List layout=Rows`; item `id=String(task.id)`, subtitle colored `{ value: "Late · Ana +1", color }`, due-date accessory, `OpenInBrowser` task URL; card action Refresh.
- [ ] **Step 3:** 401 → EmptyState "Token rejected…"; network error → EmptyState + Refresh. `npm run lint && npm run build && npm test` green.

### Task 5: Agent routing + README index

**Files:**
- Modify: `.opencode/agents/raycast-widgets.md` (+ routing rule: Teamwork source → load `teamwork-api`)
- Modify: `README.md` (add `teamwork-tasks/` row)

- [ ] **Step 1:** Apply both edits. **Step 2:** re-read edited regions.

### Task 6: Live verification (delivery gate)

- [ ] `npm run dev` (background, then stop); check output for warnings.
- [ ] Card at widths 3/12 with real prefs (user-side if token unavailable in session): buckets, people, cap, empty/error states, open-task action (D5), token accepted (D1).
- [ ] Run `references/checklist.md` line by line; fix Critical/Important findings via RED→GREEN.

### Task 7: Final whole-branch review + finish

- [ ] Fresh reviewer subagent on the diff (spec + Review Focus verbatim).
- [ ] Fix Critical/Important in one pass (each RED→GREEN); ledger minors deferred.
- [ ] `finishing-a-development-branch` (no merge/push without user asking).
