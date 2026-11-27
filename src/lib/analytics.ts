import { analyticsEventNames } from '../types/analytics.ts';
import type {
  AnalyticsAdapter,
  AnalyticsEvent,
  AnalyticsEventName,
  AnalyticsPlacement,
} from '../types/analytics.ts';

// consultation_form_submitted is deliberately not gated here: it records a
// validated request handed to Formspree verification, not confirmed receipt.
const conversionEvents: readonly AnalyticsEventName[] = [
  'contact_form_submitted',
  'consultation_booked',
  'newsletter_signup',
];
const placements: readonly AnalyticsPlacement[] = [
  'header',
  'footer',
  'page',
  'form',
];

export function createAnalytics(initialAdapter?: AnalyticsAdapter) {
  let consent = false;
  let adapter = initialAdapter;
  return {
    setAdapter(next: AnalyticsAdapter): void {
      adapter = next;
    },
    setConsent(granted: boolean): void {
      consent = granted;
    },
    track(event: AnalyticsEvent): boolean {
      if (!consent || !adapter || !analyticsEventNames.includes(event.name))
        return false;
      if (conversionEvents.includes(event.name) && event.confirmed !== true)
        return false;
      // Copy only approved enum fields: no names, emails, phones, URLs or free text.
      const safeEvent: AnalyticsEvent = { name: event.name };
      if (event.placement && placements.includes(event.placement))
        safeEvent.placement = event.placement;
      if (event.confirmed === true) safeEvent.confirmed = true;
      try {
        adapter(Object.freeze(safeEvent));
        return true;
      } catch {
        return false;
      }
    },
  };
}

// The GA4 adapter is attached only when PUBLIC_GA4_MEASUREMENT_ID is set at
// build time and the visitor consents (see src/lib/ga4.ts).
export const analytics = createAnalytics();
