import { recordCost } from "../../treasury/ledger.ts";
import { irisPlacesConfigured } from "../../config.ts";
import { insertDisqualified, insertLead, leadExistsByPlaceId } from "../storage/repositories.ts";
import { NICE_TOWN_ZIPS } from "./niceTowns.ts";
import { scanZip, type PlaceCandidate } from "./placesScanner.ts";
import { checkDomain } from "./domainChecker.ts";
import { findEmailOnPage } from "./emailFinder.ts";
import { auditSite } from "./siteAudit.ts";

/** Known chains — rule-based exclusion on top of the price-tier filter (doc §5). */
const CHAIN_RE =
  /\b(mcdonald|subway|starbucks|dunkin|domino'?s|burger king|kfc|chipotle|wendy'?s|taco bell|pizza hut|papa john|popeyes|panera|five guys|shake shack|sweetgreen|chick-fil-a|applebee|olive garden|ihop|denny'?s|outback|cheesecake factory)\b/i;

const PLACES_TEXT_SEARCH_COST_USD = 0.032;

export interface DiscoveryState {
  running: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  zipsScanned: number;
  candidates: number;
  queued: number;
  disqualified: number;
  error: string | null;
}

const state: DiscoveryState = {
  running: false,
  startedAt: null,
  finishedAt: null,
  zipsScanned: 0,
  candidates: 0,
  queued: 0,
  disqualified: 0,
  error: null,
};

export function getDiscoveryState(): DiscoveryState {
  return { ...state };
}

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Run a discovery batch. Target = independent restaurant in a nice town (the zip
 * list carries the affluence signal — delis/pizza/diners included, not just $$$+),
 * solo shop, no official domain, listing email required. Every skip logs a reason.
 */
export async function runDiscovery(opts: { zips?: string[]; maxLeads?: number } = {}): Promise<DiscoveryState> {
  if (state.running) return getDiscoveryState();
  state.running = true;
  state.startedAt = new Date().toISOString();
  state.finishedAt = null;
  state.zipsScanned = 0;
  state.candidates = 0;
  state.queued = 0;
  state.disqualified = 0;
  state.error = null;

  try {
    const zips = opts.zips?.length ? opts.zips : NICE_TOWN_ZIPS.map((z) => z.zip);
    const maxLeads = opts.maxLeads ?? 100;

    // Gather candidates. Text search leaks in far-off results, so keep only those
    // whose address is actually in the searched zip; then dedup by placeId (the same
    // shop surfaces across several nearby zip searches) so the multi-location
    // heuristic below isn't fooled into flagging one restaurant as a chain.
    const seen = new Set<string>();
    const all: PlaceCandidate[] = [];
    for (const zip of zips) {
      for (const c of await scanZip(zip)) {
        if (!c.address.includes(zip)) continue; // not actually in this zip
        if (seen.has(c.placeId)) continue; // already gathered from another zip
        seen.add(c.placeId);
        all.push(c);
      }
      state.zipsScanned += 1;
    }
    state.candidates = all.length;
    if (irisPlacesConfigured() && state.zipsScanned > 0) {
      recordCost({
        label: "Google Places discovery",
        amountUsd: state.zipsScanned * PLACES_TEXT_SEARCH_COST_USD,
        category: "api",
        attributedGodId: "iris",
        source: "auto",
        reference: "iris:places-scan",
      });
    }

    // ponytail: multi-location = same normalized name seen twice in this pool;
    // a true location-count lookup can replace this if chains slip through.
    const nameCounts = new Map<string, number>();
    for (const c of all) {
      const n = normalizeName(c.name);
      nameCounts.set(n, (nameCounts.get(n) ?? 0) + 1);
    }

    for (const c of all) {
      if (state.queued >= maxLeads) break;
      const skip = (reason: string) => {
        insertDisqualified({ businessName: c.name, placeId: c.placeId, zip: c.zip, reason });
        state.disqualified += 1;
      };

      if (leadExistsByPlaceId(c.placeId)) continue;
      if (CHAIN_RE.test(c.name)) {
        skip("chain");
        continue;
      }
      if ((nameCounts.get(normalizeName(c.name)) ?? 0) > 1) {
        skip("multi_location");
        continue;
      }

      const domain = checkDomain(c.websiteUri);

      // Option B: a real site no longer disqualifies — audit it. Only stale/neglected
      // sites (or no real site at all) are worth pitching a rebuild; healthy sites skip.
      let email: string | null = c.email ?? null;
      let opportunity: string[];
      if (domain.hasOfficialDomain && c.websiteUri) {
        const audit = await auditSite(c.websiteUri);
        if (!audit.stale) {
          skip("site_ok");
          continue;
        }
        email = email ?? audit.email; // scraped from their own site in the same fetch
        opportunity = audit.reasons;
      } else {
        // No real website — the maximal opportunity; try the social/listing page for an email.
        opportunity = ["they have no real website"];
        email = email ?? (await findEmailOnPage(domain.listingUrl));
      }

      if (!email) {
        skip("no_email");
        continue;
      }

      // Affluence comes from the target town (zip list), not the restaurant's
      // price tier — delis, pizza shops and diners in nice towns are the point.
      insertLead({
        businessName: c.name,
        placeId: c.placeId,
        email,
        phone: c.phone ?? undefined,
        address: c.address,
        zip: c.zip,
        priceTier: c.priceTier ?? undefined,
        instagramUrl: domain.instagramUrl ?? undefined,
        hasDomain: domain.hasOfficialDomain,
        notes: opportunity.join("; "),
      });
      state.queued += 1;
    }
  } catch (err) {
    state.error = String(err);
  } finally {
    state.running = false;
    state.finishedAt = new Date().toISOString();
  }
  return getDiscoveryState();
}
