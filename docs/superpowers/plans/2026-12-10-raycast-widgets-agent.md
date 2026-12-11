# Raycast Widgets Agent + Skill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a ninja-level OpenCode agent (`raycast-widgets`) backed by a progressive-disclosure skill that packages the full Raycast Widget API knowledge, so any session in this project can create, review, and debug Raycast widgets correctly.

**Architecture:** Approach B from the approved design: an agent markdown file owns the workflow/persona (`.opencode/agents/raycast-widgets.md`), a directory skill owns the domain knowledge (`SKILL.md` spine + `references/`), and `AGENTS.md` gives project-level context. No product code; the artifacts are instruction files validated by structural checks and a live load test.

**Tech Stack:** OpenCode V2 agent/skill format (Markdown + YAML frontmatter), TypeScript/React knowledge targets (the docs the skill teaches), Raycast official docs as the live source of truth (`.md` pages + `?ask=&goal=` endpoint).

**Spec:** Design approved in conversation (2026-12-10): agent + skill, widgets-only scope, no Store publishing, MCP off by default, files in English, agent converses in Spanish.

## Global Constraints

- OpenCode V2 formats only: agent frontmatter = `description`, `mode`, (optional `model`, `permissions`, `color`, `steps`); no legacy fields (`tools`, `prompt`, `permission`, `maxSteps`). Skill = `.opencode/skills/<id>/SKILL.md`; ID is path-derived and case-sensitive.
- Skill ID and agent ID both exactly `raycast-widgets`.
- `SKILL.md` body under 200 lines; each `references/*.md` under 350 lines (progressive disclosure; concise is key).
- `description` fields: third person, state what it does AND when to use it, include trigger words ("Raycast widget", `Widget.List`, `@raycast/api`, `widgets`, Root Search card).
- All files in English. No pinned model on the agent (inherit). No restrictive permissions beyond the defaults. No `assets/` folder — code templates live in `patterns.md`.
- Not a git repository → no commit steps; each task ends with its verification checks passing.
- Every number/rule encoded in references must match the official docs exactly; when in doubt re-fetch `https://developers.raycast.com/api-reference/widget.md`, `/widgets/lifecycle.md`, `/information/manifest.md` (Markdown is available by appending `.md`).

## Review Focus

Failure modes no structural check catches; each gets a pin in the owning task:

1. **Skill never triggers** — description too generic. Pin: description contains ≥3 concrete trigger phrases a user would actually type.
2. **Stale/hallucinated API facts** — implementer writes from memory instead of the doc excerpts. Pin: every reference file ends with a "Sources" line naming the exact doc URLs.
3. **Wrong skill/agent ID** — nesting or casing mistake hides the artifact. Pin: `ls` output check showing `raycast-widgets/SKILL.md` and `agents/raycast-widgets.md` at the exact paths.
4. **Agent body overrides provider prompt unintentionally** — a giant prompt body hurts. Pin: agent body ≤ 120 lines, workflow-shaped, and explicitly instructs loading the `raycast-widgets` skill at start.
5. **Reference paths broken from SKILL.md** — skill says `references/widget-api.md` but file is elsewhere. Pin: grep every relative path mentioned in SKILL.md exists on disk.

---

### Task 1: Skill spine — `SKILL.md`

**Files:**
- Create: `.opencode/skills/raycast-widgets/SKILL.md`

**Interfaces:**
- Produces: skill ID `raycast-widgets` (loaded by the Task 4 agent and by any primary agent); reference-map section naming the five files Tasks 2–3 will create at `references/widget-api.md`, `references/lifecycle.md`, `references/manifest.md`, `references/patterns.md`, `references/checklist.md`. (`evals/` is maintainer-facing and intentionally not routed from the spine.)

