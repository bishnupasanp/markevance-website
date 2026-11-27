# CLAUDE.md

This file guides Claude Code (claude.ai/code) when it works in this repository.

## Project

A static Astro 7 site for markevance.com (a growth marketing agency in Nepal), plus an invitation-only **client portal** backed by Supabase. Output is plain static files (`output: 'static'`, `trailingSlash: 'always'`, directory build format) served by Apache on a shared cPanel host. There is no Node server in production.

## Commands

Requires Node >= 22.12. Use `npm ci` with the committed lockfile.

```sh
npm run dev              # http://localhost:4321
npm run check            # astro check (TypeScript + .astro diagnostics)
npm test                 # node --experimental-strip-types --test tests/*.test.ts
npm run format:check     # prettier (single quotes, prettier-plugin-astro)
npm run build            # -> dist/
npm run validate:build   # static-output security/SEO validator; needs dist/ first
```

Run a single test file or a single test:

```sh
node --experimental-strip-types --test tests/portal.test.ts
node --experimental-strip-types --test --test-name-pattern="sitemap" tests/foundation.test.ts
```

The full gate before a release is `check`, `test`, `format:check`, `build`, then `validate:build`.

## Architecture

### Route registry → catch-all page

- [src/data/routes.ts](src/data/routes.ts) is the single list of public pages. Each entry has a `path`, a `title`, an optional `parent` (used for breadcrumbs) and `indexable`.
- [src/pages/[...path].astro](src/pages/[...path].astro) generates every registry route except `/`, `/book-consultation/` and `/client-portal/*`, which have their own pages. It looks up content by path in [services.ts](src/data/services.ts), [industries.ts](src/data/industries.ts), [legal.ts](src/data/legal.ts) and [public-pages.ts](src/data/public-pages.ts), then picks a component from `src/components/pages/`. A registered route with no content throws at build time.
- **To add a page:** add the route to `routes.ts`, add its content to the matching `src/data/*.ts` module, and add a branch to the catch-all if it needs a new page component.
- Page copy lives in typed data modules under `src/data/` (types in `src/types/`), not in components.
- The sitemap and `robots.txt` come from `indexable` (see [src/lib/sitemap.ts](src/lib/sitemap.ts)). `validate:build` asserts that the sitemap contains exactly the indexable canonical URLs.

### Layouts

- `BaseLayout` is the marketing shell (header, footer, JSON-LD, theme script). `PageLayout` wraps it for inner pages (hero, breadcrumbs, slots `head`/`hero`/`visual`).
- `PortalLayout` is a separate shell for `/client-portal/*`. It always sets `noindex`, uses `no-referrer`, and takes its connect origin from the Supabase config.
- The homepage ([src/pages/index.astro](src/pages/index.astro)) uses `HomeHero`, `HomeOverview` and `HomeCTA` with `studio-home.css`. Other components in `src/components/home/` and `src/components/motion/` belong to older, more detailed sections, so check where a component is used before you edit or delete it.

### Content collections

- `insights` and `case-studies` are Markdown collections ([src/content.config.ts](src/content.config.ts), schemas in [src/lib/content-schemas.ts](src/lib/content-schemas.ts)).
- Entries default to `draft`. A case study also needs `approvedForPublication` and evidence/permission fields before [src/lib/content.ts](src/lib/content.ts) will publish it.
- The current entries are owner-review drafts, and `validate:build` fails if their detail routes appear in `dist/`.

### Client portal

- Pages: `/client-portal/` (sign-in), `/client-portal/dashboard/` (demo mode: `?demo=1`, uses synthetic `northstar.example` data from [src/data/portal-demo.ts](src/data/portal-demo.ts)), and `/client-portal/admin/`.
- Browser logic lives in `src/components/portal/{dashboard,admin}.ts` and the Supabase client in [src/lib/portal/client.ts](src/lib/portal/client.ts). Sessions are stored in tab-scoped `sessionStorage`.
- [src/lib/portal/model.ts](src/lib/portal/model.ts) holds the `PortalSnapshot` types and their runtime validation. `resolvePortalConfig` deliberately rejects secret, service-role and legacy JWT-shaped keys, so only the publishable key works.
- Authorization comes from Postgres RLS. The schema is in [portal/schema.sql](portal/schema.sql) and admin RPCs/tables are in [portal/admin.sql](portal/admin.sql) (the `portal_private.admins` table and `portal_is_admin()`). [tests/portal-admin.sql](tests/portal-admin.sql) holds rollback-only isolation checks to run against the live project.
- [supabase/functions/portal-admin/](supabase/functions/portal-admin/) is a Deno Edge Function for invitations and GA4/Search Console syncs. It verifies the bearer token and calls `portal_is_admin()` itself (the gateway JWT check is off). A scheduler can call it with `{"action":"sync_due"}` using the service key.
- Setup and operations are documented in [portal/README.md](portal/README.md).

