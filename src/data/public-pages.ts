import type { SitePath } from '../types/site.ts';

interface PublicPageMetadata {
  title: string;
  headline: string;
  eyebrow: string;
  description: string;
  intro: string;
}

export const publicPages = {
  '/services/': {
    title: 'Growth Marketing & Sales Development Services',
    headline: 'Find the right service for your next stage.',
    eyebrow: 'SOLUTIONS',
    description:
      'Explore Markevance’s connected growth marketing and sales-development capabilities, from demand generation and lead capture to qualification and measurement.',
    intro:
      'Find buyers, qualify enquiries and give your sales team a clear next step. Choose the support that fits the gap in your pipeline.',
  },
  '/industries/': {
    title: 'Technology & Education Growth Marketing',
    headline: 'Two industries. Two buying journeys.',
    eyebrow: 'INDUSTRIES',
    description:
      'Growth marketing and sales development for technology, software and education businesses in Nepal, with distinct buying and enquiry-to-admission journeys.',
    intro:
      'Explore how we help software teams reach buyers and education providers turn student interest into admissions conversations.',
  },
  '/how-we-work/': {
    title: 'How We Work: The Markevance Growth System',
    headline: 'From first contact to sales handoff.',
    eyebrow: 'HOW WE WORK',
    description:
      'How Markevance connects discovery, strategy, demand generation, lead capture, qualification, sales development and measurement in one growth system.',
    intro:
      'Follow a buyer through the stages below to see what we do, what your team owns and how progress is measured.',
  },
  '/about/': {
    title: 'About Markevance: Growth Marketing + Sales Development',
    headline: 'Marketing and sales, working together.',
    eyebrow: 'ABOUT MARKEVANCE',
    description:
      'Markevance is a Nepal-first growth marketing and sales-development business focused on connected customer acquisition for technology, software and education.',
    intro:
      'Markevance helps technology and education businesses in Nepal turn market interest into conversations their teams can follow up.',
  },
  '/contact/': {
    title: 'Contact Markevance',
    headline: 'Let’s talk about your next step.',
    eyebrow: 'CONTACT',
    description:
      'Email or WhatsApp Markevance, or read what to prepare for a growth marketing and sales-development consultation.',
    intro:
      'Reach us directly or share a brief so we can prepare for a consultation.',
  },
  '/insights/': {
    title: 'Markevance Insights: Growth, Search & Sales Development',
    headline: 'Notes on finding and keeping buyers.',
    eyebrow: 'MARKEVANCE INSIGHTS',
    description:
      'The Markevance editorial focus: B2B growth, technology marketing, education, search visibility and sales development. Verified articles will appear as they are ready.',
    intro:
      'Explore our focus areas in search, lead generation and sales development.',
  },
  '/case-studies/': {
    title: 'Markevance Case Studies & Evidence Standards',
    headline: 'The work behind the results.',
    eyebrow: 'CASE STUDIES',
    description:
      'Markevance’s standards for publishing verified case studies: situation, strategy, execution, timeframe, measurable evidence, permissions and limitations.',
    intro:
      'A useful case study connects the original business problem to the work performed and the result that can be supported. Client permission and reliable evidence come before publication.',
  },
  '/thank-you/': {
    title: 'Consultation Request Status',
    headline: 'Check your consultation request.',
    eyebrow: 'REQUEST STATUS',
    description:
      'Visiting this page does not confirm a consultation request, subscription or booking. Complete verification with Formspree to submit your request.',
    intro:
      'Formspree shows the confirmation after you complete verification. If you haven’t submitted the form, you can start your brief below.',
  },
} satisfies Partial<Record<SitePath, PublicPageMetadata>>;

export function getPublicPage(path: SitePath): PublicPageMetadata | undefined {
  return Object.entries(publicPages).find(([key]) => key === path)?.[1];
}
