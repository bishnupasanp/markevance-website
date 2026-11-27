# Handoff Spec: Markevance website redesign ("Navy Ledger")

> **Status (26 Nov 2026): superseded in part.** The owner's `MARKEVANCE_WEBSITE_SEO_GEO_HANDOFF.md` (Google Drive) now governs. Where this spec differs, the handoff wins: Geist + Geist Mono replace IBM Plex and the Georgia italic accent; corners are 0–4px (no pill buttons); no section eyebrows; `/contact/` stays noindex, follow; Insights and Client portal leave the top nav. The homepage was rebuilt to the handoff's seven-section order. See `docs/audit-implementation-report.md` § 12.

Design source: Design canvas "Markevance website redesign", https://claude.ai/artifact/YANx3mVD1Q55mKKvB2es18
Artboards: `Main` (homepage, 1440 desktop), `Service` (Fractional SDR service page, 1440), `HomeMobile` (homepage, 390).
Stack: Astro 7 static, Tailwind 4, hand-written CSS in `src/styles/*.css`. No new dependencies.

## Overview

This redesign replaces the generative line-art "plates" (`public/images/plates/*.svg`, the `.plate-figure` hero visuals and the CTA-band `::before` backgrounds) with a product-like visual language. The visuals now show what Markevance actually delivers: an enquiry moving through qualification to a booked meeting, and the meeting brief a client's team receives.

The design does three jobs:

1. It restores the full-bleed Himalayan horizon hero exactly as the live site implements it.
2. It makes the five services and three engagement models visible without interaction.
3. It gives every page two conversion paths:
   - **Book a Growth Consultation**, the primary path, in Cobalt.
   - **WhatsApp**, the talk-now path, as an outline button or text link.

There are no invented metrics, clients or prices. The two illustrative cards are labelled "Illustrative" or "Template", and they use bracketed placeholders.

## Layout

| Property            | Value                                                                                 | Notes                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Container           | `max-width: 1240px`, `padding-inline: 40px` (desktop) / `20px` (≤600px)               | Same as `Container.astro`. Keep `--space-gutter` if it already resolves close.                                        |
| Section rhythm      | 96px vertical on major sections, 88px on secondary sections, 104px on the closing CTA | Mobile: 48px (56px for the CTA).                                                                                      |
| Two-column split    | `grid-template-columns: minmax(0,.8fr) minmax(0,1.2fr); gap: 72px`                    | Used for title + list sections: services, include, FAQ, founder.                                                      |
| Even split          | `1fr 1fr; gap: 72px`                                                                  | Used for the hero on the service page, the enquiry strip, and measure + boundary.                                     |
| Three columns       | `repeat(3, minmax(0,1fr))` divided by 1px rules                                       | Engagement models and insights. These are ruled columns, not cards; that avoids the "three equal cards" anti-pattern. |
| Surface alternation | Navy (`#080E18`) ↔ Alabaster (`#F8F9FA`)                                              | Navy: hero, models, closing CTA, footer. Alabaster: everything between them, divided by 1px `#E3E7ED` top borders.    |

## Design tokens used

All of these tokens already exist, apart from the three marked **new**. Reference the CSS variables, not the hex values.