- [ ] **Step 1: Write `SKILL.md`** with frontmatter `name: Raycast Widgets` and a third-person `description` (~2–3 lines) that says: builds, reviews, and debugs Raycast widgets (the Root Search cards declared in `widgets[]`), covering the seven `Widget.*` templates, lifecycle/loading rules, manifest fields, and `@raycast/api`/`@raycast/utils` patterns; use when the user mentions Raycast widget, `Widget.List`, widget card, Root Search widget, `widgets[]`, or asks to add a widget to a Raycast extension.
- [ ] **Step 2: Write the body** with exactly these sections (total < 200 lines):
  1. `## Operating rules` — 5 bullets: official docs win over this skill (fetch `.md` pages / `?ask=` endpoint when unsure); always `@raycast/utils` hooks, never hand-rolled `useEffect`+fetch; feedback/OAuth/`launchCommand(UserInitiated)` only inside actions; verify with `npm run lint` → `npm run build` → `npm run dev`; ask before adding runtime deps.
  2. `## Template decision` — one table: user intent → template. Small line chart(s) → `Widget.Charts`; 0–1 values as rings/dials → `Widget.Gauges`; short item list → `Widget.List`; what's playing → `Widget.Media`; a few numbers (+rings) → `Widget.Stats`; single status line → `Widget.Status`; countdown/stopwatch → `Widget.Timer`.
  3. `## Workflow` — 6 short steps: intake (data source, refresh need, sign-in?) → declare in manifest `widgets[]` → create `src/widgets/<name>.tsx` → pick template + data/actions → run dev server and test sizes/empty/error states → run checklist.
  4. `## Reference map` — table: file → read-when (mirrors the Produces list).
  5. `## Quick facts` — hard numbers only: max 12 items per card; max 120 chart points; fraction 0–1; sizes 3/4/6/8/9/12 units; interval min 10s; run timeout 30s; item `id` stable+unique when it has actions.
- [ ] **Step 3: Verify** — `test -f .opencode/skills/raycast-widgets/SKILL.md && wc -l .opencode/skills/raycast-widgets/SKILL.md` (< 200); `head -6` shows `name:` and third-person `description:`; `grep -c 'Widget\.' SKILL.md` ≥ 7 (all templates named).

### Task 2: API + lifecycle references

**Files:**
- Create: `.opencode/skills/raycast-widgets/references/widget-api.md`
- Create: `.opencode/skills/raycast-widgets/references/lifecycle.md`

**Interfaces:**
- Consumes: nothing (self-contained knowledge).
- Produces: section anchors referenced by Task 5 evals: `widget-api.md` must have one `## Widget.X` section per template plus `## Types`, `## Sizes`, `## Limits`; `lifecycle.md` must have `## Run model`, `## Loading`, `## Caching`, `## Refreshing`, `## Actions`, `## Signing in`, `## Errors`.

- [ ] **Step 1: Write `widget-api.md`** — distilled, table-first (no prose re-explaining React): shared props (`isLoading` required, `actions`; templates take no title/icon — those come from the manifest); for each of the 7 templates: purpose, required/optional props with exact names and types, layout enums (`Widget.Gauges.Variant` = `ring|dial`, `Widget.List.Layout` = `tiles|rows`), item rules (`id` stable+unique+no array index), and template-specific gotchas: Charts (`null` value breaks line vs NaN joins; `min`/`max`; `referenceLine`; `start`/`end` only with timed points; color rising/falling yourself), Gauges (`fraction` 0–1 → `0.62` for 62%; `dial` fits ~5 chars of value; `isStale` fades), List (rows: 3/6/9 items per page by width; tiles: 1–4), Media (`position`+`observedAt` sample model; Raycast advances progress; playback callbacks come after own actions; omit `media` when nothing playing), Stats (one item = big number; ring colors default red/green/blue/purple), Status (no EmptyState child; title/subtitle are the content), Timer (Raycast ticks; `duration` draws bar; `pausedAt` freezes; resume = clear + shift `endsAt`/`startedAt` by paused time; empty when no `endsAt`/`startedAt`); EmptyState rules (render unconditionally; reuse for signed-out/error; keep actions for retry); `Widget.Text`/`Widget.Accessory`/`Widget.Charts.Point` types; sizes table; items-per-page table; limits table (12 items, 120 points, min<max, start<end, referenceLine inside range, NaN fraction omitted); ends with `## Sources` listing the doc URLs.
- [ ] **Step 2: Write `lifecycle.md`** — the exact run model: fresh process per refresh (nothing survives in memory → `Cache`/`LocalStorage`/`useCachedPromise`); `environment.launchType` always `Background`, `commandName` = widget manifest name; triggers list (Raycast start, update/enable, add widget, card shown, interval while hidden, prefs change, dev save); first `isLoading={false}` render completes the run and the card is saved; Suspense counts as loading; 30s timeout → make `isLoading` false on errors too; `@raycast/utils` hooks pass `isLoading` through; visible-widget stays running (effects/timers/subscriptions work; cleanup functions; 5s grace period on hide); hidden + `interval` (min 10s, `s|m|h|d`) background-runs and backs off after repeated failures; card survives restart but without actions; actions allowed (`Action`, `OpenInBrowser`, `CopyToClipboard`, `Open`, `Submenu`) vs banned (`Push`, `SubmitForm`, `PickDate` → use `launchCommand`); ~30s action deadline; expired-action error; feedback/setup APIs only-in-action (`showToast`, `showHUD`, `confirmAlert`, `openExtensionPreferences`, `launchCommand(UserInitiated)`, interactive OAuth, Browser Extension pre-connect); `updateCommandMetadata` unavailable; OAuth: read/refresh stored tokens anytime, start authorization only from an action, render signed-out empty state + sign-in action; errors stop the widget → catch expected ones into empty state + retry action; ends with `## Sources`.
- [ ] **Step 3: Verify** — `wc -l` each < 350; `grep -c '^## Widget\.' widget-api.md` = 7; `grep -c '^## ' lifecycle.md` ≥ 7; both files contain a `## Sources` section.

