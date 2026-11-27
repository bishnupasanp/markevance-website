# Audit-led website improvement: implementation report

Date: 26 November 2026. Scope: owner brief "Markevance — audit-led website
improvement", applied to the audit at
https://claude.ai/artifact/56hroLKamM1oc6wk3hSa2M. All changes are local and
uncommitted on `main`.

## 1. Repository baseline (Section 1)

| Item                        | Value                                                                                                                                                           |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Branch / HEAD               | `main` at `80d35465f2ac` (the audit's `80d3546`, still HEAD)                                                                                                    |
| Working tree before changes | Clean except an untracked `CLAUDE.md` (preserved, untouched)                                                                                                    |
| Remotes                     | `origin` → bishnupasanp/markevance-website, `markevance1.3` → bishnupasanp/markevance1.3, `previous-github` → pasaxdev/markevance1                              |
| Versions                    | Astro 7.3.5, @astrojs/sitemap 3.7.4, Tailwind 4.3.3, @tailwindcss/vite 4.3.3, Node 22.23.5, npm 10.9.9                                                          |
| Live site source            | `origin/cpanel` built from `57928dd` (H1 "Turn marketing into qualified pipeline.")                                                                             |
| Docs read                   | `CLAUDE.md`, `README.md`, `docs/premium-transformation.md`, `.cpanel.yml`, `scripts/deploy-cpanel.sh`, `scripts/validate-build.ts`, `scripts/build-security.ts` |

There is no `AGENTS.md` and no `DESIGN_SYSTEM.md` in the repository. A Drive
`DESIGN_SYSTEM` document specifies Geist fonts and 65–70% dark surfaces; the
active implementation uses IBM Plex and a light-led homepage. Per the brief, the
active implementation was kept and the mismatch is flagged here.

## 2. Summary of changes

- **Homepage:** H1 set to the approved "Turn marketing into qualified pipeline."
  (existing hero, image and layout unchanged). WhatsApp added as a quiet text
  link beside the final CTA.
- **Primary CTA:** one token everywhere (`--color-brand`, Cobalt) for header,
  homepage, page heroes, page CTAs and the booking page. The cream overrides
  were removed. No new colours.
- **Service pages (AEO):** each page now opens with a buyer-question H2 and a
  literal answer (for example "What is a fractional SDR?"). The other H2s ask
  "What does X include?", "How does X work, step by step?" and "How is X
  measured?". A visible FAQ with matching FAQPage JSON-LD was added (4 questions
  per service; JSON-LD verified identical to the visible text). The hero "How it
  works" card that repeated the process sequence was removed, the two
  "Illustrative…" captions were removed, and "Where the scope stops" became the
  single "What we don't promise" block.
- **About:** founder block with the verified owner facts only, no photo.
- **Entity data:** Organization + ProfessionalService JSON-LD with name, URL,
  logo, description, slogan, founder and area served (Nepal). No address,
  founding date, contact details or sameAs. FAQPage JSON-LD on the existing
  About FAQ.
- **Metadata:** no duplicated "| Markevance" suffix when a title already names
  Markevance; 8 descriptions trimmed to ≤155 characters; `og:locale` `en_US`.
- **Internal links:** CRM & Automation from Technology & Software; SEO + AEO +
  GEO from B2B Lead Generation; Paid Acquisition from SEO + AEO + GEO.
- **WhatsApp:** shown as +977 9815515225 in the footer and contact page, linked
  to https://wa.me/9779815515225. No floating widget.
- **Booking page:** two hedges consolidated into one action-oriented line.
- **Accessibility:** standalone text links get a ≥24 px target.
- **GA4:** consent-gated wiring, inert unless `PUBLIC_GA4_MEASUREMENT_ID` is set.
- **Hosting:** immutable caching for `/_astro/*` only. `public/llms.txt` added.

## 3. Audit verification matrix