| Token                            | Value                                         | Usage                                                                                                                                                    |
| -------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--color-brand`                  | #1D63ED                                       | Primary CTA background, arrows ↗, active-nav underline, step 4 dot.                                                                                      |
| `--color-brand-hover`            | #1854CC                                       | Primary CTA hover.                                                                                                                                       |
| `--color-background-dark`        | #080E18                                       | Navy sections, step dots 1–2, founder monogram tile.                                                                                                     |
| `--color-surface-dark`           | #121C2B                                       | Service-hero figure frame.                                                                                                                               |
| `--color-border`                 | #263246                                       | Rules on navy.                                                                                                                                           |
| `--color-background-light`       | #F8F9FA                                       | Alabaster sections, the illustrative cards.                                                                                                              |
| `--color-border-light`           | #D8DFE8                                       | List rules on alabaster.                                                                                                                                 |
| `--color-text-secondary`         | #485569                                       | Secondary copy on alabaster (7.4:1).                                                                                                                     |
| `--color-text-muted-dark`        | #8692A6                                       | Meta text on navy (6.1:1).                                                                                                                               |
| `--color-accent-prestige`        | #C5A880                                       | Only for the QUALIFIED tag border, eyebrow labels on navy, and the step 3 dot.                                                                           |
| **new** `--color-qualified-bg`   | #F3EBDD                                       | QUALIFIED pill fill.                                                                                                                                     |
| **new** `--color-qualified-text` | #6B5330                                       | QUALIFIED pill text (6.6:1 on the fill).                                                                                                                 |
| **new** `--color-link-strong`    | #1D4FC4                                       | Text links and eyebrows on alabaster. #1D63ED is 4.9:1 on #F8F9FA; #1D4FC4 gives margin at small sizes.                                                  |
| `--font-sans`                    | IBM Plex Sans 400/500/600                     | All UI and body text.                                                                                                                                    |
| `--font-mono`                    | IBM Plex Mono 400/500                         | Eyebrows, step numbers, list tags. Uppercase, letter-spacing .10–.14em.                                                                                  |
| `.homepage em` stack             | Georgia, 'Times New Roman', serif, italic 400 | Accent phrase in H1/H2: "qualified pipeline.", "stall?", "by design.", "growth priority?". This is the existing implemented stack; do not add a webfont. |
| `--radius-control` (pill)        | 999px / 1.65rem                               | All buttons. These keep the implemented pill shape.                                                                                                      |
| `--radius-card`                  | 0.75rem                                       | Illustrative cards.                                                                                                                                      |
| `--radius-panel`                 | 1rem                                          | Service figure frame, boundary panel, industry images (14px on the canvas is close enough).                                                              |

### Type scale

| Role                 | Desktop                                                                          | Mobile    | Weight / tracking          |
| -------------------- | -------------------------------------------------------------------------------- | --------- | -------------------------- |
| Home H1              | clamp(3.6rem, 6.65vw, 6.7rem) (keep the existing value; it renders 92px at 1440) | 42px      | 500 / -0.055em, lh .98     |
| Service H1           | 64px                                                                             | 40px      | 500 / -0.035em             |
| Service subhead (em) | 30px italic serif                                                                | 22px      | 400                        |
| H2 section           | 48px (secondary 40px, sub 32px)                                                  | 32px      | 500 / -0.03em, lh 1.05–1.1 |
| CTA H2               | 60px home / 52px service                                                         | 38px      | 500 / -0.035em             |
| Lead                 | 19–20px / lh 1.55                                                                | 17px      | 400                        |
| Body                 | 15–17px / lh 1.6                                                                 | 15–16px   | 400                        |
| Eyebrow              | 12px mono                                                                        | 11px mono | uppercase, .14em           |

## Components

| Component             | File (existing → change)                                                                   | Props                                                                   | Notes                                                                                                                                                                                                                                                                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Horizon hero          | `home/HomeHero.astro` (keep)                                                               | none                                                                    | No structural change. The header sits over the image with a `1px #ffffff26` bottom rule. Keep the existing gradient scrim and stage nav; the "Qualify" stage label takes `#F2D8B3`.                                                                                                                                                                 |
| Enquiry strip         | `home/HomeOverview.astro` → new `<section class="studio-enquiry">` directly after the hero | none                                                                    | Left column: H2 "Every enquiry gets an owner and a next step." plus three statements, each with a 2px **top** rule (Cobalt / Champagne / Border). Right column: the `EnquiryCard`.                                                                                                                                                                  |
| `EnquiryCard`         | new `components/ui/EnquiryCard.astro`                                                      | `steps: {label, owner, qualified?, handoff?}[]`, `label="Illustrative"` | An `<ol>` of five rows on alabaster with a 1px border. Grid: 28px number, label, owner. The QUALIFIED pill appears on step 3. Step 5 ("Demo, pricing and close" / "Your team") is set in `--color-link-strong`, weight 600. The copy is fixed; it is not data-driven.                                                                               |
| Service list          | `HomeOverview.astro` `.service-list` (exists)                                              | from `services.ts`                                                      | Row grid is `120px tag                                                                                                                                                                                                                                                                                                                              | name + summary | 28px ↗`; name 22px/500. Tag = goal: DEMAND / INTEREST / QUALIFY / DEVELOP. The QUALIFY tag uses `#8A6A3A`. The whole row is the link. |
| Engagement models     | `.studio-models` (exists)                                                                  | `engagementModels`                                                      | Restyle as ruled columns on navy: the number + type in mono, a 26px name, a "Typical scope" eyebrow in Champagne, and the scope as plain lines, not bullets. No prices.                                                                                                                                                                             |
| Industry tiles        | existing image tiles                                                                       | none                                                                    | Two columns with 340px image height and the copy below the image, not overlaid.                                                                                                                                                                                                                                                                     |
| Founder block         | `CompanyPage.astro` founder block → reuse on home                                          | `founder` from `site.ts`                                                | A 120px navy tile with the monogram (no photo is supplied), the name, role and verified bio, and an "About Markevance →" link.                                                                                                                                                                                                                      |
| Insights list         | `.insight-list` (exists)                                                                   | latest 3                                                                | Three ruled columns, each with a mono category and a 20px title.                                                                                                                                                                                                                                                                                    |
| CTA band              | `HomeCTA.astro`, `PageCTA.astro`                                                           | `topic`                                                                 | Navy, two columns: H2 with the em phrase, then lead + Book + WhatsApp outline. **Remove the `::before` plate background.**                                                                                                                                                                                                                          |
| `MeetingBrief` figure | new `components/ui/MeetingBrief.astro` used in `ServicePage.astro` `slot="visual"`         | `label`, `fields: {term, value, emphasis?}[]`                           | Replaces `.plate-figure`. A `<figure>` with a `<dl>` of Account / Contact / Why now / Fit / Next step, plus a figcaption: "Template: what your team receives with every booked meeting." Use it only on Fractional SDR, B2B Lead Generation and CRM & Automation. Other services drop the visual and run the hero copy full-width (see Edge cases). |
| Process steps         | `ServiceExplainer.astro`                                                                   | `service.process`                                                       | Four columns, each with a 36px numbered dot and a 1px connector line. The dot is navy, except "Qualify", which is Champagne, and the last step, which is Cobalt.                                                                                                                                                                                    |
| Boundary panel        | `ServicePage.astro` "What we don't promise"                                                | `service.outcomes`, `service.boundary`                                  | A navy panel at `--radius-panel` beside the measures list. It replaces the current block. This is not a left-border callout.                                                                                                                                                                                                                        |
| FAQ                   | `ServiceFAQ.astro` (exists)                                                                | `serviceQuestions`                                                      | `<details>`/`<summary>` with a +/− glyph in Cobalt and the first item open. Keep the FAQPage JSON-LD.                                                                                                                                                                                                                                               |
| Mobile action bar     | new `components/ui/MobileActionBar.astro` in `BaseLayout` (public pages only)              | `topic?`                                                                | `position: sticky; bottom: 0` at ≤600px only. Grid 1.4fr / 1fr with buttons "Book consultation" and "WhatsApp" at 48px. Hidden on `/book-consultation/`, `/contact/` and portal routes.                                                                                                                                                             |

