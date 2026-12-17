# Orbit — Vercel project and domain registry

Orbit is a deliberately small Next.js dashboard for the projects served under `*.aamsdn.space`.
It combines local notes with read-only metadata from Vercel and persists everything in Upstash Redis.
Google sign-in via Firebase Authentication keeps the registry public to read and owner-only to change; no other integrations are included.

## Goals

- Add project records manually, including subdomain, purpose, lifecycle, tags, repository, and notes.
- Import matching projects from the official Vercel SDK when a server-side access token is available.
- Show hostname verification for both custom subdomains and the Vercel-assigned `*.vercel.app` hostname, plus framework, repository, and latest production deployment metadata.
- Track the Vercel-purchased apex domain's expiry, auto-renew, verification, purchase date, and nameservers.
- Keep local notes and renewal reminders editable without allowing a sync to overwrite them.
- Offer an optional HTTP reachability check and clearly distinguish it from Vercel verification.
- Allow safe removal from the Orbit registry only; never delete a Vercel project or domain.
- Let anyone view the registry, and verify a Firebase Google sign-in plus an owner allowlist before any write.

## Non-goals for this first version

- Multi-user roles, team management, or authorization beyond the single owner allowlist.
- Automatic renewal, purchases, DNS edits, project deletion, or other Vercel write operations.
- Usage or spend analytics that are not returned by the selected project/domain endpoints.
- A cron job, notification service, or general-purpose uptime monitoring system.

## Architecture

- **Next.js App Router + TypeScript:** a server-rendered dashboard and a compact client component for filtering, forms, sync, and reachability checks.
- **Upstash Redis over REST:** a lazily created server-only client and configurable key prefix, following the useful part of `wadah-ledger`'s Redis pattern.
- **Redis layout:** an indexed set of project IDs; one JSON value per project; a JSON apex-domain record; and a small JSON sync-state value.
- **Vercel SDK, server-only:** paginated `projects.getProjects`, per-project `projects.getProjectDomains`, and `domains.getDomain`. Only projects with a configured matching subdomain are imported.
- **Validation:** Zod at API boundaries, strict hostname checks under the configured apex domain, and bounded strings/arrays.
- **Auth, verify-only:** the browser signs in with Google via the Firebase SDK; every mutating API route verifies the ID token with `jose` against Google's public securetoken JWKS (issuer/audience bound to the Firebase project) and checks an owner allowlist (`ORBIT_OWNER_EMAILS`/`ORBIT_OWNER_UIDS`). No service-account key, no session cookies; a missing configuration fails closed to read-only.
- **API routes:** project CRUD, Vercel sync, domain notes/reminder settings, Redis health, sign-in session info, and manual reachability checks.

## Sync rules

1. Fetch all accessible projects with pagination and fetch all of their hostnames with bounded concurrency: custom subdomains under the apex and the Vercel-assigned `*.vercel.app` hostname.
2. Retain only projects with a hostname equal to or ending in the configured `.aamsdn.space` suffix; keep every fetched hostname on the imported record.
3. Match existing imported records by stable Vercel project ID, not display name.
4. Merge Vercel-owned metadata while retaining Orbit-owned description, tags, lifecycle, and notes.
5. Keep imported records missing from a later complete sync as `not seen in Vercel`; never automatically delete them.
6. Refresh the apex domain in the same explicit sync and record the last successful sync time.
7. Return a useful configuration or upstream error without writing partial sync results.

## UI

- Header with Vercel connection indicator, Google sign-in/owner chip, manual-add action, and sync action.
- Overview counts for total projects, active projects, verified subdomains, and items needing attention.
- Search plus lifecycle filters, with a compact desktop table and responsive stacked cards.
- Project add/edit dialog and a confirmation step for removal from Orbit.
- A clearly separated domain panel with renewal countdown, auto-renew state, nameservers, local notes, and a link to manage the domain in Vercel.
- Empty, loading, validation, Redis-error, missing-token, and partial reachability states.
- Write actions are disabled with a sign-in hint for visitors; the owner sees an Owner chip after signing in.

## Configuration

The committed `.env.example` documents placeholders only; real environment files remain untracked.

- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` — required.
- `REDIS_KEY_PREFIX` — optional, defaults to `orbit:v1`.
- `ORBIT_APEX_DOMAIN` — optional, defaults to `aamsdn.space`.
- `VERCEL_ACCESS_TOKEN` — optional for manual-only use; required to sync.
- `VERCEL_TEAM_ID` — optional; use it when the resources belong to a team rather than the personal account.
- `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, and the rest of the Firebase web config — required for Google sign-in.
- `ORBIT_OWNER_EMAILS` / `ORBIT_OWNER_UIDS` — the only accounts allowed to change Orbit; empty keeps everyone read-only.

## Verification

- Unit checks for apex-domain matching, normalization, renewal thresholds, sync merge behavior, owner matching, and route-level auth rejection of anonymous and forged-token writes.
- TypeScript typecheck, ESLint, and a production Next.js build.
- A local browser smoke check with the development server; real sync and a real Google sign-in require credentials not stored in this repository.

## Later options

- A Vercel Cron invocation for periodic read-only sync, if on-demand refreshing becomes inconvenient.
- Renewal email/Telegram alerts from a separately configured notification service.
- Explicit opt-in domain-management actions if write access and billing safeguards are wanted later.
