# Markevance premium website refinement

## Scope and baseline

Reviewed on 11 November 2026. Implementation stays in the existing static Astro
checkout at `E:/Work/markevance1`, on `feature/client-portal`. HEAD is
`f0c51876f690ecf3e269d15fd6b49b5f22395229`. The configured origin is
`bishnupasanp/markevance-website`. Remote main matches HEAD. The brief's
`pasaxdev/markevance1` is configured as `previous-github`.

Existing uncommitted portal source, public Supabase settings, access policies,
tests, route registrations, and scoped CSP work predate this refinement. They
remain part of this local working tree. Publication requires a separate review
of the combined changes. Deployment scripts and hosting settings are outside
this implementation.

## Prioritized audit

| Priority      | Evidence                                                                                                                                                                             | Direction                                                                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| High          | At 1440 × 1000, the original hero is 945 px tall and its body consultation button starts at y=823. The service map occupies most of the opening screen.                              | Put the proposition and both actions before the visual in reading order and beside it on desktop.                                                                       |
| High          | The orbital circles shrink to 96–112 px on mobile, with some service labels at 12 px.                                                                                                | Use a readable two-column service navigator on mobile and retain the orbit on large screens.                                                                            |
| High          | The homepage imports the 1,120-line legacy homepage stylesheet plus an override sheet. Five service names appear in the map and a second directory with duplicate links in each row. | Give the compact homepage its own complete stylesheet. Use one descriptive link per directory entry. Keep the legacy stylesheet for the existing detailed growth story. |
| Medium        | Homepage has services and sectors, but the working approach is reduced to a short line. There is no published approved case study or insight.                                        | Add a concise diagnose/connect/measure explanation using verified existing service content. Use process and accountability as evidence, without customer claims.        |
| Medium        | Mobile navigation uses native details and Escape/focus handling, but outside pointer interaction does not close it. Long menus lack a viewport-height constraint.                    | Retain native semantics, add dismissal and constrain overflow. Keep access to navigation while scrolling.                                                               |
| Medium        | Form enhancement already validates, focuses the first error, guards preview submission, and hands off to Formspree. Error summary gives no direct route to individual fields.        | Add a linked field-error summary and maintain it as fields are corrected. Preserve fields, transport, recipients and confirmation wording.                              |
| Medium        | Shared page layouts are sound, but page heroes, buttons and footer have different visual density from the compact homepage. Footer uses a tall stacked lockup.                       | Refine shared spacing, type, button feedback and footer proportions using approved artwork.                                                                             |
| Informational | Static HTML, canonical URLs, social artwork, sitemap filtering, local fonts, CSP and release validation already exist.                                                               | Preserve these boundaries and verify the generated output.                                                                                                              |
| Release gate  | The local portal remains unconfigured. Existing privacy copy describes a site without client login. Legal pages explicitly await review.                                             | Keep the current legal wording for owner review. Real client activation and any associated policy change need their own approved setup.                                 |

