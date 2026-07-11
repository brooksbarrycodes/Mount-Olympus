/**
 * Audit a restaurant's own website in a single fetch: pull a contact email AND
 * score how stale/neglected the site looks. Staleness = the opportunity — a
 * tired site is a business likely to want a rebuild. Reasons are human-readable
 * and flow into the email pitch so outreach can name the specific gap.
 *
 * ponytail: cheap on-page heuristics only (no headless browser). Wayback CDX for
 * a true "last updated" date is the upgrade path if these prove too noisy.
 */
import { extractEmailFromHtml } from "./emailFinder.ts";

export interface SiteAudit {
  reachable: boolean;
  email: string | null;
  /** Human-readable staleness/opportunity reasons (empty = healthy site). */
  reasons: string[];
  /** True when the site is stale enough to be worth pitching. */
  stale: boolean;
}

// Strong menu-link patterns (avoid matching a hamburger-nav "menu" icon).
const MENU_RE = /(our|food|dinner|lunch|drink|full|view|see)\s*(-|\s)?menu|menu\.pdf|href="[^"]*menu/i;
const VIEWPORT_RE = /<meta[^>]+name=["']viewport["']/i;
const DATED_BUILDER_RE = /(wix\.com|parastorage\.com|weebly\.com|godaddy|websitebuilder|frontpage|homestead\.com)/i;
const COPYRIGHT_RE = /(?:©|&copy;|copyright)\s*.{0,12}?(20\d{2})/gi;

function auditHtml(html: string, url: string): { reasons: string[]; stale: boolean } {
  const strong: string[] = [];
  const weak: string[] = [];

  if (!MENU_RE.test(html)) strong.push("their menu isn't on their own website");
  if (!VIEWPORT_RE.test(html)) strong.push("the site isn't mobile-friendly");

  // Oldest copyright year on the page — a stale footer year signals neglect.
  let oldestYear = 0;
  for (const m of html.matchAll(COPYRIGHT_RE)) {
    const y = Number(m[1]);
    if (y && (oldestYear === 0 || y < oldestYear)) oldestYear = y;
  }
  const thisYear = new Date().getFullYear();
  if (oldestYear && oldestYear <= thisYear - 3) weak.push(`the site looks unmaintained (© ${oldestYear})`);
  if (DATED_BUILDER_RE.test(html)) weak.push("it's built on a dated website builder");
  if (/^http:\/\//i.test(url)) weak.push("the site isn't secure (no HTTPS)");

  const reasons = [...strong, ...weak];
  // Target if there's a strong gap, or a couple of weaker ones stacking up.
  const stale = strong.length >= 1 || weak.length >= 2;
  return { reasons, stale };
}

export async function auditSite(url: string): Promise<SiteAudit> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "user-agent": "Mozilla/5.0 (compatible; OlympusIris/1.0)" },
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { reachable: false, email: null, reasons: ["their website is broken/unreachable"], stale: true };
    }
    const html = (await res.text()).slice(0, 500_000);
    const { reasons, stale } = auditHtml(html, url);
    let host: string | undefined;
    try {
      host = new URL(url).hostname;
    } catch {
      host = undefined;
    }
    return { reachable: true, email: extractEmailFromHtml(html, host), reasons, stale };
  } catch {
    return { reachable: false, email: null, reasons: ["their website is broken/unreachable"], stale: true };
  }
}