| #   | Audit finding                                                                            | Status                                   | Evidence / action                                                                                                                                                                                                                                                                                                          |
| --- | ---------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Live vs repo homepage drift                                                              | Confirmed, corrected                     | Repo H1 was "Build a stronger sales pipeline." (`HomeHero.astro`); live comes from `57928dd`. H1 updated. Other live-only differences: 6-node service hub, engagement-model names on the homepage, "How we work" 3-step section, text-only industry cards, "Explore solutions" anchor. Not restored (needs approval, §7A). |
| 2   | No analytics                                                                             | Confirmed, wired inert                   | `src/lib/analytics.ts` had no adapter; CSP `connect-src 'none'`; `validate-build.ts:77` rejects gtag/googletagmanager.                                                                                                                                                                                                     |
| 3   | No published proof or insights                                                           | Confirmed, deferred                      | Only draft entries in `src/content/`; owner input needed.                                                                                                                                                                                                                                                                  |
| 4   | No off-site entity                                                                       | External, unverified                     | Based on a web search only.                                                                                                                                                                                                                                                                                                |
| 5   | Meta descriptions >155                                                                   | Confirmed, corrected                     | 8 descriptions now 144–155 characters.                                                                                                                                                                                                                                                                                     |
| 6   | Duplicated brand in titles                                                               | Confirmed, corrected                     | `src/lib/seo.ts`.                                                                                                                                                                                                                                                                                                          |
| 7   | /contact/ noindex                                                                        | Confirmed, deferred                      | Needs approval (§7D).                                                                                                                                                                                                                                                                                                      |
| 8   | One generic OG image                                                                     | Confirmed, deferred                      | No brand-approved 1200×630 PNG/JPG exists; WebP support on LinkedIn is unreliable.                                                                                                                                                                                                                                         |
| 9   | og:locale en_NP                                                                          | Confirmed, corrected                     | Now `en_US` (en_NP is not a standard Open Graph locale; en_US chosen as the widely supported default).                                                                                                                                                                                                                     |
| 10  | Sitemap has no lastmod                                                                   | Confirmed, left as is                    | No accurate, automatically maintained date source; a build date would be inaccurate.                                                                                                                                                                                                                                       |
| 11  | Weak internal links                                                                      | Confirmed, corrected                     | 3 contextual links added.                                                                                                                                                                                                                                                                                                  |
| 12  | Thin commercial pages                                                                    | Confirmed, partly addressed              | Answers and FAQs added; no padding.                                                                                                                                                                                                                                                                                        |
| 13  | No long cache for hashed assets                                                          | Confirmed, corrected in source           | `public/.htaccess`. Will not reach production automatically (see §8).                                                                                                                                                                                                                                                      |
| 14  | Redirects / HSTS / compression                                                           | External, unverified                     | HSTS unchanged.                                                                                                                                                                                                                                                                                                            |
| 15  | 10 unused components                                                                     | Confirmed unreferenced by import         | Approach, Capabilities, EngagementModels, EvidenceInsights, GrowthProblem, Industries, NewsletterSection, SectorsSection, ServiceHub, Button. Deletion needs approval (§7F).                                                                                                                                               |
| 16  | FAQ coverage / FAQPage                                                                   | Confirmed, corrected                     | Service pages and About.                                                                                                                                                                                                                                                                                                   |
| 17  | No pricing                                                                               | Confirmed, owner decision                | Owner: no public pricing.                                                                                                                                                                                                                                                                                                  |
| 18  | Hedging density                                                                          | Confirmed, corrected                     | Service pages and booking page.                                                                                                                                                                                                                                                                                            |
| 19  | llms.txt missing                                                                         | Confirmed (live 404 external), corrected | `public/llms.txt`.                                                                                                                                                                                                                                                                                                         |
| 20  | Thin Organization schema                                                                 | Confirmed, corrected                     | Verified facts only.                                                                                                                                                                                                                                                                                                       |
| 21  | Founder invisible                                                                        | Confirmed, corrected                     | About page.                                                                                                                                                                                                                                                                                                                |
| 22  | Directory listings                                                                       | External                                 | Owner action.                                                                                                                                                                                                                                                                                                              |
| 23  | Accordion hides 4 of 5 services                                                          | Confirmed, deferred                      | Needs approval (§7A).                                                                                                                                                                                                                                                                                                      |
| 24  | Process shown 3 times on service pages                                                   | Confirmed, corrected                     | Hero card and captions removed; scope explorer and process flow remain (different content).                                                                                                                                                                                                                                |
| 25  | Booking friction / self-scheduling                                                       | Corrected in part                        | Hedges consolidated; owner: no booking tool.                                                                                                                                                                                                                                                                               |
| 26  | Inconsistent primary CTA colour                                                          | Confirmed, corrected                     | All primary CTAs on `--color-brand`.                                                                                                                                                                                                                                                                                       |
| 27  | Client portal in primary nav                                                             | Confirmed, deferred                      | Needs approval (§7C).                                                                                                                                                                                                                                                                                                      |
| 28  | Stock or generated imagery                                                               | Retained                                 | Per brief; replace only with approved real assets.                                                                                                                                                                                                                                                                         |
| 29  | WhatsApp under-used                                                                      | Confirmed, corrected                     | Footer, contact page, final CTAs.                                                                                                                                                                                                                                                                                          |
| 30  | Small tap targets                                                                        | Confirmed, corrected in part             | Remaining small targets are links inside sentences (WCAG 2.5.8 inline exception).                                                                                                                                                                                                                                          |
| 31  | Day-26 note: "Cloudflare WAF blocks /contact/, /insights/, /book-consultation/, sitemap" | Inaccurate per repo                      | Those pages are deliberately noindex in `src/data/routes.ts`; robots.txt allows all; the sitemap builds normally. Live WAF state is external.                                                                                                                                                                              |
| 32  | Drive design system (Geist, dark-led)                                                    | Mismatch flagged                         | Active IBM Plex and tokens kept.                                                                                                                                                                                                                                                                                           |

