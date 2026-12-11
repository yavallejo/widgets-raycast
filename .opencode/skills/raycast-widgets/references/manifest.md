# Manifest & File Structure for widgets

The `package.json` is a superset of npm's — one file configures the extension. Distilled from `https://developers.raycast.com/information/manifest.md`.

## Widget properties (`widgets[]`)

```jsonc
{
  "name": "my-extension",            // unique, URL-safe, short — the Store slug
  "title": "My Extension",           // shown in Store/Preferences
  "description": "…",                // Store description
  "icon": "icon.png",                // assets/icon.png, exactly 512×512 (extension icon), plus icon@dark.png for dark theme
  "author": "raycast-handle",
  "platforms": ["macOS", "Windows"], // restrict if you use platform-specific APIs
  "categories": ["Productivity"],
  "keywords": ["search terms"],      // Store discoverability
  "widgets": [
    {
      "name": "top-stories",         // REQUIRED → src/widgets/top-stories.tsx (or .ts/.js/.jsx)
      "title": "Top Stories",        // REQUIRED, Title Case — shown while loading/empty/failed
      "description": "The current Hacker News front page", // REQUIRED
      "icon": "top-stories.png",     // optional; corner of empty/failed cards + Widget.Status
      "interval": "15m",             // optional; background refresh while hidden, min 10s
      "preferences": [ /* see below */ ]
    }
  ]
}
```

Rules that bite:

- Widgets **don't support** `mode`, `subtitle`, `keywords`, `arguments`, `disabledByDefault` — those are command fields.
- Each widget can be added to the Root Search row **once**.
- `name` must match the source file name exactly; the card title comes from `title`, never from code.
- `interval` units: `s`, `m`, `h`, `d`. Shortest: `10s`. It only refreshes while Raycast is hidden (see `lifecycle.md`).
- Widgets **inherit** extension-level `preferences` and can override entries with the same `name`.
- Icon format: PNG; extension icon exactly 512×512 px (widget/command icons at least 512×512), in `assets/`; dark variant = same name with `@dark` suffix.

## Preference properties

Declared per extension, command, or widget; read with the Preferences API (`getPreferenceValues<T>()`).

| Field | Notes |
| --- | --- |
| `name`* | Key used in code. |
| `title`* | Label in preferences UI. |
| `description`* | Tooltip. |
| `type`* | `textfield` · `password` (secure) · `checkbox` · `dropdown` · `appPicker` · `file` · `directory` |
| `required`* | User must set before use. |
| `placeholder` | Plain string shown when the field is empty (no per-platform form). |
| `default` | Optional value; supports per-platform objects: `{ "macOS": …, "Windows": … }`. |

Extra per type: `checkbox` needs `label`; `dropdown` needs `data: [{ title, value }]`. Group checkboxes by giving only the first a `title`.

**Secrets:** tokens/passwords go in `password` preferences or OAuth storage — never in source. The Store guidelines require credentials via the preferences API; keys committed in source are a review rejection risk.

## File structure (widget-relevant)

```
my-extension/
├── package.json          # manifest (commands[], widgets[], preferences)
├── assets/               # icons ≥512×512 PNG, icon@dark.png variants
├── src/
│   ├── top-stories.tsx   # a command (declared in commands[])
│   └── widgets/
│       └── top-stories.tsx  # the widget — matches widgets[].name
└── CHANGELOG.md          # bump on every change (semver in package.json too)
```

Scaffold quickly: the in-app **Create Extension** command (https://developers.raycast.com/basics/create-your-first-extension.md), or `npm init raycast-extension -t <template-name>` for an Extension Boilerplate (https://developers.raycast.com/information/developer-tools/templates.md) — then add the `widgets` array manually. Or copy the layout of widget-bearing extensions in `github.com/raycast/extensions`.

## Sources

- https://developers.raycast.com/information/manifest.md (widget/command/preference fields)
- https://developers.raycast.com/information/file-structure.md
- https://developers.raycast.com/widgets/create-your-first-widget.md
