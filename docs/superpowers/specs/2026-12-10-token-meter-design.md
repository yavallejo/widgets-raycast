# Token Meter — Design (2026-12-10)

> Language ruling (user directive): all artifacts in English; the human-facing chat is Spanish.

## Intent

A single card in Raycast Root Search that answers: **"how much is left on each of my AI accounts right now?"** — three accounts: `claude-yan` (personal, plan), `claude-fps` (work, plan + extra credits) and `opencode-go` (personal, Go plan). Primary metric: window utilization % (5-hour and weekly) with reset time. Secondary: dollars where they exist (fps credits; Zen balance when an API key is set) and monthly tokens from local data.

For whom: Yan, ~20 seconds of attention on the card. If they have to think or configure anything daily, the widget failed.

## Data sources (verified live on this machine, 2026-12-10)

| Account | Source | What it yields | Risk |
| --- | --- | --- | --- |
| claude-yan / claude-fps | macOS Keychain: service `Claude Code-credentials-<sha256(configDirPath)[0:8]>` → JSON `claudeAiOauth.accessToken` → `GET https://api.anthropic.com/api/oauth/usage` (Bearer + `anthropic-beta: oauth-2025-04-20`) | `five_hour.{utilization,resets_at}`, `seven_day.{…}`, `extra_usage`, `spend` (USD), `limits[]` (per-model windows) | **Undocumented, rate-limited endpoint** → cache, tolerate 429/5xx by showing last value with `isStale` |
| opencode-go (local tokens) | `sqlite3 ~/.local/share/opencode/opencode.db` (macOS CLI, `-readonly`): V2 stores per-session aggregates in **`session_v2`** (`cost`, `tokens_input/output/reasoning`, `tokens_cache_read/write`, `time_created`); older builds used `session`. Summed for the current UTC month | Month tokens (input/output/cache) and recorded cost on this machine | DB may be busy (WAL) — concurrent reads are safe; cost 0 on the Go plan (not a bug) |
| opencode-go (plan/USD) | `GET https://opencode.ai/zen/go/v1/usage` with a Console API key (widget `password` preference) + Console billing endpoints | Go plan windows, balance $, monthly limit | The current key is **expired**; without a valid key → fallback: local tokens only + a hint in the subtitle |

## Honest metrics (anti-goals)

- Claude does NOT expose "$ remaining" or absolute plan tokens — it is a flat fee. The card shows window % + reset; **never invent** a dollar conversion for plans.
- The user never pastes tokens: Claude credentials already live in the Keychain (the widget only reads them); the only possible configuration is the optional OpenCode Console key (a `password` preference).
- No mutations on load: the widget only reads; everything interactive (open pages, retry) lives in actions.

## Widget shape

Extension **`token-meter/`** in this workspace, one widget declared in `widgets[]`:

- **Template**: `Widget.Gauges` (user decision: one card, rings per account/window). `variant: ring`.
- **Items** (order = importance, max 4 per wide page):
  1. `yan · weekly` — value = `% left`, subtitle = reset time, color by severity (green <60%, orange, red ≥90%).
  2. `yan · 5h` — same for `five_hour`.
  3. `fps · weekly`, 4. `fps · 5h` — same data for the work account.
  5. (conditional) `fps · credits` — `fraction = used/limit`, USD values from `extra_usage`/`spend`; only when `extra_usage.is_enabled`.
  6. (conditional) `opencode · month` — value = month tokens ("12.4M") or budget % when a key works; subtitle = balance $ or "add API key"; no window reading → `fraction` omitted.
- **Actions**: per item — `OpenInBrowser` to that account's usage page (claude.ai/settings/usage or opencode.ai/console) + `CopyToClipboard` of a compact JSON detail. Card: `Refresh Now` (revalidate the hook) and a "Local details" action showing `showHUD` with per-account month tokens (HUD only from actions ✓).
- **Empty/error**: one `Widget.EmptyState` reused: no readings → "No data yet" + Refresh; Claude token missing (never logged into that account) → "Sign in with claude-yan once" with an open-preferences action; network failure → previous gauges with `isStale` + tooltip.
- **Manifest**: `interval: "10m"` (Anthropic rate limits; weekly windows barely move), preferences: `claudeYanDir`/`claudeFpsDir` (textfield, default `~/.claude-yan`/`~/.claude-fps`), `opencodeConsoleKey` (password, required: false), toggles `showYan`/`showFps`/`showOpenCode` (checkbox, default on).