## 4. Files changed

- **Homepage and CTAs:** `HomeHero.astro`, `HomeCTA.astro`, `PageCTA.astro`, `studio-home.css`, `studio.css`, `pages.css`. Approved H1, one CTA token, WhatsApp secondary link.
- **Service pages:** `ServicePage.astro`, new `ServiceFAQ.astro`, new `src/data/service-faqs.ts`, `ServiceExplainer.astro`, `[...path].astro`. Question H2s, FAQ with JSON-LD, one process sequence, one boundary block.
- **About and FAQ:** `CompanyPage.astro`, `HomeFAQ.astro`. Founder block; FAQPage JSON-LD.
- **SEO data:** `site.ts`, `seo.ts`, `structured-data.ts`, `services.ts`, `industries.ts`, `public-pages.ts`. Metadata, schema, internal links.
- **Contact and footer:** `ContactPage.astro`, `SiteFooter.astro`. WhatsApp display.
- **Booking:** `book-consultation/index.astro`, `ConsultationForm.astro`. One consolidated line.
- **Analytics:** `BaseLayout.astro`, new `ConsentAnalytics.astro`, new `src/lib/ga4.ts`, `analytics.ts`, `types/analytics.ts`, `consultation-form.ts`, `.env.example`. Inert consent-gated GA4.
- **Hosting and GEO:** `public/.htaccess`, new `public/llms.txt`.
- **Docs:** this report.

## 5. Measurement design (GA4)

- Rendered only when `PUBLIC_GA4_MEASUREMENT_ID` matches `G-…`. When unset, no
  banner, no script tag and the CSP stays `connect-src 'none'` (verified in
  build output). A small unreferenced JS chunk is still emitted to `dist/_astro`;
  it contains no third-party host names and is never loaded.
- When set: a consent banner; nothing loads until "Allow analytics". The choice
  is stored in `localStorage` (`markevance-analytics-consent`).
- CSP additions only in that build: `script-src https://www.googletagmanager.com`;
  `connect-src https://www.google-analytics.com https://region1.google-analytics.com https://analytics.google.com https://region1.analytics.google.com`.
  No wildcards, no unsafe-inline/eval. Some GA4 properties may use other
  regional endpoints; check the browser console after activation.
- Events: `consultation_form_submitted` (a validated request handed to Formspree
  verification, not confirmed receipt), `whatsapp_click`, `primary_cta_click`.
  Only the event name and a placement enum are sent; page views use the path
  without the query string.
- `npm run validate:build` fails on a GA4-enabled build because the validator
  rejects `googletagmanager` and requires `connect-src 'none'`. Enabling GA4
  therefore also needs the approved validator change (§7G).

## 6. Validation run

Commands run in a clean copy of `80d35465f2ac` with these changes:

- `npm run check` → 0 errors, 0 warnings, 0 hints.
- `npm test` → pass 34, fail 0 (no tests added or changed).
- `npm run format:check` → "All matched files use Prettier code style!"
- `npm run build` → 24 pages built.
- `npm run validate:build` → "Static build verified: 23 registered pages + 404,
  998 internal links/assets, canonicals, noindex, JSON-LD, robots and sitemap."