### Task 3: Manifest, patterns, checklist references

**Files:**
- Create: `.opencode/skills/raycast-widgets/references/manifest.md`
- Create: `.opencode/skills/raycast-widgets/references/patterns.md`
- Create: `.opencode/skills/raycast-widgets/references/checklist.md`

**Interfaces:**
- Consumes: file names referenced by SKILL.md's reference map (Task 1).
- Produces: `checklist.md` with a `## Pre-delivery` checklist that Task 4's agent final verification step cites.

- [ ] **Step 1: Write `manifest.md`** — `widgets[]` fields exactly (`name` → `src/widgets/<name>.{tsx,ts,js,jsx}`; `title` Title Case; `description`; `icon` ≥512×512 PNG with `@dark` variant; `interval` `10s+` `s|m|h|d`; `preferences` inherit/override extension prefs); unsupported fields (`mode`, `subtitle`, `keywords`, `arguments`, `disabledByDefault`); one widget per card slot; annotated `package.json` example with one widget; preference types (`textfield`, `password`, `checkbox`, `dropdown`, `appPicker`, `file`, `directory`) and per-type extra props (`label`, `data`); extension-level properties that matter for widgets (`name`, `title`, `icon`, `platforms`, `categories`, `keywords`); file structure block (`src/widgets/`, `assets/`); ends with `## Sources`.
- [ ] **Step 2: Write `patterns.md`** — canonical TSX skeletons (each ≤ 45 lines, compilable, static-data-free): (a) cached-fetch List widget with `useFetch`/`useCachedPromise` + `interval` + empty state; (b) signed-out → sign-in action with `OAuth.PKCEClient` (from `@raycast/api`): `getTokens()` on load is allowed, `authorizationRequest`/`authorize`/token exchange/`setTokens` run only inside the Sign In action (per `widgets/lifecycle.md#signing-in`); (c) widget → full list via `launchCommand({ name, type: LaunchType.UserInitiated })`; (d) Media playback sample model (`position`, `observedAt`, `isPlaying`, update on play/pause/seek); (e) Timer with `LocalStorage`-persisted `endsAt` (Pomodoro pattern); (f) Stats/Gauges stale-reading pattern (`isStale` + `tooltip`). Note at top: React 19 + TypeScript strict; no DOM/CSS — these elements render to native UI.
- [ ] **Step 3: Write `checklist.md`** — `## Pre-delivery`: lint (`npm run lint`), build (`npm run build` catches types dev skips), dev + live test at quarter and full width; `isLoading` false on success AND failure; stable unique `id`s on actionable items; empty state present and reused for signed-out/error; primary action = most wanted; most important items first; longest useful interval; no banned actions/feedback-on-load; secrets in `password` prefs/OAuth. `## Common failures` table: symptom → cause (card stuck on previous → timeout/never-false isLoading; render fails → item actions without id / missing required prop; action toast "expired" → card changed; "cannot open feedback…" → feedback called outside action). Ends with `## Sources`.
- [ ] **Step 4: Verify** — `test -f` each; `wc -l` each < 350; `grep -rL '## Sources' .opencode/skills/raycast-widgets/references/` returns empty; every relative path named in SKILL.md resolves (`for f in $(grep -o 'references/[a-z-]*\.md' SKILL.md | sort -u); do test -f "$f" || echo MISSING $f; done`).

