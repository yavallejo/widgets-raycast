# widgets-raycast

Workspace that hosts Raycast widget extensions. **One folder per widget/extension**, named after the extension (`package.json` `name`):

```
widgets-raycast/
├── AGENTS.md            # workspace instructions for agents
├── .opencode/           # raycast-widgets agent + skill, teamwork-api skill
├── docs/                # design/plan process docs
├── token-meter/         # extension: Token Meter
├── teamwork-tasks/      # extension: Teamwork Tasks
└── <next-widget>/       # future widgets live here, as siblings
```

Extension files never go in the workspace root — only workspace infrastructure lives there.

## Extensions

| Folder | Extension | What it shows |
| --- | --- | --- |
| [`token-meter/`](token-meter/) | Token Meter | Remaining plan usage per AI account (Claude yan/fps, OpenCode) as `Widget.Gauges` in Root Search |
| [`teamwork-tasks/`](teamwork-tasks/) | Teamwork Tasks | Pending Teamwork tasks assigned to you as `Widget.List` rows — Late / Today / Later with responsible people |

## Permanent use (no dev terminal)

- **Personal:** Raycast command **Import Extension** → pick the extension folder (e.g. `token-meter/`). It installs persistently (interval refresh included); re-import after code changes.
- **Store:** `npm run publish` inside the extension folder (add the script if missing: `"publish": "npx @raycast/api@latest publish"`). Publishes publicly via a PR to `raycast/extensions`, or to an org's private store when `owner` is set and `access` is private.