- axe-core 4 (WCAG 2 A/AA + best practice) in headless Chrome, light and dark
  themes, on `/`, two service pages, `/about/`, `/contact/`,
  `/book-consultation/`, `/industries/education/`, `/how-we-work/`: 0
  violations.
- 390 px and 1440 px renders: no horizontal scroll, no console errors.
- FAQPage JSON-LD compared with visible FAQ text: identical.

Not verified: live headers, redirects, compression, TLS and WAF; GA4 in a real
browser against Google; screen-reader behaviour; the `.htaccess` `<If>` block on
the production Apache version.

## 7. Pending approvals (not implemented)

**A. Homepage structure.** Replace the services accordion with a visible
five-item list using the existing names and summaries from `services.ts`; add a
compact "Three ways to engage" block below it using `engagementModels` from
`src/data/home.ts` (names, one-line description and typical scope; no prices).
Optional: change the three-step strip to the five stages "01 Generate demand ·
02 Capture interest · 03 Qualify · 04 Develop · 05 Measure".

**B. CTA labels.** "Book a consultation" → "Book a Growth Consultation" and the
hero secondary "Explore solutions" → "Explore Our Growth System", if those are
the approved labels.

**C. Navigation.** Move "Client portal" from the header to the footer and
utility area; hide "Insights" from the header until at least one article is
published (route and drafts kept).

**D. /contact/ indexability.** Recommended: index it (it serves brand and
contact queries). Diff: `src/data/routes.ts` `/contact/` → `indexable: true`;
`tests/foundation.test.ts` currently asserts `/contact/` is not indexable and
would need that line moved to the indexable list.

**E. Insights.** Three rewritten articles without unsourced statistics are ready
(B2B software growth motions; evidence-led content for AI search; student
enquiry-to-admission funnel). They would be added as `draft: true` for review,
then published on approval.

**F. Unused components.** Recommend keeping them until §7A is decided, since
EngagementModels and ServiceHub may be reused; delete the rest afterwards.

**G. GA4 activation.** Allow GA4 in `scripts/validate-build.ts` only when
`PUBLIC_GA4_MEASUREMENT_ID` is set, and publish the policy wording below.

**H. OG images.** Done (26 Nov, after the brief): 1200×630 "Quiet Convergence"
cards in `public/images/og/` for the homepage, five service pages and two
industry pages (`src/data/og-images.ts`), with `summary_large_image`. Other pages
keep the square brand image.

### Draft policy wording for owner review (not published)

> **Analytics (optional).** If you choose "Allow analytics", we use Google
> Analytics 4 to understand which pages help visitors and how many people start
> a consultation request or WhatsApp conversation. Google Analytics sets cookies
> (such as `_ga`) and processes your IP address and device information on
> Google's servers. We do not send your name, email, phone number or form
> answers to Google Analytics. If you choose "Decline", or make no choice, no
> analytics code loads. Your choice is stored in your browser
> (`markevance-analytics-consent`); clear site data to change it. Retention:
> [owner to set in GA4, e.g. 2 or 14 months].

## 8. Owner inputs and external steps

- **Deploy:** `.cpanel.yml` runs `scripts/deploy-cpanel.sh`, which requires the
  `cpanel` branch, the checkout `/home/pmnmmwbp/repositories/markevance-website`
  (the `origin` repository, not `markevance1.3`), and the release hash files.
  The script never overwrites an existing live `.htaccess`; it only appends the
  HTML cache rule. The new `/_astro/` caching block must be added to the live
  `.htaccess` by hand in cPanel File Manager. No deploy configuration was changed.
- **Search Console:** verify by DNS TXT record; no meta tag was added.
- **GA4:** create the property, set `PUBLIC_GA4_MEASUREMENT_ID` locally at build
  time, sign off the policy wording, approve §7G.
- **Live checks:** http→https and www→apex redirects, compression, HSTS, any
  WAF/bot rules and the presence of `/llms.txt` after deploy.
- **Not configured, awaiting the owner:** sameAs profile URLs, postal address,
  founding date, pricing (none), booking tool (none), response-time commitment
  (none), proof items and case studies, OG artwork.

## 9. Risks and assumptions

- `consultation_form_submitted` measures validated handoffs to Formspree, not
  confirmed receipt; reports should label it that way.
- The GA4 `connect-src` list may need another regional endpoint for some
  properties.
- The founder block shows the owner-supplied bio verbatim.
- The `.htaccess` `<If>` expression requires Apache 2.4; production Apache is
  unverified.
