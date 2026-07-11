/**
 * Best-effort email extraction from a page's HTML. Neither Google Places nor
 * Yelp Fusion expose contact emails, so fetch-and-regex is the only automated
 * source in v1. Used for the business's own site (siteAudit) and, for businesses
 * with no real site, their social/aggregator listing page.
 *
 * The naive "first email on the page" is usually wrong — restaurant sites embed
 * font-license emails (Google Fonts designers) and "site built by…" web-dev
 * credits. So we rank: an email on the business's OWN domain wins; else a normal
 * free-provider inbox; an unknown third-party custom domain is rejected (that's
 * the developer/foundry, not the restaurant).
 * ponytail: regex + domain ranking; upgrade path is an enrichment API (Hunter.io).
 */

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const JUNK_EXT = /\.(png|jpg|jpeg|gif|webp|svg|css|js)$/i;

// Placeholder inboxes shipped in website-builder templates.
const PLACEHOLDER_DOMAINS = new Set([
  "domain.com", "email.com", "mysite.com", "mystore.com", "example.com", "example.org",
  "yourdomain.com", "yoursite.com", "test.com", "sentry.io", "wixpress.com", "schema.org",
]);
// Free consumer mail providers — a real small business often uses one of these.
const FREE_PROVIDERS = new Set([
  "gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "aol.com", "icloud.com", "me.com",
  "comcast.net", "live.com", "msn.com", "sbcglobal.net", "verizon.net", "att.net", "protonmail.com",
]);
// Specific free-provider addresses that are actually embedded tooling, not businesses.
const JUNK_ADDRESSES = new Set(["impallari@gmail.com"]); // Google Fonts designer, in CSS licenses

const domainOf = (email: string): string => email.split("@")[1] ?? "";

/**
 * Pick the most likely business email from a page. `siteHost` is the host of the
 * page being scraped; an email on that same domain is strongly preferred.
 */
export function extractEmailFromHtml(html: string, siteHost?: string): string | null {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of html.match(EMAIL_RE) ?? []) {
    const email = raw.toLowerCase();
    if (seen.has(email)) continue;
    seen.add(email);
    if (JUNK_EXT.test(email)) continue;
    if (JUNK_ADDRESSES.has(email)) continue;
    const d = domainOf(email);
    if (!d || PLACEHOLDER_DOMAINS.has(d)) continue;
    clean.push(email);
  }

  const host = siteHost?.replace(/^www\./, "").toLowerCase();
  if (host) {
    const sameDomain = clean.find((e) => domainOf(e) === host);
    if (sameDomain) return sameDomain;
  }
  // No on-domain email — accept a normal free-provider inbox; reject unknown
  // third-party custom domains (those are the web developer or font foundry).
  return clean.find((e) => FREE_PROVIDERS.has(domainOf(e))) ?? null;
}

function hostOf(url: string): string | undefined {
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
}

export async function findEmailOnPage(url: string | null): Promise<string | null> {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  // Instagram blocks anonymous scraping — don't bother (and stay off ToS thin ice).
  if (/instagram\.com/i.test(url)) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "user-agent": "Mozilla/5.0 (compatible; OlympusIris/1.0)" },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 500_000);
    return extractEmailFromHtml(html, hostOf(url));
  } catch {
    return null;
  }
}
