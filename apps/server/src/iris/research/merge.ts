import { db, nowIso } from "../../core/db.ts";
import type { IrisLead } from "../storage/repositories.ts";
import { getLead, setLeadStage } from "../storage/repositories.ts";
import { fetchGooglePlace, type SourceData } from "./aggregator.ts";
import type { BusinessResearchPack, ResearchConflict } from "./types.ts";

/** Prefer the most recently fetched non-null value; log a conflict when sources disagree. */
function reconcile(
  field: string,
  candidates: Array<{ source: string; value: string | null; fetchedAt: string }>,
  conflicts: ResearchConflict[],
): string | null {
  const present = candidates.filter((c) => c.value && c.value.trim().length > 0);
  if (present.length === 0) return null;
  const distinct = [...new Set(present.map((c) => c.value!))];
  present.sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt));
  const chosen = present[0].value!;
  if (distinct.length > 1) {
    conflicts.push({ field, values: distinct, resolution: `most-recent (${present[0].source})` });
  }
  return chosen;
}

/**
 * Build the BusinessResearchPack from all sources and store it on the lead.
 * Never invents data — gaps stay empty. Marks photos_missing when none found.
 */
export async function buildResearchPack(leadId: number): Promise<BusinessResearchPack> {
  const lead = getLead(leadId);
  if (!lead) throw new Error(`lead ${leadId} not found`);
  setLeadStage(leadId, "researching");

  const sources: SourceData[] = [];
  const google = await fetchGooglePlace(lead.placeId);
  if (google) sources.push(google);
  // Yelp/aggregator sources can be added here; each pushes a SourceData.

  const conflicts: ResearchConflict[] = [];
  const hours = reconcile(
    "hours",
    sources.map((s) => ({ source: s.source, value: s.hours, fetchedAt: s.fetchedAt })),
    conflicts,
  );
  const phone = reconcile(
    "phone",
    [
      { source: "listing", value: lead.phone, fetchedAt: lead.discoveredAt },
      ...sources.map((s) => ({ source: s.source, value: s.phone, fetchedAt: s.fetchedAt })),
    ],
    conflicts,
  );

  const cuisine = [...new Set(sources.flatMap((s) => s.cuisine))];
  const reviews = sources.flatMap((s) => s.reviews).filter((r) => r.text.trim().length > 0);
  const photos = sources.flatMap((s) => s.photos);

  const pack: BusinessResearchPack = {
    leadId,
    mergedAt: nowIso(),
    identity: {
      name: lead.businessName,
      address: lead.address,
      phone,
      cuisine,
      neighborhood: lead.zip,
    },
    hours: hours ? [{ source: sources.find((s) => s.hours)?.source ?? "unknown", value: hours, fetchedAt: nowIso() }] : [],
    menu: { items: [], sources: [] }, // aggregator menu scrape is a later add; gaps allowed
    reviews,
    photos,
    social: { instagramUrl: lead.instagramUrl, aestheticNotes: null },
    conflicts,
    photosMissing: photos.length === 0,
  };

  db.prepare(`UPDATE iris_leads SET research_pack_json = ?, photos_missing = ? WHERE id = ?`).run(
    JSON.stringify(pack),
    pack.photosMissing ? 1 : 0,
    leadId,
  );
  // Stage returns to a neutral post-research point; caller may advance to prompting/building.
  setLeadStage(leadId, "researching");
  return pack;
}

export function getResearchPack(lead: IrisLead): BusinessResearchPack | null {
  if (!lead.researchPackJson) return null;
  try {
    return JSON.parse(lead.researchPackJson) as BusinessResearchPack;
  } catch {
    return null;
  }
}
