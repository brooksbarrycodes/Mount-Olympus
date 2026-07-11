import { irisBlocked } from "../killSwitch.ts";
import { buildWithUrl } from "./client.ts";
import { buildSiteForLead } from "./buildPipeline.ts";
import {
  getLead,
  listLeads,
  setLeadGiftDate,
  todaysGiftLead,
  type IrisLead,
} from "../storage/repositories.ts";

/**
 * Herald's Gift: spend Lovable's 5 free daily credits on one premade-site email.
 * Once a day, pick the best candidate, compose its master prompt, and hand Brooks
 * a Build-with-URL link. He builds it (free) and pastes the preview URL back, which
 * triggers the "I made you this" email draft (see the preview route).
 */

function today(): string {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

/**
 * Best lead to gift: research already done is worth the most (no extra spend),
 * then richer staleness notes (stronger hook), Instagram (photos → better site),
 * and an affordable tier.
 * ponytail: naive scalar score; tune the weights once stats show what converts.
 */
export function pickGiftCandidate(): IrisLead | null {
  const candidates = listLeads({ limit: 500 }).filter(
    (l) =>
      l.email != null &&
      l.previewUrl == null &&
      l.giftDate == null &&
      (l.stage === "discovered" || l.stage === "draft_pending"),
  );
  if (candidates.length === 0) return null;

  const score = (l: IrisLead): number =>
    (l.researchPackJson ? 100 : 0) +
    Math.min(l.notes?.length ?? 0, 300) / 3 +
    (l.instagramUrl ? 15 : 0) +
    (l.priceTier === "$$" || l.priceTier === "$$$" ? 5 : 0);

  return candidates.reduce((best, l) => (score(l) > score(best) ? l : best));
}

export interface GiftResult {
  ok: boolean;
  lead?: IrisLead;
  prompt?: string;
  buildUrl?: string;
  error?: string;
}

/** Pick and prepare today's gift (idempotent per day; respects the kill switch). */
export async function pickTodaysGift(): Promise<GiftResult> {
  if (irisBlocked()) return { ok: false, error: "paused" };
  const date = today();
  if (todaysGiftLead(date)) return { ok: false, error: "already_picked_today" };

  const candidate = pickGiftCandidate();
  if (!candidate) return { ok: false, error: "no_candidate" };

  const build = await buildSiteForLead(candidate.id);
  if (!build.ok) return { ok: false, error: build.error };

  setLeadGiftDate(candidate.id, date);
  return { ok: true, lead: getLead(candidate.id) ?? candidate, prompt: build.prompt, buildUrl: build.buildUrl };
}

/** Today's gift for the board — recomputes the build link from the persisted prompt. */
export function todaysGift(): { lead: IrisLead; buildUrl: string | null } | null {
  const lead = todaysGiftLead(today());
  if (!lead) return null;
  return { lead, buildUrl: lead.lovablePrompt ? buildWithUrl(lead.lovablePrompt) : null };
}