- `og:locale` `en_US` is a convention choice; `en_GB` would also be valid.

## 10. Approved changes implemented (26 Nov 2026, second pass)

Owner approved "all three" of the pending items; read as A (homepage), D
(/contact/ indexable) and E (Insights). Client portal stays in the header (C not
applied). Unanswered questions were resolved conservatively: no booking tool or
call-back form, no published calling hours, CTA named "Book a Growth
Consultation" per the brand docs (B).

- **Homepage:** five services shown as a visible list (accordion removed); new
  "Three ways to work together" engagement-model block with typical scope and no
  prices; hero strip shows the five growth stages, linking to their sections on
  How We Work; Latest insights lists three articles.
- **Conversion path:** "Prefer to talk now? WhatsApp +977 9815515225" beside the
  hero CTA, final CTAs and the booking page. Links open WhatsApp with a
  prefilled first message naming the page topic (`whatsappLink()` in
  `src/data/site.ts`).
- **CTA label:** "Book a Growth Consultation" on all primary buttons.
- **/contact/ and /insights/:** indexable. `tests/foundation.test.ts` moved both
  paths from the noindex list to the indexable list (the only test change).
- **Insights:** three articles published under Bishnu Nakarmi, written without
  unsourced statistics; BlogPosting JSON-LD, `og:type` article, share cards,
  list and table styles. The 2024 draft is untouched and still unpublished.
- **Known limit:** article URLs are not in the sitemap, because
  `validate:build` requires the sitemap to equal the route registry. They are
  discoverable through `/insights/` and the homepage. Adding them needs a
  validator change.
- **llms.txt:** Insights and Contact added.

Validation after this pass: `npm run check` 0 errors; `npm test` 34 pass;
`format:check` clean; `validate:build` passed (23 pages + 404, 1005 links);
axe-core 0 violations on 8 pages in light and dark; no horizontal scroll at
390 px.

## 11. Quiet Convergence artwork on the site (26 Nov 2026)

- `public/images/plates/*-card.svg`: text-free 1120×420 plates (decorative,
  `alt=""`) in the hero of each service page and each Insights article (plate
  chosen by subject). Service heroes regain the dark feature layout.
- `public/images/plates/home-band.svg`: transparent convergence band behind the
  lower part of every "Work with us" section (homepage and inner pages),
  positioned below the copy so no text sits on the lines.
- Mountain hero and industry photos unchanged. Social cards remain in
  `public/images/og/`.
- Checks after this pass: `check` 0 errors, `test` 34 pass, `format:check`
  clean, `validate:build` passed (1010 links/assets), axe-core 0 violations on 8
  pages in both themes, no horizontal scroll at 390 px.

## 12. Editorial rebuild to the SEO/GEO handoff (26 Nov 2026)

