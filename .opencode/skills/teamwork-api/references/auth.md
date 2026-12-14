# Teamwork auth (personal API token)

Source: https://apidocs.teamwork.com/guides/teamwork/authentication

## Header format

For a personal API key (from the Teamwork profile), the guide specifies
Basic auth with a base64-encoded `{API_KEY or username}:password`:

```
Authorization: Basic base64("{apiToken}:password")
```

```ts
Buffer.from(`${token}:password`, "utf8").toString("base64")
```

Known ambiguity, now resolved client-side: older Teamwork examples use
a literal `x` as the password segment. Live test 2026-12-11 returned
**401 for `:password`** (projects site, token from the profile
"API & Mobile" tab), so `fetchMyTasks` tries `:password` on `/me`,
retries once with `:x` on 401, reuses the winning header for the tasks
call, and only then surfaces "Token rejected". If both fail, the token
itself is wrong for this API — prime suspect: a **Teamwork Desk** API
key (also under a Desk "API & Mobile" tab) used against the projects
API. Projects tokens come from the profile on
`{company}.teamwork.com`, Desk keys from `desk.{company}.com`.

`Authorization: Bearer {token}` is documented **only** for OAuth 2.0
(registered app via Developer Portal). Do not use Bearer with a
personal API token.

Base64 is trivially reversible — HTTPS only, and the token itself must
never be committed, logged, or shown in a toast.

## Preferences declaration (widget-level)

```jsonc
"preferences": [
  {
    "name": "site",
    "title": "Teamwork site",
    "description": "Your subdomain (foo) or full URL (https://foo.teamwork.com).",
    "type": "textfield",
    "required": true,
    "placeholder": "yourcompany"
  },
  {
    "name": "apiToken",
    "title": "Teamwork API token",
    "description": "Personal API key from your Teamwork profile settings.",
    "type": "password",
    "required": true
  }
]
```

Normalize `site`: trim, strip scheme and trailing slashes, strip a
trailing `.teamwork.com`, lowercase. Result is the `{site}` host prefix.
Then **validate and resolve the host**: a bare subdomain maps to
`{sub}.teamwork.com`, but a full hostname is used **as-is**
(`apiHost`). Installations served from a custom domain have no usable
bare subdomain — observed live 2026-12-14: the Teamwork.com app (incl.
`/app/tasks/{id}`) served from `desk.{company}.com`, while the guessed
canonical subdomain was a different tenant (401 "Token rejected", and
login there fails). Unauthenticated probes cannot confirm a tenant:
`*.teamwork.com` returns 401 for any subdomain, real or invented.
Validation is hostname-shape only (labels of letters/digits/hyphens,
no leading/trailing hyphen or dot) — surface an "Invalid site" empty
state instead of fetching when it fails. Never append
`.teamwork.com` to a dotted host: that builds a nonsense host under
someone else's tenant namespace.

## Failure mapping

- **401** → token rejected: EmptyState "Token rejected — check your API
  key in Preferences" + Configure action (inside an action only).
- **403** → token valid but lacks access to the resource; same surface,
  different subtitle. Never echo the token or response body into the UI.
- Missing/empty prefs → EmptyState "Configure Teamwork" before any fetch.
