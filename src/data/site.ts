import type { SiteIdentity } from '../types/site.ts';

export const siteConfig = {
  name: 'Markevance',
  wordmark: 'MARKEVANCE',
  origin: 'https://markevance.com',
  language: 'en',
  locale: 'en_US',
  title: 'Markevance | B2B Growth Marketing Agency in Kathmandu, Nepal',
  description:
    'Markevance is a Growth Marketing and Sales Development company in Kathmandu, Nepal serving B2B technology, software, and education businesses.',
  tagline: 'Create demand. Build pipeline. Advance growth.',
  positioning: 'Growth Marketing + Sales Development',
} as const satisfies SiteIdentity;

// Verified owner facts used in structured data (owner brief, 26 Nov 2026).
// Intentionally omitted until the owner supplies them: postal address,
// founding date and sameAs profile URLs. Add them here when verified.
export const founder = {
  name: 'Bishnu Nakarmi',
  jobTitle: 'Founder',
  bio: 'Digital marketer and entrepreneur with nine years of experience across content strategy, paid advertising, SEO, operations, and business development. Based in Kathmandu, Nepal.',
} as const;

export const areaServed = ['Nepal'] as const;

// Approved for public display.
export const whatsapp = {
  display: '+977\u00a09815515225', // non-breaking space: never wraps
  href: 'https://wa.me/9779815515225',
} as const;

// WhatsApp link with a prefilled first message naming the topic, so the
// conversation starts with context. Only the page topic is included.
export function whatsappLink(topic?: string): string {
  const text = topic
    ? `Hi Markevance, I'd like to talk about ${topic}.`
    : "Hi Markevance, I'd like to talk about our pipeline.";
  return `${whatsapp.href}?text=${encodeURIComponent(text)}`;
}