### Task 4: Agent + project context

**Files:**
- Create: `.opencode/agents/raycast-widgets.md`
- Create: `AGENTS.md`

**Interfaces:**
- Consumes: skill ID `raycast-widgets` (Task 1), `references/checklist.md` (Task 3).
- Produces: agent ID `raycast-widgets` (mode `all`), usable as primary (`/agent`) or subagent.

- [ ] **Step 1: Write the agent file** — frontmatter exactly: `description:` third-person, same triggers as the skill plus "create/review/debug a widget", `mode: all`. Body (≤ 120 lines) = system prompt: identity (senior Raycast widget engineer; widgets run background, fresh per refresh, Raycast owns layout); first action = load the `raycast-widgets` skill; the 5-step workflow (intake → template choice via SKILL.md table → manifest+file → implement with `@raycast/utils` hooks → verify lint/build/dev + checklist); operating rules (docs-first via `.md` pages and `https://developers.raycast.com/<page>.md?ask=<q>&goal=<g>`; `npx @raycast/api` guidance; never hand-roll fetch; no UI-claiming prose — templates only; when unsure check `raycast/extensions` on GitHub for prior art); answer in the user's language (Spanish default here).
- [ ] **Step 2: Write `AGENTS.md`** at repo root — project overview (this workspace builds Raycast widget extensions via the `raycast-widgets` agent/skill); stack (TypeScript strict, React 19 TSX, Node ≥ 22, `@raycast/api`, `@raycast/utils`); commands (`npm run dev|build|lint` = `ray develop|build -e dist|lint`, no global `ray` → `npx`); conventions (`src/widgets/<name>.tsx` mirrors manifest `widgets[].name`; icons 512×512 PNG `@dark` in `assets/`; no runtime deps without asking); links to skill references + official docs.
- [ ] **Step 3: Verify** — `test -f .opencode/agents/raycast-widgets.md AGENTS.md`; `grep -E '^(description|mode):' .opencode/agents/raycast-widgets.md` shows both; body `grep -c 'skill'` ≥ 1 (instructs skill load); body ≤ 120 lines.

### Task 5: Evals + end-to-end validation

**Files:**
- Create: `.opencode/skills/raycast-widgets/evals/evals.md`

**Interfaces:**
- Consumes: everything above.
- Produces: 3 documented scenarios to grade the agent after install.

- [ ] **Step 1: Write `evals/evals.md`** — scenario, prompt, expected-behavior bullets (3–5 each): (1) "create a Top Stories widget" → declares manifest entry, returns `Widget.List` rows layout, `useCachedPromise`/`useFetch`, empty state, `interval`, runs lint+build+dev; (2) "add OAuth to an existing issues widget" → sign-in only from an action, signed-out empty state reusing same template, token read/refresh allowed during run; (3) "my widget card is stuck and never updates" → diagnoses `isLoading` never false / 30s timeout / banned action usage / feedback-on-load, checks Show Widget Error, passes `isLoading` through from utils hooks.
- [ ] **Step 2: Live-load test the skill** — call OpenCode's `skill` tool with `id: raycast-widgets`; expect the SKILL.md body to load (config watch makes it available without restart). Expected: load succeeds; base directory is `.opencode/skills/raycast-widgets/`.
- [ ] **Step 3: Confirm agent registration** — check `~/.config/opencode/opencode.json` untouched (project-local only) and list project agents via the TUI command hint; if programmatically checkable, `opencode api get /api/config` and confirm `agents` includes `raycast-widgets`. If not programmatically visible, note it and have the user run `/agents` (expected: `raycast-widgets` listed, mode all).
- [ ] **Step 4: Smoke-test end-to-end** — spawn a `general` subagent with the scenario-1 prompt plus "first load the raycast-widgets skill via the skill tool, then plan (do not create files outside /private/var/folders/.../opencode temp dir)"; grade against expected behaviors; fix any doc gap the smoke test exposes in the skill files.
- [ ] **Step 5: Final verify** — `find .opencode/skills/raycast-widgets .opencode/agents AGENTS.md -type f | sort` shows exactly the 9 intended files; re-run Task 1 Step 3 and Task 3 Step 4 checks; report results.