## States and interactions

| Element                    | State         | Behavior                                                                                                    |
| -------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------- |
| Primary CTA (pill, Cobalt) | Hover         | Background `--color-brand-hover`, `translateY(-2px)`, 200ms (this is the existing `.studio-action`).        |
|                            | Focus-visible | 3px outline: `#E9CFA6` on navy, `--color-brand` on alabaster; offset 4px.                                   |
|                            | Active        | No translate; same colour as hover.                                                                         |
| Outline CTA (WhatsApp)     | Default       | 1px `#3A4A63` border on navy; on the hero image, `#ffffff66` over a `#07162b80` fill.                       |
|                            | Hover         | Border `#F8F9FA`. The text does not change.                                                                 |
| Service row                | Hover         | Name text gets an underline with a 0.3em offset; ↗ shifts 2px up and right (150ms). The row stays one link. |
| Nav link                   | Current page  | 2px Cobalt bottom border (service page: "Solutions").                                                       |
| FAQ summary                | Open / closed | The glyph swaps between − and +. No height animation (native `<details>`).                                  |
| Industry tile              | Hover         | Image `scale(1.02)` inside `overflow: hidden`, 400ms. Disabled under reduced motion.                        |
| WhatsApp links             | Click         | Open `whatsappLink(topic)` in a new tab (`rel="noreferrer"`) and fire `whatsapp_click` (already wired).     |
| Primary CTA                | Click         | Fires `primary_cta_click` (already wired).                                                                  |

## Responsive behavior