Source: `MARKEVANCE_WEBSITE_SEO_GEO_HANDOFF.md` (owner's Google Drive). Where it
conflicts with sections 10–11, the handoff wins.

- **Plates removed from use.** No page references `public/images/plates/`; the
  files remain on disk until the owner approves deletion.
- **Type and shape:** self-hosted Geist and Geist Mono variable WOFF2 (Latin
  subset, OFL, `public/fonts/geist-OFL.txt`; no package dependency). H1
  `clamp(2.5rem, 4.6vw, 4.25rem)`/500/1.05/-0.03em/18ch; H2
  `clamp(1.75rem, 2.8vw, 2.5rem)`; body 1.65 line height, paragraphs ≤ 62ch;
  section padding `clamp(4.5rem, 9vw, 8.25rem)`; all public radii 4px.
  Preloads are sent as `Link` headers from `.htaccess`, because the build
  validator forbids preload tags before the CSP meta.
- **Removed:** section eyebrows and the page-hero eyebrow, header backdrop
  blur, button hover shadow and lift, dropdown shadow, Georgia italic accents.
- **Navigation:** four links (Solutions, Industries, How We Work, About) plus
  "Book a Growth Consultation". Insights and Client portal are in the footer
  only. The mobile menu adds WhatsApp. No floating widget.
- **Homepage (7 bands):** mountain hero (navy) → Growth gap 5/7 (alabaster) →
  Forward Line blueprint with Markevance/client ownership (navy) → engagement
  matrix as an HTML table plus the five-service index (alabaster) → six
  operating standards, 2 × 3 (slate) → sectors and founder block with a
  headshot-ready frame (alabaster) → consultation band with WhatsApp and email
  (navy).
- **Service pages:** a literal two-sentence answer under every question H2; a
  new "What does Markevance handle, and what stays with your team?" section
  with one HTML comparison table per service; FAQPage JSON-LD unchanged.
- **Book consultation:** a required "Monthly budget" select (NPR bands from the
  handoff, plus "Not sure yet"), validated as `budgetBand`. No prices appear on
  public pages.
- **SEO:** `/contact/` is back to `noindex, follow` (test reverted accordingly).
  The site description now uses the handoff's canonical entity sentence.
  Organization JSON-LD adds the verified email and telephone. `public/llms.txt`
  now matches the handoff text exactly.
- **Test change:** `foundation.test.ts` now asserts the verified telephone is
  present and that `foundingDate` and `sameAs` are absent.
- **Self-audit:** none of the banned phrases appear in the built HTML; no glow,
  blur, gradient text, sparkles, emoji or marquee; adjacent homepage bands never
  repeat a layout and alternate dark and light.
- **Checks:** `check` 0 errors; `test` 34 pass; `format:check` clean;
  `validate:build` passed; axe-core 0 WCAG A/AA violations on 11 pages in both
  colour modes; no paragraph wider than 62ch; no horizontal scroll at 390px;
  no console errors.
- **Open owner items:** an approved founder headshot (4:5); the three
  1,500-word Insights guides from handoff §4 (the current three stay published
  but are out of the top nav); handoff Wave 0 checks (Formspree live test,
  Search Console URL Inspection, Cloudflare bot settings); directory profiles,
  then `sameAs`; adding the new `.htaccess` lines to the live server by hand.

## 13. SEO/AEO/GEO continuation (26 Nov 2026)

Against handoff §3 (keyword map, on-page rules B1–B5, structured data).

- **Titles to the keyword map:** home "Markevance | B2B Growth Marketing Agency
  in Kathmandu, Nepal"; services "B2B Lead Generation Agency in Nepal",
  "Google Ads & Paid Acquisition in Nepal", "SEO, AEO & GEO: AI Search
  Optimization in Nepal", "Fractional SDR & B2B Sales Development in Nepal",
  "CRM Setup & Sales Pipeline Automation in Nepal"; industries "B2B Technology
  & Software Marketing in Nepal", "Student Admission Marketing for Colleges in
  Nepal". Each gets " | Markevance".
- **Entity mirroring (B1):** every service and industry meta description now
  opens with "Markevance, a Growth Marketing and Sales Development company in
  Kathmandu, Nepal, …" and stays ≤155 characters. `/about/` and `/services/`
  descriptions were 157 and 159 characters; both rewritten to ≤155. Visible
  intros were not changed.
- **Industry pages (B2–B4):** buyer-question H2s with literal two-sentence
  answers, a "What does Markevance handle, and what stays with your sales /
  admissions team?" HTML table, and five visible FAQs per page with matching
  FAQPage JSON-LD (`src/data/industry-faqs.ts`; `ServiceFAQ` gained an optional
  `heading`). Content uses only scope already on the site; no prices,
  volumes, response times or guarantees.
- **Insights links (B5):** each published article's "How Markevance helps"
  section now links to its matching service and industry pages before the
  closing CTA.
- **Sitemap:** published Insights articles are now in `sitemap-0.xml`
  (resolves the §10 known limit). `isIndexableURL` accepts single-segment
  `/insights/<slug>/` paths, which exist only for published entries;
  `validate:build` now expects registry routes plus the article pages it finds
  in `dist/insights/`, and checks each has one h1, a self canonical and
  `index, follow`. The draft-route guard is unchanged.
- **Test change:** `foundation.test.ts` now expects a published article URL to
  be sitemap-eligible and a nested `/insights/` path not to be.
- **Checks:** `check` 0 errors; `test` 34 pass; `format:check` clean;
  `build` and `validate:build` pass (23 pages + 404, 16 sitemap URLs);
  industry pages have no horizontal scroll at 390px and no console errors.
- **Founder website removed (owner decision, 27 Nov):** the bishnun.com.np
  link on `/about/`, the founder `url` in Organization JSON-LD and the URL in
  `public/llms.txt` are gone; llms.txt again matches the handoff text.
- **Still open:** the three 1,500-word guides (handoff §4) need owner-verified
  cost ranges before drafting; directory profiles then `sameAs` (§5).
