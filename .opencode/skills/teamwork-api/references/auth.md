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

Known ambiguity: older Teamwork examples use a literal `x`/`X` as the
password segment. The guide's wording is the authority; if the first
live request returns 401, retry with `:x` and record which one the
server accepted (in this file) before shipping.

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
Then **validate**: a usable site is a bare subdomain
(`/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/`). Anything still containing a dot
after normalization would build a nonsense API host — surface an
"Invalid site" empty state instead of fetching. Trap observed live
(2026-12-11): users paste the **Teamwork Desk** URL
(`https://desk.{company}.com/app/home`); Desk is a different product.
The projects site is `{company}.teamwork.com`.

## Failure mapping

- **401** → token rejected: EmptyState "Token rejected — check your API
  key in Preferences" + Configure action (inside an action only).
- **403** → token valid but lacks access to the resource; same surface,
  different subtitle. Never echo the token or response body into the UI.
- Missing/empty prefs → EmptyState "Configure Teamwork" before any fetch.
