# Token Meter Changelog

## [1.0.3] - 2026-12-11

### Fixed

- HTTP 429 from the Claude usage endpoint now surfaces as an honest "rate limited" stale state (subtitle + retry tooltip) instead of generic "unreachable". `formatReset` hardened so a formatting failure can never take down a whole account reading.

## [1.0.2] - 2026-12-11

### Changed

- Credits gauge shows exact cents (`$75.00`) instead of rounded dollars.
- Reset times more than 24h away include the weekday (e.g. `Sat 1:00 AM`).
- Card subtitles shortened to the account label (`Yan` / `FPS` / `OpenCode`) so they never truncate at quarter width; the full window title remains in the tooltip.

### Fixed

- Monthly Claude token counting now skips invalid/future timestamps and non-numeric usage fields instead of counting them.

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
