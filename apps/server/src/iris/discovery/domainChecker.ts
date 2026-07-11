/**
 * "No official website" verification (doc §5): a real company domain
 * disqualifies; social/linktree/aggregator links count as NO website and the
 * link is kept as research material.
 */

const SOCIAL_HOSTS = ["instagram.com", "facebook.com", "linktr.ee", "linktree.com", "tiktok.com"];
const AGGREGATOR_HOSTS = [
  "ubereats.com",
  "doordash.com",
  "grubhub.com",
  "seamless.com",
  "toasttab.com",
  "clover.com",
  "square.site",
  "yelp.com",
  "google.com",
  "opentable.com",
  "resy.com",
];

export interface DomainCheck {
  hasOfficialDomain: boolean;
  instagramUrl: string | null;
  /** Social/aggregator URL kept as research source (may equal instagramUrl). */
  listingUrl: string | null;
}

export function checkDomain(websiteUri: string | null): DomainCheck {
  if (!websiteUri) return { hasOfficialDomain: false, instagramUrl: null, listingUrl: null };

  let host: string;
  try {
    host = new URL(websiteUri).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return { hasOfficialDomain: false, instagramUrl: null, listingUrl: null };
  }

  const matches = (list: string[]) => list.some((h) => host === h || host.endsWith(`.${h}`));
  if (matches(SOCIAL_HOSTS)) {
    const isIg = host.endsWith("instagram.com");
    return { hasOfficialDomain: false, instagramUrl: isIg ? websiteUri : null, listingUrl: websiteUri };
  }
  if (matches(AGGREGATOR_HOSTS)) {
    return { hasOfficialDomain: false, instagramUrl: null, listingUrl: websiteUri };
  }
  return { hasOfficialDomain: true, instagramUrl: null, listingUrl: websiteUri };
}
