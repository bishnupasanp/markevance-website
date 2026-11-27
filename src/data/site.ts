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

// "Ask an AI about Markevance": plain outbound links that open each assistant
// with a neutral, prefilled question. No scripts, tracking or page data are
// sent; only this fixed question appears in the URL. Gemini does not accept a
// prefilled question, so its link opens Gemini and the page copies the
// question to the clipboard for the visitor to paste.
export const askAiQuestion =
  'Tell me about Markevance (https://markevance.com), a growth marketing and sales development company in Kathmandu, Nepal. What services do they offer, who are they a good fit for, and how do they work with clients?';

export interface AskAiLink {
  readonly label: string;
  readonly href: string;
  readonly copiesQuestion: boolean;
}

export function askAiLinks(
  question: string = askAiQuestion,
): readonly AskAiLink[] {
  const q = encodeURIComponent(question);
  const prefilled = (label: string, href: string): AskAiLink => ({
    label,
    href,
    copiesQuestion: false,
  });
  return [
    prefilled('ChatGPT', `https://chatgpt.com/?q=${q}`),
    {
      label: 'Gemini',
      href: 'https://gemini.google.com/app',
      copiesQuestion: true,
    },
    prefilled('Google AI Mode', `https://www.google.com/search?udm=50&q=${q}`),
    prefilled('Perplexity', `https://www.perplexity.ai/search?q=${q}`),
    prefilled('Claude', `https://claude.ai/new?q=${q}`),
    prefilled('Copilot', `https://copilot.microsoft.com/?q=${q}`),
    prefilled('Grok', `https://grok.com/?q=${q}`),
  ];
}