### Forms

- The only marketing form is the consultation form (`/book-consultation/`). It posts natively to Formspree. [src/lib/formspree.ts](src/lib/formspree.ts) accepts only `https://formspree.io/f/<id>` endpoints, and submission is blocked outside `markevance.com` hosts.
- The newsletter and analytics modules exist but are inactive.

## Security constraints (enforced by `validate:build` and tests)

[scripts/build-security.ts](scripts/build-security.ts) and [scripts/validate-build.ts](scripts/validate-build.ts) fail the build on any of the following:

- **CSP.** Astro generates a per-page CSP `<meta>` (configured in [astro.config.mjs](astro.config.mjs)).
  - Marketing pages must keep `connect-src 'none'` and `form-action https://formspree.io`.
  - Portal pages get `connect-src <single *.supabase.co origin>` and `form-action 'self'`.
  - Every inline `<script>` must have a CSP hash. Hash any `is:inline` script and register it with `Astro.csp?.insertScriptHash` (see [theme-bootstrap.ts](src/components/ui/theme-bootstrap.ts)). Normal Astro `<script>` blocks that import a `.ts` module are bundled and need no hash.
  - Inline event handlers (`onclick=`, etc.) and `javascript:` URLs are not allowed.
- **No third-party tracking or scripts.** The validator rejects gtag/GTM/HubSpot. Fonts and images are self-hosted (`font-src 'self'`, `img-src 'self'`).
- **Brand spelling.** Write "Markevance", never "MarkeVance".
- **Per-route checks.** Each route needs exactly one `<h1>`, a canonical URL, the correct index/noindex robots meta, and a unique title and description. Internal links must resolve to files in `dist/`. Forms may appear only on the consultation and portal routes.
- **Secrets.** `dist/` must not contain source, config, `.sql` or `.md` files, private keys, cloud tokens, or service-account identifiers. `PUBLIC_*` env vars ship to browsers (see [.env.example](.env.example)), so never put secrets in them. Service keys belong only in Supabase Edge Function secrets.
- **Apache headers.** [public/.htaccess](public/.htaccess) must keep its security headers.

## Code conventions

- TypeScript is strict with `noUncheckedIndexedAccess`. Imports use explicit `.ts` extensions.
- Tests import `src/` and `scripts/` modules directly through Node type stripping. Modules under test must use erasable TS syntax only (no `enum`, no parameter properties, no `astro:*` imports). Keep testable logic in `src/lib/` or `src/data/`, apart from Astro-only APIs.
- Styles: Tailwind 4 via Vite, plus hand-written CSS in `src/styles/`. Design tokens are in `tokens.css` and light/dark themes in `themes.css`. The theme is set on `<html data-color-mode>` and stored in localStorage key `markevance-color-mode`. Contrast of brand token pairings is unit-tested.

## Deployment

**Do not deploy or push release branches without explicit approval.**

The cPanel host cannot run a Node build reliably. A release therefore works like this:

1. Build and validate locally from `main`.
2. Commit the prebuilt `dist/` to the `cpanel` branch with `cpanel-release.sha256` and `cpanel-source-revision.txt`.
3. In cPanel Git Version Control, run "Update from Remote" and then "Deploy HEAD Commit".

[.cpanel.yml](.cpanel.yml) runs [scripts/deploy-cpanel.sh](scripts/deploy-cpanel.sh). The script verifies the hashes, backs up the live site, rsyncs the files, and swaps `index.html` last. Pushing to GitHub does not deploy anything. See [README.md](README.md) for details.

[docs/premium-transformation.md](docs/premium-transformation.md) is a dated audit and QA report (November 2026). It is background reading, not a spec.