## Architecture (src/widgets/token-meter.tsx + modules)

```
token-meter/
├── package.json            # widgets[]: name "token-meter", interval 10m, prefs
├── src/
│   ├── widgets/token-meter.tsx   # UI: composes gauges from state
│   ├── lib/credentials.ts  # keychain: hash-suffix → security CLI → accessToken (never logs it)
│   ├── lib/claudeUsage.ts  # oauth/usage fetch + normalizer (fixture-testable)
│   ├── lib/opencodeLocal.ts# sqlite3 CLI → month tokens/cost (parameterized by date)
│   ├── lib/opencodeZen.ts  # GET zen/go/v1/usage (+billing status) when a key exists
│   └── lib/model.ts        # types: AccountReading → GaugeSpec {id,title,value,fraction,color,subtitle,tooltip,isStale,actions}
```

Data flow: `useCachedPromise(fetchAllReadings, …)` runs the 3-4 fetchers via `Promise.allSettled` → each source degrades on its own (claude without token → "—" item with a setup action; zen 401 → local fallback; sqlite missing → omit item) → the `GaugeSpec[]` model feeds the template. `isLoading` comes from the hook; the first `false` saves the card.

## Rejected approaches

- **Three widgets (one/account)**: three cards, three refresh times — the user wants ONE answer. Rejected.
- **List rows**: denser but no visual severity signal. The user chose gauges.
- **Tokens pasted into preferences**: Claude OAuth rotates (expiry); the Keychain is the live source. Rejected (except the Zen key, which is static and has no other source).
- **Scraping claude.ai with cookies**: more fragile than the already-validated oauth endpoint. Rejected.

## Verification

- **TDD** on `lib/*` (Vitest): oauth/usage JSON fixtures (with/without extra_usage, 429 body), keychain JSON fixtures, fixture sqlite (temp DB with known rows), normalizers → GaugeSpec (severity, "12.4M" format, reset in local time).
- Widget: `npm run lint` → `npm run build` → `npm run dev` + verify in Raycast: quarter width (1 gauge, must be yan weekly), full, no Zen key (fallback), network cut (isStale), actions (Enter opens the usage page).
- The `raycast-widgets` skill + MCP `raycast-docs` govern any API doubt.

## Left to the builder

Exact severity colors, the details HUD layout, which account is the card's primary Enter action, final Store name if ever published.

## Builder-check rulings (2026-12-10)

1. **Expired OAuth token (401) → the widget NEVER refreshes it.** Refreshing with the `refreshToken` risks invalidating the CLI's own session (refresh-token rotation) and breaks the "read-only" principle. Policy: 401/403 → gauges with `isStale` + hint "Open claude once to renew". The interval still works because the CLI renews on its own startup.
2. **Details HUD includes Claude tokens.** Extra module `lib/claudeLocal.ts`: parses `~/.claude-<name>/projects/**/*.jsonl` (each account has its own directory; records carry `usage.{input_tokens,cache_*}` per message — the same source ccusage uses). TDD with a jsonl fixture. OpenCode stays on sqlite. HUD shows: yan / fps / opencode → input tokens (cache included), output, DB cost when present.
3. **Keychain ACL → onboarding on the first visible run.** When the widget is added (Raycast open), `security -w` triggers the macOS GUI permission once per item ("Always Allow"); later interval reads are silent. If an item was never approved, the run fails → empty state with a "Retry Keychain access" action (which surfaces the prompt in front of the user). Documented in the setup-state subtitle; no interactive prompts during background runs.
4. **OpenCode Zen (USD/windows): `lib/opencodeZen.ts` gated on the `opencodeConsoleKey` preference.** Without a valid key, v1 shows the opencode item with local tokens only and the subtitle "add API key (Preferences)". Shape fixtures are captured live during the smoke test if the key exists at build time.
