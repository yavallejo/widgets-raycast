# Changelog

## [1.0.1] - 2026-12-11

### Fixed

- Reject non-subdomain `site` preference values (e.g. a Teamwork Desk
  URL) with an "Invalid site" card state instead of fetching against a
  nonsense host.
- Show the underlying error message on the generic load-error state.

## [1.0.0] - 2026-12-11

### Added

- Initial release: "My Tasks" widget showing pending Teamwork tasks
  assigned to you, grouped Late / Today / Later with responsible people.
- Preferences for Teamwork site subdomain and personal API token
  (password type; token never stored in code).
