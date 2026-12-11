# Token Meter Widget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Raycast extension `token-meter` whose single `Widget.Gauges` card shows remaining plan usage per AI account (claude-yan, claude-fps, opencode-go), with dollar figures where they exist and a per-account monthly-token HUD.

**Architecture:** Widget UI composes `GaugeSpec[]` from four independently-degrading readers behind `useCachedPromise`: macOS Keychain→`oauth/usage` (Claude windows/credits), local Claude JSONL logs (tokens/month), `opencode.db` via `sqlite3` CLI, and the OpenCode Zen console API (optional key). All pure logic lives in `src/lib/*` with TDD; the widget is thin.

**Tech Stack:** TypeScript strict, React 19 TSX, `@raycast/api` ^2, `@raycast/utils` ^2, Node ≥22 (global fetch, `crypto.hash`), Vitest (dev-only), macOS `security`/`sqlite3` CLIs. Platform: `"macOS"`.

**Spec:** `docs/superpowers/specs/2026-12-10-token-meter-design.md` — includes verified live data and 4 Rulings; conflicts resolve against it.

## Global Constraints

- Follow every rule from the `raycast-widgets` skill (already loaded in the executor's context; MCP `raycast-docs` for live checks): actions-only feedback, unconditional EmptyState, stable unique item `id`s, `isLoading` false on success AND failure, ≤12 items, longest useful interval, no banned actions.
- Never print or store OAuth tokens in logs/errors; `credentials.ts` must scrub the raw keychain JSON on error paths.
- Keychain service name = `Claude Code-credentials-` + first 8 hex chars of SHA-256 of the **absolute expanded config-dir path** (verified vectors: `/Users/yanvallejo/.claude-yan`→`be49f358`, `/Users/yanvallejo/.claude-fps`→`92259805`).
- `oauth/usage` request shape (verified live): `GET https://api.anthropic.com/api/oauth/usage`, headers `Authorization: Bearer <accessToken>` + `anthropic-beta: oauth-2025-04-20`; response windows `five_hour`/`seven_day` = `{utilization: 0-100, resets_at: ISO8601}`, plus `extra_usage`, `spend`, `limits[]`.
- Ruling 1: on 401/403 from oauth/usage → reader returns `stale:true` with hint "Abre claude un momento para renovar" — widget NEVER calls the token-refresh endpoint.
- Preferences names exactly: `claudeYanDir` (textfield, default `~/.claude-yan`), `claudeFpsDir` (default `~/.claude-fps`), `opencodeConsoleKey` (password, required:false), `showYan`/`showFps`/`showOpenCode` (checkboxes, default true). Expand `~`/`$HOME` in paths in code (`expandTilde` helper, tested).
- Extension lives at `token-meter/` (subdirectory of this workspace). Work on branch `feat/token-meter`.
- Every `lib/*.ts` module is created test-first (Vitest); the widget task verifies via `npm run lint` + `npm run build`. Vitest chosen as dev-only runner — no runtime npm deps beyond `@raycast/api`, `@raycast/utils`, `react`.

## Review Focus

1. A background interval run must never need interactive approval → Keychain denial surfaces as `stale` gauge + retry action, never a thrown crash (pinned in Task 3 tests).
2. Partial failures (one account down) must not blank the card → `allSettled` degradation rules pinned in Task 7's composition test.
3. Clock math (reset times, month boundaries) is timezone-sensitive → pinned with fixed timestamps in Tasks 2/5/6.
4. Log parsers must skip malformed lines, not crash → fixture includes junk lines (Task 6).
5. Zen API is undocumented → normalizer must ignore unknown fields and be pinned to a captured fixture only if a live key exists at build time; else stub mode (Task 5 ruling in spec §Rulings 4).

---

### Task 1: Extension scaffold

**Files:**
- Create: `token-meter/package.json`, `token-meter/tsconfig.json`, `token-meter/.eslintrc.cjs`, `token-meter/vitest.config.ts`
- Create: `token-meter/src/widgets/token-meter.tsx` (temporary static `Widget.Status`), `token-meter/CHANGELOG.md`

**Interfaces:**
- Produces: installable npm package; `npm run dev|build|lint|test` scripts; manifest `widgets[0].name = "token-meter"` ↔ `src/widgets/token-meter.tsx`; preference entries per Global Constraints.

- [ ] **Step 1:** Branch: `git checkout -b feat/token-meter`.
- [ ] **Step 2:** Write `package.json`: name `token-meter`, title `Token Meter`, `platforms:["macOS"]`, `categories:["Developer Tools"]`, `icon` `meter.png` placeholder note, `commands: []` (widget only… keep one no-view `details` command? NO — widgets can't push views; HUD suffices), `widgets:[{name:"token-meter",title:"Token Meter",description:"Plan usage across your AI accounts",interval:"10m",preferences:[…5 prefs per constraints]}]`, scripts `dev: ray develop`, `build: ray build -e dist`, `lint: ray lint`, `test: vitest run`, deps `@raycast/api ^2`, `@raycast/utils ^2`, `react ^19`, devDeps `@raycast/eslint-config`, `typescript`, `vitest`, `@types/react`.
- [ ] **Step 3:** Write tsconfig (strict, jsx react-jsx, esnext/module nodenext-compatible as ray templates), eslint flat `.eslintrc.cjs` extending `@raycast`, minimal vitest config (include `src/**/*.test.ts`), static widget `Widget.Status isLoading={false} title="Token Meter" subtitle="scaffold"`.
- [ ] **Step 4:** `cd token-meter && npm install && npm run lint && npm run build && npm test` — expect all exit 0 (vitest: "No test files found" is acceptable here if run exits 0 with `--passWithNoTests`).
- [ ] **Step 5:** Commit `feat: scaffold token-meter extension`.

### Task 2: `lib/model.ts` — shared types + pure formatters

**Files:**
- Create: `token-meter/src/lib/model.ts`, `token-meter/src/lib/model.test.ts`
- Test: vitest

**Interfaces:**
- Produces: types `GaugeSpec {id,title,value,fraction?,color?,subtitle?,tooltip?,isStale?,actions: GaugeAction[]}`, `GaugeAction {kind:"open"|"copy"|"hud",…}`; fns `formatTokens(n:number):string` ("12.4M"/"984K"), `formatReset(iso:string, now:Date, tz:string):string` ("1:00pm"), `severityFor(utilPct:number): Color token name`, `pctLeft(utilPct):number`, `expandTilde(p, home):string`.

- [ ] **Step 1 RED:** `model.test.ts` — assert: `formatTokens(12_400_000)==="12.4M"`, `formatTokens(984_000)==="984K"`, `formatTokens(420)==="420"`; `severityFor(95)==="red"`, `(72)==="orange"`, `(39)==="green"`; `pctLeft(39)===61`; `formatReset("2026-12-12T01:00:00Z", new Date("2026-12-11T00:00:00Z"),"UTC")` contains `"1:00"`; `expandTilde("~/.claude-yan","/Users/yan")` === `"/Users/yan/.claude-yan"`. Run `npm test` → FAIL (module missing).
- [ ] **Step 2 GREEN:** implement exactly those semantics. Run → PASS.
- [ ] **Step 3:** Commit `feat(model): tipos y formatters`.

### Task 3: `lib/credentials.ts` — keychain reader (pure + CLI)

**Files:**
- Create: `token-meter/src/lib/credentials.ts`, `token-meter/src/lib/credentials.test.ts`
- Test: vitest

**Interfaces:**
- Consumes: `expandTilde` (Task 2).
- Produces: `keychainServiceFor(configDirAbs: string): string`; `parseClaudeCredentials(json: string): {accessToken:string, expiresAtMs?:number}` (throws scrubbed error if no token); `readClaudeToken(configDirAbs, deps?): Promise<string>` using `execFile("security", ["find-generic-password","-s",svc,"-w"])`; on non-zero exit (denied/missing) → throw `KeychainAccessError` carrying the hint string (no stderr secrets).

- [ ] **Step 1 RED:** tests assert `keychainServiceFor("/Users/yanvallejo/.claude-yan")==="Claude Code-credentials-be49f358"`, `…/92259805` for fps; `parseClaudeCredentials(fixture)` returns token from `claudeAiOauth.accessToken`; malformed JSON → error message contains ONLY "Keychain" (test asserts it does NOT contain the raw fixture string); `KeychainAccessError` message === "Abre claude un momento para renovar". Run → FAIL.
- [ ] **Step 2 GREEN** — implement; sha256 via `crypto.hash("sha256", path)`.
- [ ] **Step 3:** Smoke against the REAL keychain (manual, output only the token length): `node -e '…'` calling `readClaudeToken("/Users/yanvallejo/.claude-yan")` via tsx/vitest `it.skipIf(!process.env.LIVE)`. Expect length > 50, printed as `"token chars: N"`.
- [ ] **Step 4:** Commit `feat(credentials): lectura keychain con hash-suffix verificado`.

### Task 4: `lib/claudeUsage.ts` — oauth/usage fetch + normalize

**Files:**
- Create: `token-meter/src/lib/claudeUsage.ts`, `token-meter/src/lib/claudeUsage.test.ts`, `token-meter/src/fixtures/claudeUsage.json` (sanitized live capture: real field shapes for `five_hour`, `seven_day`, `extra_usage`, `spend`; ids redacted)
- Test: vitest

**Interfaces:**
- Consumes: fetch (injected `fetchFn` for tests), Ruling 1 error policy.
- Produces: `fetchClaudeUsage(token, opts?{timeoutMs,fetchFn}): Promise<ClaudeUsage>` (throws `UsageAuthError` on 401/403 per Ruling 1; `UsageUnavailable` on 429/5xx/network); `toGauges(usage, accountId, now): GaugeSpec[]` → two gauges (weekly first) using `severityFor`, `pctLeft`, `formatReset`, plus conditional credits gauge from `extra_usage.is_enabled` with USD `spend` info in subtitle/tooltip and `fraction = used/limit`.

- [ ] **Step 1 RED:** fixture-driven tests: `toGauges(fix,"yan",NOW)` → `[0].title==="yan · semanal"`, `[0].value==="61%"`, `[0].fraction===0.39`, `[0].isStale===false`, `[0].id==="yan-weekly"`; `five_hour` with `utilization 0` and null resets_at → value `"100%"`, subtitle `"—" or "activo"` (choose one, pin it); credits gauge present only when `is_enabled` (fps fixture has it, yan fixture disabled→absent); 401 stub fetchFn → rejects `UsageAuthError` with the hint text. Run → FAIL.
- [ ] **Step 2 GREEN** — implement fetch with `AbortSignal.timeout(15000)` default.
- [ ] **Step 3:** LIVE integration (guarded): call real endpoint with real token for yan → assert `seven_day.utilization` is a number 0–100. Prints `LIVE OK`.
- [ ] **Step 4:** Commit `feat(claudeUsage): fetch + gauges desde fixture real`.

### Task 5: `lib/opencodeLocal.ts` + `lib/opencodeZen.ts`

**Files:**
- Create: `token-meter/src/lib/opencodeLocal.ts`, `token-meter/src/lib/opencodeLocal.test.ts`
- Create: `token-meter/src/lib/opencodeZen.ts`, `token-meter/src/lib/opencodeZen.test.ts`
- Test: vitest

**Interfaces:**
- Consumes: `formatTokens`, `GaugeSpec`.
- Produces: `readOpenCodeMonth(dbPath, now, deps?{execFile}): Promise<{inputTokens:number, outputTokens:number, costUsd:number}>` — SQL one-liner via sqlite3 CLI: `SELECT json_extract(data,'$.tokens.input'), json_extract(data,'$.tokens.output'), cost FROM message WHERE time_created >= <ms month start>` summed (do sums in JS to avoid sqlite JSON edge cases; DB path comes from `$HOME/.local/share/opencode/opencode.db` expanded); throws `NoDbError` if missing. `zenGauge(key, opts?{fetchFn}): Promise<GaugeSpec>` — GET `https://opencode.ai/zen/go/v1/usage` (+ tolerate unknown shapes; on 401 → stale gauge "necesita API key nueva"); returns null → widget omits item if no key configured.

- [ ] **Step 1 RED (local):** create temp sqlite3 DB with 3 known messages (input 1000+2000+0, output 10+20+30, one outside month window) → sums exclude out-of-window row; missing file → `NoDbError`. Run → FAIL.
- [ ] **Step 2 GREEN (local)** → PASS. Also live-sanity: run `readOpenCodeMonth` against the real DB printing totals (LIVE OK).
- [ ] **Step 3 RED (zen):** stub fetch fixtures: 200 `{...windows}` (shape captured live if user created key by now; else minimal `{five_hour:{...}}`-style defensive test asserting unknown-payload tolerance), 401 → gauge `isStale` true + subtitle includes "API key"; no key → `zenGauge` returns `null`. Run → FAIL.
- [ ] **Step 4 GREEN (zen)** → PASS. Commit `feat(opencode): sqlite mes + zen gauge`.

### Task 6: `lib/claudeLocal.ts` — monthly tokens from Claude JSONL logs

**Files:**
- Create: `token-meter/src/lib/claudeLocal.ts`, `token-meter/src/lib/claudeLocal.test.ts`, fixture `token-meter/src/fixtures/claudeProjects/` (two .jsonl files, incl. one malformed line and one entry from last month)
- Test: vitest

**Interfaces:**
- Produces: `readClaudeMonth(configDirAbs, now): Promise<{inputTokens, cacheReadTokens, cacheWriteTokens, outputTokens, total}>` — walk `<configDir>/projects/**/*.jsonl` (depth-capped), parse assistant messages with `timestamp` in current month, sum `message.usage.{input_tokens, cache_read_input_tokens, cache_creation_input_tokens, output_tokens}`; skip malformed lines silently.

- [ ] **Step 1 RED:** fixture totals known (e.g. input 100, cacheRead 3000, output 250, month-boundary row excluded, junk line ignored). Run → FAIL.
- [ ] **Step 2 GREEN** → PASS. LIVE sanity: run against real `~/.claude-yan/projects` printing totals (LIVE OK — this machine has real history).
- [ ] **Step 3:** Commit `feat(claudeLocal): tokens mensuales desde logs jsonl`.

### Task 7: Widget UI `src/widgets/token-meter.tsx`

**Files:**
- Modify: `token-meter/src/widgets/token-meter.tsx` (replace scaffold)
- Test: `token-meter/src/lib/compose.test.ts` (pure composition function extracted from widget)

**Interfaces:**
- Consumes: all `lib/*` APIs, `GaugeSpec[]`.
- Produces: `composeGauges(results: SettledResults, prefs, now): GaugeSpec[]` — ordering yan-weekly, yan-5h, fps-weekly, fps-5h, fps-credits?, opencode?; auth/401→stale gauge (never crash); all-failed→empty; and the React component wiring `useCachedPromise(() => gatherAll(), { keepPreviousData: true })`, gauges mapped to `Widget.Gauges.Item` (id=title key, actions: OpenInBrowser to that account's usage page + CopyToClipboard detail), card actions (Refresh via `mutate/revalidate`, HUD details via `showHUD` INSIDE an action listing per-account tokens from claudeLocal+opencodeLocal), EmptyState signed-out/no-data, prefs toggles honored, `isLoading` from hook.

- [ ] **Step 1 RED (compose):** fixtures for: happy×3 → 5-6 items in pinned order; yan 401 + others ok → yan items `isStale` true, others normal, no throw; keychain denied on fps + zen no-key → 3 items + opencode local-only; all rejected → `[]` (empty state path). Run → FAIL.
- [ ] **Step 2 GREEN (compose.ts)** — extract `src/lib/compose.ts`, widget imports it.
- [ ] **Step 3:** Write the component per interfaces (target < 160 lines); `npm run lint && npm run build` → exit 0 (build = full typecheck of JSX).
- [ ] **Step 4:** Commit `feat(widget): tarjeta gauges con degradación por cuenta`.

### Task 8: Onboarding + live verification in Raycast

**Files:**
- Create: `token-meter/assets/meter.png` + `meter@dark.png` (simple generated 512×512 PNGs — placeholder via `sips`/node canvas not needed; use icon from raycast template assets or generate solid-color PNG)
- Modify: `docs/superpowers/specs/…-design.md` only if live behavior forces a ruling change (log in ledger)

- [ ] **Step 1:** `npm run dev`; user adds "Token Meter" in Manage Widgets → approves the two macOS Keychain prompts ("Always Allow"). Expected: card renders 4+ gauges.
- [ ] **Step 2:** Verify vs reality: yan weekly % ≈ claude.ai settings; quarter width shows first (most important) gauge only; HUD action works; empty/error paths: set bad `opencodeConsoleKey` → opencode item degrades without crashing card; simulate offline → `isStale` fades.
- [ ] **Step 3:** Run `references/checklist.md` (raycast-widgets skill) line by line; record result in ledger; fix any miss via RED→GREEN where testable.
- [ ] **Step 4:** Commit `chore(token-meter): assets + verificación en vivo`.
