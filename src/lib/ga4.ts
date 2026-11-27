import { analytics } from './analytics.ts';
import type {
  AnalyticsEventName,
  AnalyticsPlacement,
} from '../types/analytics.ts';

// Consent-gated GA4. This module is only shipped when
// PUBLIC_GA4_MEASUREMENT_ID is set: ConsentAnalytics.astro is not rendered
// otherwise. The loader URL comes from the server-rendered banner, so the
// bundle itself contains no third-party host names.
const STORAGE_KEY = 'markevance-analytics-consent';
const forwarded: readonly AnalyticsEventName[] = [
  'consultation_form_submitted',
  'whatsapp_click',
  'primary_cta_click',
];
type Choice = 'granted' | 'denied';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function readChoice(): Choice | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    return null;
  }
}

function saveChoice(choice: Choice): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Storage unavailable: the choice applies to this page view only.
  }
}

function loadGa4(id: string, loaderURL: string): void {
  if (window.gtag) return;
  window.dataLayer = window.dataLayer ?? [];
  window.gtag = function gtag() {
    // gtag.js reads the arguments object itself.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments);
  };
  window.gtag('js', new Date());
  // Page views use path only; query strings are never sent.
  window.gtag('config', id, {
    page_location: `${window.location.origin}${window.location.pathname}`,
  });
  const script = document.createElement('script');
  script.async = true;
  script.src = `${loaderURL}?id=${encodeURIComponent(id)}`;
  document.head.append(script);
}

function placementOf(element: Element): AnalyticsPlacement {
  if (element.closest('header')) return 'header';
  if (element.closest('footer')) return 'footer';
  if (element.closest('form')) return 'form';
  return 'page';
}

function trackClicks(): void {
  document.addEventListener('click', (event) => {
    const link = (event.target as Element | null)?.closest('a[href]');
    if (!link) return;
    const href = link.getAttribute('href') ?? '';
    const placement = placementOf(link);
    if (href.startsWith('/book-consultation'))
      analytics.track({ name: 'primary_cta_click', placement });
    else if (href.startsWith('https://wa.me/'))
      analytics.track({ name: 'whatsapp_click', placement });
  });
}

export function initConsentAnalytics(): void {
  const banner = document.querySelector<HTMLElement>('[data-consent-banner]');
  const id = banner?.dataset.measurementId;
  const loader = banner?.dataset.loader;
  if (!banner || !id || !loader) return;

  // Only event names and an enum placement leave the page.
  analytics.setAdapter((event) => {
    if (!forwarded.includes(event.name)) return;
    window.gtag?.('event', event.name, {
      ...(event.placement ? { placement: event.placement } : {}),
    });
  });
  const grant = () => {
    analytics.setConsent(true);
    loadGa4(id, loader);
  };

  const choice = readChoice();
  if (choice === 'granted') grant();
  else if (choice === null) banner.hidden = false;

  banner.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest<HTMLElement>(
      '[data-consent]',
    );
    if (!button) return;
    const value: Choice =
      button.dataset.consent === 'grant' ? 'granted' : 'denied';
    saveChoice(value);
    if (value === 'granted') grant();
    banner.hidden = true;
  });
  trackClicks();
}
