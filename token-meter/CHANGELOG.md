# Token Meter Changelog

## [1.0.1] - 2026-12-11

### Fixed

- OpenCode month gauge now surfaces an expired/invalid Console API key on the card subtitle (identity + reason), with cost/session details moved to the tooltip — previously only the identity was visible and the reason hid behind the local-data fallback.

## [1.0.0] - 2026-12-11

### Added

- `token-meter` widget: one `Widget.Gauges` card showing plan usage across Claude (personal/work accounts via macOS Keychain → oauth/usage) and OpenCode (local SQLite `session_v2` month totals, optional Zen console windows via a Usage:Read API key preference).
- Per-account 5-hour and weekly gauges with % remaining, reset times, severity colors, provider icons inside the rings, and title-cased labels (Yan/FPS/OpenCode).
- Conditional gauges: FPS extra-usage credits (USD) when enabled; OpenCode plan/window or month-token gauge.
- Card actions: Refresh Now, Local month details (one-line HUD + full breakdown copied to clipboard); per-gauge OpenInBrowser/CopyToClipboard actions.
- Honest degradation: expired token, Keychain denial, unreachable endpoints, and unknown response shapes each surface as stale gauges with fix hints — never a blank card or a crash. Background interval runs never require interactive approval.

### Changed

- Manifest `author` validated against the Raycast Store (`yan_vallejo`); extension icon is a gauge arc with a dark variant.

## [0.0.1] - 2026-12-10

### Added

- Initial extension scaffold with the `token-meter` widget declaration (interval 10m, per-account preferences).
