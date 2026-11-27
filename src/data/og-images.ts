import type { SitePath } from '../types/site.ts';

// Social share cards (1200x630) from the "Quiet Convergence" plate series.
// Pages without an entry fall back to the square brand image.
export interface OgImage {
  src: string;
  alt: string;
}

const card = (slug: string, subject: string): OgImage => ({
  src: `/images/og/${slug}.png`,
  alt: `Markevance: ${subject}. Many fine lines converge into one gold diamond marked Qualified, and a few blue lines rise to the right.`,
});

export const ogImageWidth = 1200;
export const ogImageHeight = 630;

export const ogImages: Readonly<Partial<Record<SitePath, OgImage>>> = {
  '/': card('home', 'Turn marketing into qualified pipeline'),
  '/services/b2b-lead-generation/': card(
    'b2b-lead-generation',
    'B2B Lead Generation',
  ),
  '/services/paid-acquisition/': card('paid-acquisition', 'Paid Acquisition'),
  '/services/seo-aeo-geo/': card('seo-aeo-geo', 'SEO + AEO + GEO'),
  '/services/fractional-sdr/': card('fractional-sdr', 'Fractional SDR'),
  '/services/crm-automation/': card('crm-automation', 'CRM & Automation'),
  '/industries/technology-software/': card(
    'technology-software',
    'Technology & Software',
  ),
  '/industries/education/': card('education', 'Education'),
  // Insights reuse the plate closest to their subject.
  '/insights/b2b-software-growth-motion-nepal/': card(
    'technology-software',
    'Free trial or sales-led demo for B2B software in Nepal',
  ),
  '/insights/evidence-led-content-ai-search/': card(
    'seo-aeo-geo',
    'Evidence-led content for AI search',
  ),
  '/insights/student-enquiry-to-admission-funnel/': card(
    'education',
    'Student enquiry to admission',
  ),
};