The reference site was inspected in a browser. Its opening composition uses
prominent readable typography, a decisive action and a subdued moving particle
field. These observations inform restraint and timing. Its internal framework,
rendering engine and proprietary assets are not assumed or reused.
[Reference inspected](https://antigravity.google/)

## Design direction established before implementation

- Preserve Sovereign Navy `#080e18`, Champagne `#c5a880`, Cobalt `#1d63ed`, the
  supplied M+V artwork, and the locally hosted IBM Plex families.
- Use a left-aligned, editorial hero, a smaller connected-service diagram and a
  single consistent consultation action. Maintain the existing verified Nepal,
  technology/software and education positioning.
- Follow the hero with a concise service directory, a three-part operating
  approach, sector links, engagement model navigation and consultation invitation.
  Existing detailed routes continue to carry the longer explanations.
- Keep light surfaces for reading and dark surfaces for the brand and process.
  Use rules, typography and spacing instead of decorative card containers.
- Refine shared duration/easing, surface, shadow, spacing and typography tokens.
  Conventional interactions use transforms, opacity and visible focus states.
- Enhance the service diagram with a small Canvas 2D signal field. Use the
  original static SVG as the fallback. The simulation is decorative and separate
  from the HTML links. Desktop fine-pointer interaction is optional, motion is
  finite, and reduced motion, offscreen state and page visibility stop rendering.
  CSS/SVG/Canvas suffice for this composition, so a WebGL or framework runtime is
  unnecessary.
- Keep critical copy readable before scripts execute. Finite section entrances
  start only at intersection and never hide the underlying content in CSS.

## Verification record

Baseline build and static validation passed before implementation. The baseline
homepage links 60,561 bytes of CSS before compression, across four files. HTML
is 29,557 bytes. Screenshot and measurement artifacts are retained locally under
`E:/Work/markevance1/tmp/premium-qa/`. The results below separate local
verification from hosting and field measurements.

## Implemented changes and visitor journey

The opening message retains the verified offer and target sectors. Its
consultation action now precedes the service navigator in the DOM. At
1440 × 1000, the hero measures 729 px and the body consultation action starts
at y=545. The original measurements were 945 px and y=823 respectively.
Existing homepage pipeline fragment IDs resolve to the growth summary, which
links to the detailed operating model.

The orbital motif remains on desktop. Phones receive six readable rectangular
service links. Tablets use a split composition with that static grid. Each
service directory entry now has one complete linked target containing its name,
commercial description and exploration cue. The new approach section explains
diagnosis, handoffs and evidence using existing business content. Sector links
and engagement models lead to the established detail routes.

Shared page heroes use the same editorial type treatment. Navigation stays
available while scrolling, the full supplied logo appears at phone sizes, and
the footer uses the approved horizontal lockup with more compact proportions.
Hover surfaces and button feedback use the shared palette, motion timing and
brand shadow. Existing font, container, spacing, radius and breakpoint tokens
remain the foundation of the design system.

The consultation form now provides six linked errors for an empty request.
Choosing an error focuses its field, including fields inside optional details.
Correcting a field updates the summary. The approved Formspree action, required
fields, preview guard and hosted verification handoff remain the transport
contract. The local valid-data test produced the preview warning and zero
handoff forms. Acceptance, delivery and booking are separate outcomes in the
existing integration.

The unpublished case-study and insight collections were reviewed. The homepage
uses verified process and accountability information as its credibility section.
Publication of customer evidence continues to require the existing content
approval checks.

## Motion engineering report

- The decorative field uses Canvas 2D with two orbits of 21 points. Coordinates
  follow the diagram's existing connection motif. A small interpolated cursor
  response communicates connected activity while all service links stay still.
- Rendering is capped at 30 fps and a 1.5 device-pixel ratio. A run lasts 12
  seconds, then exposes Replay motion. Pause and resume are explicit controls.
- Fine-pointer desktop, motion preference, data-saver and reported CPU capacity
  gate initialization. Mobile and tablet keep the static navigator. Layout and
  palette reads are deferred until a desktop canvas is actually needed.
  Decorative initialization starts after page load so the static page can settle.
- Intersection and page visibility suspend rendering. Resize and preference
  changes update the field. Page exit aborts listeners, disconnects observers,
  cancels frames and releases the bitmap. Back navigation reinitializes once.
- Below-fold entrances use the native Web Animations API for 550 ms translation
  changes at full opacity, preserving text contrast. Underlying content is visible in static HTML and CSS.
  Focus, reduced motion and page exit cancel these finite entrances.
- Native browser animation and Canvas 2D support the selected composition.
  The unused GSAP dependency was removed after confirming the repository had no
  imports. The legacy detailed growth story keeps its established implementation.

Pause, offscreen suspension, finite completion, back navigation and mobile
fallback were exercised in the preview. A desktop Lighthouse smoke run also used
Chromium's reduced-motion switch. System-level preference changes during an open
session were reviewed in the implementation but were not separately toggled in
the user's OS.
[Chromium switch definition](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/ui/gfx/switches.cc)

## Measured performance

Lighthouse 13.6.0 ran against the built static preview in Headless Chrome 157.
Mobile used the default 412 × 823 profile, simulated 150 ms RTT, about 1.6 Mbps
throughput and 4× CPU slowdown. Desktop used the 1350 × 940 preset. These are
local lab measurements. The baseline run reported a slow-host CPU warning.
Production network behavior, cPanel response time and field INP need live data.

| Build/page                            | Performance | Accessibility | Best practices | SEO | LCP     | TBT    | CLS    |
| ------------------------------------- | ----------- | ------------- | -------------- | --- | ------- | ------ | ------ |
| Original home, mobile, one run        | 95          | 100           | 100            | 92  | 1.408 s | 262 ms | 0      |
| Refined home, mobile, median of three | 96          | 100           | 100            | 92  | 1.398 s | 194 ms | 0      |
| Refined home, desktop                 | 100         | 100           | 100            | 92  | 0.379 s | 72 ms  | 0.0114 |
| B2B service, mobile                   | 100         | 100           | 100            | 92  | 0.910 s | 0 ms   | 0      |
| Consultation, mobile                  | 100         | 100           | 96             | 58  | 0.922 s | 18 ms  | 0      |
| Home, desktop reduced-motion run      | 100         | 100           | 100            | 92  | 0.375 s | 8 ms   | 0.0114 |

The three final-profile mobile performance scores were 98, 96 and 95. The
metrics table uses per-metric medians. An earlier implementation pass ranged
from 96 to 100. An intermediate inline-script variant scored 82–91 with long
style/layout tasks. Decorative startup was deferred until page load, and the
production build was remeasured. Those intermediate reports are retained as
`lighthouse-inline-mobile-*.json`. TBT is a lab diagnostic. Field INP was not measured.

The homepage's linked CSS decreased from 60,561 to 39,295 bytes, about 35%.
Gzipped CSS decreased from 13,132 to 9,320 bytes. The homepage motion module is
4,120 bytes raw and 1,777 bytes gzipped. The header enhancement contributes 935
inline script bytes. Homepage HTML is about 27.7 kB. The two local WOFF2 fonts
total 37,780 bytes. The portal's SDK is separate from homepage loading.

The SEO score's robots audit reports a CSP violation while trying to fetch the
file. Direct browser navigation and a separate HTTP request returned the correct
robots content with status 200. Static validation also checks the sitemap,
canonical URLs and indexing flags. The consultation page retains its existing
intentional noindex state, which lowers its SEO score further. Its best-practices
result includes a DevTools CSP issue. The resource policy remains restrictive.

The homepage measurements were repeated after the full-opacity entrance and
deferred-startup refinements. The service and consultation performance profiles preceded the inert
SVG word-separator correction. Targeted accessibility rechecks passed both
link-name and label-content-name-mismatch on the corrected homepage, portal login
and sample dashboard. The separator correction preserves the supplied artwork's
geometry and visible lettering.
The final compatibility-only fragment aliases were added after profiling.

Raw reports, profile settings, screenshots and asset counts are saved under
`E:/Work/markevance1/tmp/premium-qa/`. They are local review artifacts and excluded
from the deployment build.

## Accessibility review

Verified checks include one h1 per generated page, shared palette contrast tests,
visible focus, skip-link focus to the main element, keyboard menu activation,
Escape focus return, outside-pointer dismissal, and keyboard selection of the
last service tab on all five service pages at both test widths. Exactly one
service panel remained active after each End-key test.

The logo audit found that adjacent SVG text elements were concatenated in the
minified markup. An explicit word separator and a matching descriptive home-link
name resolve that result. The two portal brand links receive the same descriptive
name. The form's summary and field-level errors support correction without
depending on color. Navigation and primary actions meet the shared 44 px target.

Automated accessibility scores are 100 on the audited marketing pages. This is a
targeted WCAG 2.2 AA review rather than a full conformance certification. Screen
reader sessions, speech-input testing, OS preference toggling, text-spacing
overrides and physical-device checks remain manual follow-ups. Static meaningful
content was inspected in generated HTML. A separate JavaScript-disabled browser
session was not exercised.

## Responsive and functional QA

| Width | Home result                                                                               |
| ----- | ----------------------------------------------------------------------------------------- |
| 320   | Full logo and menu fit. Primary action begins around y=467. Two-column service links fit. |
| 375   | Primary action begins around y=421. Service links remain readable.                        |
| 390   | Primary action begins around y=428. Form errors, menu and skip link were exercised.       |
| 430   | Phone composition and service targets fit.                                                |
| 768   | Static service grid sits beside the copy. Hero measures about 716 px.                     |
| 1024  | Desktop service map fits with zero satellite overlaps.                                    |
| 1280  | Desktop navigation and the service map fit.                                               |
| 1440  | Editorial hero, service directory and process section were visually reviewed.             |
| 1920  | The shared maximum container controls reading width and map proportions.                  |

All nine home widths passed horizontal-overflow, service-boundary and satellite
overlap checks. Screenshots were captured at every width. Phone home captures
use 900 px height and larger home captures use 1000 px height.

The other 22 page URLs were checked at 390 × 1000 and 1440 × 1000, totaling 44
route checks. These include every service, sector, company, legal, consultation,
library, portal and 404 page. All passed horizontal-overflow and h1-count checks.
Representative service, education, process, consultation and portal states were
captured. Browser console inspection returned zero warnings and errors for the
tested preview tab. The portal check exercised its labelled sample workspace.

Browser coverage consists of the in-app desktop browser and Headless Chrome 157.
Safari, Firefox, iOS Safari, Android hardware and assistive-technology sessions
were not available in this run. Their coverage is a release follow-up.

## Major files changed in this refinement

- Homepage composition and content in
  [HomeHero](E:/Work/markevance1/src/components/home/HomeHero.astro),
  [HomeOverview](E:/Work/markevance1/src/components/home/HomeOverview.astro),
  [ServiceHub](E:/Work/markevance1/src/components/home/ServiceHub.astro),
  [HomeCTA](E:/Work/markevance1/src/components/home/HomeCTA.astro) and
  [the index route](E:/Work/markevance1/src/pages/index.astro).
- Presentation and tokens in
  [home-overview.css](E:/Work/markevance1/src/styles/home-overview.css),
  [service-hub.css](E:/Work/markevance1/src/styles/service-hub.css),
  [global.css](E:/Work/markevance1/src/styles/global.css),
  [pages.css](E:/Work/markevance1/src/styles/pages.css) and
  [tokens.css](E:/Work/markevance1/src/styles/tokens.css).
- Motion in
  [service-hub-motion.ts](E:/Work/markevance1/src/components/motion/service-hub-motion.ts)
  and [overview-motion.ts](E:/Work/markevance1/src/components/motion/overview-motion.ts).
- Shared navigation, footer and logo components under
  `E:/Work/markevance1/src/components/navigation/`,
  `E:/Work/markevance1/src/components/layout/SiteFooter.astro` and
  `E:/Work/markevance1/src/components/ui/`.
- Form summary markup and behavior in
  [ConsultationForm](E:/Work/markevance1/src/components/forms/ConsultationForm.astro)
  and [consultation-form.ts](E:/Work/markevance1/src/components/forms/consultation-form.ts).
- The two existing local portal pages receive accessible brand-link names.
  Package files record removal of unused GSAP. This report documents the audit,
  implementation and verification.

The working tree also contains the earlier portal implementation and its
configuration, route, dependency and build-validator changes. Those pre-existing
changes should be reviewed separately when selecting a publication scope.

## Build status and remaining release work

Node 24.19.0 and npm 12.0.2 were used. The project documents Node 22.12 or newer.
Astro 7.3.5 generates static output. The final checks passed Astro diagnostics,
all 30 tests, formatting, build validation and Git whitespace checks. The output
contains 22 registered pages plus 404, with local assets, metadata, CSP and
internal destinations checked. The build emits the existing Shiki/CSP warning.
Future published syntax-highlighted Markdown needs a compatible rendering review.

The dependency audit reports three high-severity packages and one moderate
package. Installed Vite 8.3.2, Undici 8.11.2 and Zod 4.6.5 belong to the existing
Astro/build dependency paths. Fast-uri 3.1.8 is in the development checker chain.
These findings need a compatible-patch review before release. The static cPanel
artifact contains generated assets rather than a Node server. Build and developer
exposure still require review. The dependency audit JSON records the individual
advisory links and ranges. Automatic dependency upgrades were outside this pass.

The combined local portal needs its account provider configured, real tenant
authorization tests and a privacy review before customer activation. Existing
privacy wording describes a website without a client login. The legal owner
should reconcile that wording with the selected publication scope. Published
client evidence, real form delivery, analytics connections and hosting behavior
require their respective approvals and verification.

## Safe cPanel release procedure after approval

1. Review the complete working-tree diff and choose the release scope, including
   the portal decision and dependency follow-up. Record an approved source commit
   in the verified `bishnupasanp/markevance-website` repository.
2. From that source revision, run the documented diagnostics, tests, formatting,
   production build and static validation. Review the resulting preview.
3. Prepare the existing `cpanel` release branch using the validated prebuilt
   `dist/`, the exact source revision file and SHA-256 manifest for every release
   asset. Follow the established release worktree workflow. The host's process
   limit makes the local prebuild part of this deployment contract.
4. After explicit publication approval, push the approved source and release
   branches. In cPanel Git Version Control choose Update from Remote, then Deploy
   HEAD Commit on `cpanel`.
5. Confirm the existing deployment task verifies hashes and creates its private
   verified backup before publishing to the established domain root. Existing
   deployment scripts, Apache configuration and account settings were reviewed
   as context for this procedure.
6. Verify production pages, HTTPS, redirects, headers, 404 status and the selected
   release scope. Test real Formspree delivery only with an approved submission.
   Record the deployed revision and verified backup for rollback if needed.

Current delivery is the local review build at
[the homepage preview](http://127.0.0.1:4340/). Publishing is a separately approved
action.