| Breakpoint          | Changes                                                                                                                                                                                                                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Desktop (>1024px)   | As drawn on the 1440 artboards.                                                                                                                                                                                                                                                                                                                              |
| Tablet (601–1024px) | Two-column splits stack (title above content). Models and insights become a single column with horizontal rules. Industry tiles stay two-up at 260px height. The hero stage nav wraps to 3 + 2. The header collapses to the existing menu button below 900px.                                                                                                |
| Mobile (≤600px)     | As drawn on `HomeMobile`. The hero uses `himalayan-horizon-small.webp` with a vertical scrim, and its CTAs go full-width at 52px. The EnquiryCard moves below the three statements. Service rows show the tag above the name and hide the summary. The sticky action bar is shown, and the footer gets 104px bottom padding so the bar never covers content. |

## Edge cases

- **Services without a fitting visual** (Paid Acquisition, SEO + AEO + GEO): no `slot="visual"`. The hero copy spans 8 of 12 columns. Do not fall back to plates.
- **Long service names or summaries:** names wrap freely. Summaries cap at about 110 characters in data; do not truncate with an ellipsis.
- **Empty insights collection:** hide the section entirely rather than showing an empty state.
- **Fewer than 3 insights:** keep the 3-column grid and leave the remaining columns empty.
- **Missing image or slow connection:** the hero keeps `background: #091a30`, so the text stays legible before the image loads. The image keeps `fetchpriority="high"`; industry images use `loading="lazy"` with explicit width and height.
- **GA4 unset:** CTAs work identically; tracking is inert.
- **Nepali or longer strings:** every container uses `min-width: 0` and has no fixed heights on text. The EnquiryCard owner column is `auto`, so it grows.
- **Dark/light theme:** navy sections are fixed in both modes, as the hero is today. Alabaster sections follow the existing light/dark token swap; verify the QUALIFIED pill in dark mode, where its fill becomes `#2A2418` and its text `#E7C99D`.

## Animation / motion

| Element        | Trigger   | Animation                 | Duration | Easing   |
| -------------- | --------- | ------------------------- | -------- | -------- |
| Hero image     | Load      | Existing `horizon-settle` | 1.1s     | ease-out |
| Primary CTA    | Hover     | translateY(-2px)          | 200ms    | ease     |
| Service ↗      | Row hover | translate(2px,-2px)       | 150ms    | ease-out |
| Industry image | Hover     | scale(1.02)               | 400ms    | ease-out |

All of these sit behind `@media (prefers-reduced-motion: no-preference)`. Add no scroll-triggered reveals.

## Accessibility notes

- **Landmarks and headings:**
  - Each page has one `<h1>`, and section H2s keep `aria-labelledby`.
  - The EnquiryCard is an `<ol>`; MeetingBrief is a `<figure>` with a `<dl>` and a visible figcaption.
- **Focus order:**
  - Header: logo, then nav, Client portal and Book.
  - Hero: Book, Explore solutions, WhatsApp, then the stage nav.
  - The rest follows source order.
  - The sticky bar comes last in the DOM, so it doesn't interrupt reading order.
- **Accessible names and decoration:**
  - The mobile menu button has `aria-label="Open menu"` and `aria-expanded`.
  - The ↗ glyphs are `aria-hidden`.
  - Decorative images (the hero and the monogram tile) have `alt=""`.
- **Contrast:**
  - Every pairing above is ≥4.5:1, apart from the hero on-image text, which relies on the existing scrim.
  - Re-run axe in light and dark after the change; the target stays at 0 violations.
- **Sizing:**
  - Touch targets are ≥44px everywhere: summary rows, stage links, footer links on mobile (pad to 44px).
  - The page reflows with no horizontal scroll at 320px.

## Implementation checklist

1. Remove the `.plate-figure` usage from `ServicePage.astro` and `insights/[slug].astro`, and remove the `::before` plate backgrounds from `.page-band.page-cta` and `.studio-contact`. Leave `public/images/plates/` in place until the owner approves deletion.
2. Add `EnquiryCard`, `MeetingBrief` and `MobileActionBar`, and the three new tokens.
3. Restyle the service list, models, insights, CTA band, process steps, boundary panel and FAQ as specified.
4. Run `npm run check`, `test`, `format` and `validate:build`, then axe in both themes and a 390px horizontal-scroll check.
