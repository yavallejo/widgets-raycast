# AGENTS.md — widgets-raycast

Workspace for building Raycast widget extensions (Root Search cards). The specialist workflow lives in:

- **Agent:** `.opencode/agents/raycast-widgets.md` — select with `/agent` or invoke as subagent.
- **Skill:** `.opencode/skills/raycast-widgets/` — `SKILL.md` spine + `references/` (widget-api, lifecycle, manifest, patterns, checklist). Load it with the skill tool (`id: raycast-widgets`) for any widget work.
- **Evals:** `.opencode/skills/raycast-widgets/evals/evals.md` — regression scenarios for the agent/skill.

## Stack

- **TypeScript (strict) + React 19 (TSX)** rendered by Raycast to native UI — no DOM, no CSS.
- **Node ≥ 22**, npm.
- `@raycast/api` (templates, actions, OAuth, storage) and `@raycast/utils` (`useCachedPromise`, `useFetch`, hooks) — all data fetching goes through these hooks.
- Each extension is its own npm package with the manifest in `package.json` (`widgets[]` → `src/widgets/<name>.tsx`).

## Commands (per extension)

| Task | Command |
| --- | --- |
| Develop with hot reload into Raycast | `npm run dev` (`ray develop`) |
| Lint | `npm run lint` (`ray lint`) |
| Full build + type-check (validation only — emits nothing) | `npm run build` (`ray build -e dist`) |
| Build importable folder (`dist/` with compiled entry) | `npm run build:dist` (`ray build -e dist -o dist`) |
| Bundle `.rayext` archive | `npx ray bundle` |
| Scaffold new extension | In-app **Create Extension** command, or `npm init raycast-extension -t <template-name>` (boilerplates at raycast.com/templates) |
| Publish (only when explicitly asked) | `npx @raycast/api@latest publish` |

No global `ray` CLI is installed; use `npm run` scripts or `npx`.

## Layout

- **One folder per extension**, named after the extension (`package.json` `name`), as a sibling under this workspace root: `token-meter/`, `<next-widget>/`, …
- Extension files (`package.json`, `src/`, `assets/`) never go in the workspace root. The root only holds workspace infrastructure (`AGENTS.md`, `.opencode/`, `docs/`, `README.md` with the extension index).
- Run every per-extension command from inside its folder (`cd token-meter && npm run dev`).

## Conventions

- Widget `name` in `widgets[]` matches `src/widgets/<name>.tsx` exactly (kebab-case).
- Icons: 512×512 PNG in `assets/`, dark variant as `<icon>@dark.png`.
- `title` in Title Case; every change bumps the version and adds a `CHANGELOG.md` entry.
- Secrets only in `password` preferences or OAuth storage — never in source.
- No runtime dependencies (CLIs/apps/packages) without asking first.
- Verify before done: lint → build → dev with the live card tested at multiple sizes and states (see `references/checklist.md`).

## Docs (source of truth)

- **MCP `raycast-docs`** (configured in `opencode.json`, status: connected): use `searchDocumentation` and `getPage` for live queries. `askQuestion` currently errors server-side — fall back to the endpoints below.
- Widgets: https://developers.raycast.com/widgets/getting-started.md · API: https://developers.raycast.com/api-reference/widget.md · Lifecycle: https://developers.raycast.com/widgets/lifecycle.md · Manifest: https://developers.raycast.com/information/manifest.md
- Ask the docs directly: append `.md` to any page URL and add `?ask=<question>&goal=<goal>`.
- Prior art: https://github.com/raycast/extensions
