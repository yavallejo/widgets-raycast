# Changelog

## [1.0.3] - 2026-12-14

### Fixed

- Task deep link now uses the app path route `/app/tasks/{id}`
  (observed live) instead of the legacy `/#tasks/{id}` hash guess.

## [1.0.2] - 2026-12-14

### Fixed

- Accept a full custom-domain host as the `site` preference (installations
  served from a custom domain have no usable bare subdomain); API and web
  URLs are built on that host instead of assuming `{site}.teamwork.com`.
- Retry `/me` auth once with the classic `:x` suffix after a 401 on the
  guide-literal `:password` suffix (observed live).
- Return `usersById` as a plain record: a `Map` does not survive the
  widget cache serialization between runs ("usersById.get is not a
  function" render error, observed live).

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
