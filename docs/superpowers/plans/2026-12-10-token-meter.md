# Token Meter Widget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Raycast extension `token-meter` whose single `Widget.Gauges` card shows remaining plan usage per AI account (claude-yan, claude-fps, opencode-go), with dollar figures where they exist and a per-account monthly-token HUD.

**Architecture:** Widget UI composes `GaugeSpec[]` from four independently-degrading readers behind `useCachedPromise`: macOS Keychain→`oauth/usage` (Claude windows/credits), local Claude JSONL logs (tokens/month), `opencode.db` via `sqlite3` CLI, and the OpenCode Zen console API (optional key). All pure logic lives in `src/lib/*` with TDD; the widget is thin.

**Tech Stack:** TypeScript strict, React 19 TSX, `@raycast/api` ^2, `@raycast/utils` ^2, Node ≥22 (global fetch, `node:crypto` createHash), Vitest (dev-only), macOS `security`/`sqlite3` CLIs. Platform: `"macOS"`.

**Spec:** `docs/superpowers/specs/2026-12-10-token-meter-design.md` — includes verified live data and 4 rulings; conflicts resolve against it.

## Global Constraints

- Follow every rule from the `raycast-widgets` skill (loaded in the executor's context; MCP `raycast-docs` for live checks): actions-only feedback, unconditional EmptyState, stable unique item `id`s, `isLoading` false on success AND failure, ≤12 items, longest useful interval, no banned actions.
- All artifacts in English (user directive); the chat is Spanish.
- Never print or store OAuth tokens in logs/errors; `credentials.ts` must scrub raw keychain JSON on error paths.
- Keychain service name = `Claude Code-credentials-` + first 8 hex chars of SHA-256 of the **absolute expanded config-dir path** (verified vectors: `/Users/yanvallejo/.claude-yan`→`be49f358`, `/Users/yanvallejo/.claude-fps`→`92259805`).
- `oauth/usage` request shape (verified live): `GET https://api.anthropic.com/api/oauth/usage`, headers `Authorization: Bearer <accessToken>` + `anthropic-beta: oauth-2025-04-20`; response windows `five_hour`/`seven_day` = `{utilization: 0-100, resets_at: ISO8601}`, plus `extra_usage`, `spend`, `limits[]`.
- Ruling 1: on 401/403 from oauth/usage → reader returns stale gauges with the hint "Open claude once to renew" — the widget NEVER calls the token-refresh endpoint.
- Preference names exactly: `claudeYanDir` (textfield, default `~/.claude-yan`), `claudeFpsDir` (default `~/.claude-fps`), `opencodeConsoleKey` (password, required:false), `showYan`/`showFps`/`showOpenCode` (checkboxes, default true). Expand `~`/`$HOME` in code (`expandTilde`, tested).
- Extension lives at `token-meter/` (subdirectory of this workspace). Work on branch `feat/token-meter`.
- Every `lib/*.ts` module is created test-first (Vitest); widget tasks verify via `npm run lint` + `npm run build`. No runtime npm deps beyond `@raycast/api`, `@raycast/utils`, `react`.

## Review Focus

1. A background interval run must never need interactive approval → Keychain denial surfaces as stale gauges + a retry action, never a thrown crash (pinned in Task 3 tests).
2. Partial failures (one account down) must not blank the card → `allSettled` degradation rules pinned in Task 7's composition tests.
3. Clock math (reset times, month boundaries) is timezone-sensitive → pinned with fixed timestamps in Tasks 2/5/6.
4. Log parsers must skip malformed lines, not crash → fixtures include junk lines (Task 6).
5. Zen API is undocumented → the normalizer must ignore unknown fields and be pinned to a captured fixture only if a live key exists at build time; otherwise stub mode (spec §Rulings 4).

---

### Task 1: Extension scaffold

**Files:**
- Create: `token-meter/package.json`, `token-meter/tsconfig.json`, `token-meter/eslint.config.mjs`, `token-meter/vitest.config.ts`, `token-meter/CHANGELOG.md`, `token-meter/assets/meter.png`(+`@dark`)
- Create: `token-meter/src/widgets/token-meter.tsx` (temporary static `Widget.Status`)

**Interfaces:**
- Produces: installable npm package; `npm run dev|build|lint|test` scripts; manifest `widgets[0].name = "token-meter"` ↔ `src/widgets/token-meter.tsx`; the 5 preference entries per Global Constraints.

- [x] **Step 1:** Branch: `git checkout -b feat/token-meter`.
- [x] **Step 2:** `package.json` per the manifest schema (deps `@raycast/api ^2`, `@raycast/utils ^2`, `react ^19`; devDeps `@raycast/eslint-config`, `eslint ^9`, `typescript`, `vitest`, `@types/*`; scripts `ray develop`/`ray build -e dist`/`ray lint`/`vitest run --passWithNoTests`).
- [x] **Step 3:** tsconfig (strict, jsx react-jsx, bundler resolution), flat eslint config spreading `@raycast/eslint-config`, vitest config (`src/**/*.test.ts`), static `Widget.Status` stub, 512×512 placeholder icons.
- [x] **Step 4:** `npm install && npm run build && npm test` → exit 0. (NOTE: lint additionally requires a valid Raycast Store `author` handle — pending user input; ledger records this as an open gate.)
- [x] **Step 5:** Commit.

### Task 2: `lib/model.ts` — shared types + pure formatters

**Files:** `src/lib/model.ts` + `model.test.ts` (vitest).

**Interfaces:**
- Produces: `GaugeSpec {id,title,value,fraction?,color?,subtitle?,tooltip?,isStale?,actions?}`, `GaugeAction`; `formatTokens(n)` ("12.4M"/"984K"/"420", drops `.0`), `formatReset(iso, now, tz?)` (localized h:mm, null when absent), `severityFor(utilPct)` ("red" ≥90, "orange" ≥60, "green"), `pctLeft(utilPct)` (clamped, rounded), `expandTilde(path, home)`.

- [x] **Step 1 RED:** tests pin: `formatTokens(12_400_000)==="12.4M"`, `(984_000)==="984K"`, `(420)==="420"`, `(12_000_000)==="12M"`; `severityFor(95)==="red"`, `(72)==="orange"`, `(39)==="green"`; `pctLeft(39)===61`, clamps 130→0/-5→100; `formatReset("2026-12-12T01:00:00Z", …, "UTC")` contains "1:00", null passthrough; `expandTilde("~/.claude-yan","/Users/yan")==="/Users/yan/.claude-yan"`. Ran `vitest run` → FAIL "Cannot find module './model'".
- [x] **Step 2 GREEN:** implemented exactly; 13/13 pass.
- [x] **Step 3:** Commit.

### Task 3: `lib/credentials.ts` — keychain reader (pure + CLI)

**Files:** `src/lib/credentials.ts` + `credentials.test.ts` (tests already written — RED pending implementation).

**Interfaces:**
- Consumes: `expandTilde` (Task 2).
- Produces: `keychainServiceFor(configDirAbs): string`; `parseClaudeCredentials(json): {accessToken, expiresAtMs?}` (throws a scrubbed error mentioning "Keychain" and never echoing the input); `KeychainAccessError` (hint "Open claude once to renew"); `readClaudeToken(configDirAbs, deps?): Promise<string>` via `execFile("security", ["find-generic-password","-s",svc,"-w"])`, injecting deps for tests.

- [x] **Step 1 RED:** `keychainServiceFor("/Users/yanvallejo/.claude-yan")==="Claude Code-credentials-be49f358"` and the fps vector; parse from `claudeAiOauth.accessToken`; flat `{accessToken}` shape; malformed/missing → error message must NOT contain the raw fixture ("SUPERTOKEN" scrub assertion). Ran → FAIL (module missing).
- [ ] **Step 2 GREEN:** implement; sha256 via `node:crypto createHash` (ledger ruling — not `crypto.hash`).
- [ ] **Step 3 LIVE smoke:** read the REAL yan entry via `security`, print ONLY token length (`"token chars: N"`, expect >50). If macOS prompts, note the ACL behavior for Task 8.
- [ ] **Step 4:** Commit `feat(credentials): keychain reader with verified hash-suffix`.

### Task 4: `lib/claudeUsage.ts` — oauth/usage fetch + normalize

**Files:** `src/lib/claudeUsage.ts` + `claudeUsage.test.ts`; fixtures `src/fixtures/claudeUsage.json` (fps-like, credits enabled) and `claudeUsageDisabled.json` (yan-like) — already written, sanitized from live captures.

**Interfaces:**
- Consumes: `GaugeSpec`, `severityFor`, `pctLeft`, `formatReset` (Task 2); Ruling 1 error policy.
- Produces: `fetchClaudeUsage(token, opts?{timeoutMs,fetchFn}): Promise<ClaudeUsage>` (`UsageAuthError` on 401/403 with the Ruling-1 hint; `UsageUnavailable` on 429/5xx/network); `toGauges(usage, accountId, now): GaugeSpec[]` → weekly FIRST then 5h (`id "<acct>-weekly"`/`"<acct>-5h"`, value `"61%"`, fraction = util/100, subtitle "resets <h:mm>" via formatReset, color by severity), plus conditional credits gauge (`id "<acct>-credits"`) only when `extra_usage.is_enabled`, USD used/limit in value/subtitle, fraction used/limit.

- [ ] **Step 1 RED:** fixture tests: `toGauges(disabledFix,"yan",NOW)` → `[0].title==="yan · weekly"`, `[0].value==="61%"`, `[0].fraction===0.39`, ids `yan-weekly`/`yan-5h`; `five_hour.utilization=0, resets_at=null` → value `"100%"`, subtitle `"no active window"`; credits gauge absent for disabled fixture, present for enabled (`"fps · credits"`, fraction 0.25); 401 stub fetchFn → rejects UsageAuthError containing "renew"; 429 → UsageUnavailable. Run → FAIL.
- [ ] **Step 2 GREEN** — fetch with `AbortSignal.timeout(15000)` default.
- [ ] **Step 3 LIVE:** real token → assert `seven_day.utilization` is a number 0–100, print "LIVE OK".
- [ ] **Step 4:** Commit.

### Task 5: `lib/opencodeLocal.ts` + `lib/opencodeZen.ts`

**Files:** both modules + their vitest tests.

**Interfaces:**
- Consumes: `formatTokens`, `GaugeSpec` (Task 2).
- Produces: `readOpenCodeMonth(dbPath, now, deps?{execFile}): Promise<{inputTokens, outputTokens, costUsd}>` — sqlite3 CLI selecting `json_extract(data,'$.tokens.input'), json_extract(data,'$.tokens.output'), cost` for `time_created >= <month start ms>`, summed in JS; `NoDbError` when the file is missing. `zenGauge(key, now, opts?{fetchFn}): Promise<GaugeSpec|null>` — GET `https://opencode.ai/zen/go/v1/usage`, null without key; 401 → stale gauge with subtitle "API key expired — update Preferences"; unknown response shapes must not throw (field-tolerant).

- [ ] **Step 1 RED (local):** temp sqlite3 DB (created in-test via the CLI) with known rows, one outside the month window → sums exclude it; missing file → NoDbError. Run → FAIL.
- [ ] **Step 2 GREEN (local);** LIVE sanity on the real DB printing totals ("LIVE OK").
- [ ] **Step 3 RED (zen):** stub fixtures: 200 with windows (live-captured if the user created the key; else defensive minimal), 401 → stale gauge, empty key → null. Run → FAIL.
- [ ] **Step 4 GREEN (zen).** Commit `feat(opencode): month sqlite + zen gauge`.

### Task 6: `lib/claudeLocal.ts` — monthly tokens from Claude JSONL logs

**Files:** `src/lib/claudeLocal.ts` + test + fixture dir `src/fixtures/claudeProjects/` (two `.jsonl` files: valid entries incl. one previous-month row and one junk line).

**Interfaces:**
- Produces: `readClaudeMonth(configDirAbs, now, deps?{fs}): Promise<{inputTokens, cacheReadTokens, cacheWriteTokens, outputTokens, total}>` — walk `<configDir>/projects/**/*.jsonl` (depth ≤3), parse assistant entries with `timestamp` in the current month, sum `message.usage.{input_tokens,cache_read_input_tokens,cache_creation_input_tokens,output_tokens}`; skip malformed lines silently.

- [ ] **Step 1 RED:** fixture totals pinned (e.g. input 100, cacheRead 3000, cacheWrite 500, output 250; previous-month row excluded; junk line ignored). Run → FAIL.
- [ ] **Step 2 GREEN** → PASS. LIVE sanity on real `~/.claude-yan/projects` printing totals.
- [ ] **Step 3:** Commit `feat(claudeLocal): month tokens from jsonl logs`.

### Task 7: Widget UI `src/widgets/token-meter.tsx`

**Files:** Modify `src/widgets/token-meter.tsx`; Create `src/lib/compose.ts` + `compose.test.ts`.

**Interfaces:**
- Consumes: all `lib/*` APIs, `GaugeSpec[]`.
- Produces: `composeGauges(readings: SettledResults, prefs: Prefs, now: Date): GaugeSpec[]` — pinned order yan-weekly, yan-5h, fps-weekly, fps-5h, fps-credits?, opencode?; auth/keychain failures → stale gauges (never crash); toggles honored; all-failed → `[]`. The component: `useCachedPromise(gatherAll, { keepPreviousData: true })`, items mapped to `Widget.Gauges.Item` (stable ids from GaugeSpec.id, actions → ActionPanel.OpenInBrowser/CopyToClipboard), card actions `Refresh Now` (revalidate) + `Local details` (showHUD INSIDE the action, claudeLocal + opencodeLocal totals), unconditional `Widget.EmptyState` "No data yet", `isLoading` from the hook.

- [ ] **Step 1 RED (compose):** fixtures: happy×3 → 5-6 items pinned order; yan 401 + others ok → yan stale, others normal, no throw; keychain denied + zen no key → 3 items + local opencode; all rejected → `[]`. Run → FAIL.
- [ ] **Step 2 GREEN (compose.ts)** — widget imports it.
- [ ] **Step 3:** Component per interfaces (<160 lines); `npm run lint && npm run build` → exit 0 (lint gated on the author-handle fix).
- [ ] **Step 4:** Commit `feat(widget): gauge card with per-account degradation`.

### Task 8: Onboarding + live verification in Raycast

**Files:** assets already present; doc/spec edits only if live behavior forces a ruling change (ledger).

- [ ] **Step 1:** `npm run dev`; the user adds "Token Meter" in Manage Widgets → approves the two macOS Keychain prompts ("Always Allow"). Expect: card renders 4+ gauges.
- [ ] **Step 2:** Verify vs reality: yan weekly % ≈ claude.ai settings; quarter width shows only the first (weekly) gauge; details HUD works; bad `opencodeConsoleKey` → opencode item degrades without crashing the card; offline → `isStale` fades.
- [ ] **Step 3:** Run `references/checklist.md` (raycast-widgets skill) line by line; record in ledger; fix misses via RED→GREEN where testable.
- [ ] **Step 4:** Commit `chore(token-meter): live verification pass`.

## Open gates (from execution)

- `author` must be an existing Raycast Store handle (404 on `yanvallejo`) — user to provide; until then `npm run lint` stays red (build/test green).
- OpenCode Console API key: user creating now; Task 5's zen fixture captured live once available, else stub mode per spec Ruling 4.
