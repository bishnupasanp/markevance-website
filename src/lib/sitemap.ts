import { routes } from '../data/routes.ts';
import { siteConfig } from '../data/site.ts';

// Insight articles are generated from the content collection only when
// published, so a single-segment slug under /insights/ is an article page.
export const insightArticlePath = /^\/insights\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/;

export function isIndexableURL(value: string): boolean {
  const url = new URL(value);
  return (
    url.origin === siteConfig.origin &&
    url.search === '' &&
    url.hash === '' &&
    (routes.some((route) => route.indexable && route.path === url.pathname) ||
      insightArticlePath.test(url.pathname))
  );
}

export const hasIndexablePages = routes.some((route) => route.indexable);
