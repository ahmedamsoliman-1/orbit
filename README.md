# Orbit

A small, self-contained Next.js registry for Vercel projects under `*.aamsdn.space`.

- Add, edit, search, filter, and delete project records from **Orbit only**.
- Sync project domains, verification, framework, repository, and latest production deployment with the official Vercel SDK.
- Track the Vercel-purchased apex domain's expiry, auto-renew, purchase date, verification, and nameservers.
- Preserve local descriptions, tags, lifecycle choices, notes, and renewal-reference settings across syncs.
- Optionally check live HTTP reachability, separately from Vercel metadata.
- Persist all registry records in Upstash Redis.
- Google sign-in with Firebase Authentication: anyone can view the registry, only the owner can change it.

See [PLAN.md](./PLAN.md) for scope, architecture, sync rules, and intentional non-goals.

## 1. Run locally

Node.js 24 is selected in `.nvmrc`; pnpm is the package manager.

```sh
cp .env.example .env.local
# Fill in .env.local, never commit it, then:
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## 2. Configure Upstash Redis

Create an Upstash Redis database and copy its REST API URL and token into `.env.local`:

```dotenv
UPSTASH_REDIS_REST_URL=https://your-database.upstash.io
UPSTASH_REDIS_REST_TOKEN=replace_with_a_private_token
```

The optional `REDIS_KEY_PREFIX=orbit:v1` isolates Orbit's keys. Values are stored under that prefix, using the same server-only REST-client idea used in `wadah-ledger` (without its other application features).

Manual project tracking works at this point without a Vercel token. Use `GET /api/health` to check Redis setup: `ok: true` means the ping succeeded. A missing or failed configuration returns `503` and the missing variable names, never credentials.

## 3. Enable optional Vercel sync

Add these variables to `.env.local`:

```dotenv
VERCEL_ACCESS_TOKEN=replace_with_a_private_token
# Only for team-owned resources:
VERCEL_TEAM_ID=
```

Create a Vercel access token scoped to the personal account or team that owns the projects and domain. Use the most restrictive read permissions Vercel offers for projects/domains. **Orbit itself only calls read-only Vercel SDK endpoints.** The token is read by the server, is never sent to the browser, and is not saved in Redis.

The `ORBIT_APEX_DOMAIN` setting defaults to `aamsdn.space`. Press **Sync from Vercel** in the dashboard to fetch:

| Vercel SDK call | Used for |
| --- | --- |
| `projects.getProjects` | Paginated accessible project list, framework, repository, latest deployments |
| `projects.getProjectDomains` | Every hostname of a project — custom ones under the apex and the Vercel-assigned `*.vercel.app` hostname — with verification state |
| `domains.getDomain` | Apex-domain expiry, auto-renew, purchase date, nameservers, verification |

Only projects with at least one hostname equal to `aamsdn.space` or ending in `.aamsdn.space` are imported. Once imported, the registry keeps every hostname Vercel reports for the project — all subdomains under the apex plus the `*.vercel.app` hostname Vercel assigns — each tagged with its origin. Vercel-assigned hostnames are synced data: they survive local edits and are not editable in Orbit. Imported records are matched by stable Vercel ID. A manually created record with a matching hostname is adopted on its first sync rather than duplicated.

A missing `VERCEL_TEAM_ID` when resources are team-owned, a token without access to the correct account, or limited project/domain access can produce a `403`/`404`. Check the token scope first. The sync UI reports a safe failure message and does not deliberately overwrite synced records after an upstream failure. Once a full sync succeeds, imported projects missing from that sync are marked **Not seen in Vercel**, not deleted.

## Google sign-in and owner access

Orbit uses Firebase Authentication with the Google provider:

- **Anyone can view.** The registry page and `GET` endpoints are public, and every write endpoint (add/edit/delete projects, sync, domain notes, reachability checks) verifies a Firebase ID token server-side before touching Redis.
- **Only the owner can write.** After a Google sign-in, the ID token is checked against the allowlist in `ORBIT_OWNER_EMAILS` (comma-separated Google emails) or `ORBIT_OWNER_UIDS` (comma-separated Firebase UIDs). Everyone else — including signed-in visitors — stays read-only, and the UI disables the buttons accordingly.
- **Configuration.** Add the Firebase web config (`NEXT_PUBLIC_FIREBASE_*`) and `ORBIT_OWNER_EMAILS` to the environment. In the Firebase console, enable **Authentication → Sign-in method → Google** and add your deployment domains (e.g. `orbit.aamsdn.space`, `localhost`) under **Authentication → Settings → Authorized domains**.
- **How verification works.** Orbit verifies tokens with `jose` against Google's public securetoken JWKS (issuer/audience bound to the Firebase project), so **no Firebase service-account private key is needed or used**. The web config values are public identifiers, not secrets.
- **Fail-safe defaults.** Without a Firebase project configured, or with an empty allowlist, every visitor is read-only. An expired or invalid token returns `401`; a signed-in non-owner returns `403`.

## Domain renewal management

The domain panel tracks the metadata returned by Vercel and offers local notes, an annual-cost reference field, and an expiry-reminder window. The latter makes an approaching expiry appear as an attention item; this version does not send notifications or run scheduled syncs.

Use **Manage renewal & DNS in Vercel** to enable auto-renew, renew early, change nameservers, or modify DNS. Orbit intentionally does not make billing, registrar, DNS, project, or deployment changes. Vercel's selected domain endpoint does not provide actual renewal charges, payment state, or site traffic/use metrics, so Orbit does not invent those values. The explicit **Check** button reports live HTTP status and latency for the primary configured hostname; it is not a continuous uptime monitor or a traffic measurement.

## API overview

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/projects` | Current registry (public) |
| `GET` | `/api/auth/session` | Who the bearer token belongs to, and whether it may change Orbit |
| `POST` | `/api/projects` | Add a manual record (owner only) |
| `PATCH` | `/api/projects/:id` | Edit local record fields (owner only) |
| `DELETE` | `/api/projects/:id` | Remove from Orbit only (owner only) |
| `POST` | `/api/sync` | Read-only Vercel sync into Redis (owner only) |
| `PATCH` | `/api/domain` | Local domain notes and reminder settings (owner only) |
| `POST` | `/api/projects/:id/health` | One bounded HTTP reachability check (owner only) |
| `GET` | `/api/health` | Redis connectivity and setup status |

## Checks

```sh
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

Tests cover DNS-label/hostname validation, renewal thresholds, and local-field preservation during sync. A production build and local API/browser smoke test do not substitute for a real credential-backed Redis or Vercel check; configure your own database/token and use `/api/health`, then click sync to validate your account access.

## Deploy and safety

Deploy like any Next.js App Router application to Vercel and configure the same server-side environment variables there — including the `NEXT_PUBLIC_FIREBASE_*` values, which are read at build time. All application keys are prefixed and secrets are excluded by `.gitignore`; `.env.example` is the only environment template committed.

**Registry content is public; changes are owner-only.** Visitors can read everything but every mutating endpoint verifies a Firebase ID token and the owner allowlist (`ORBIT_OWNER_EMAILS` / `ORBIT_OWNER_UIDS`) before writing. Orbit never exposes your Redis or Vercel tokens, and never needs a Firebase service-account key. With no Firebase configuration or an empty allowlist the deployment is read-only for everyone, so an unset variable can never silently open write access.

## Small next steps

If needed later, add Vercel Cron for scheduled metadata refreshes and a separately chosen notification service for renewal alerts. Neither is included by default.
