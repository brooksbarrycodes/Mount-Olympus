import { config } from "../../config.ts";
import { listEntries } from "../../treasury/ledger.ts";
import { irisBlocked } from "../killSwitch.ts";
import { emitIrisNotification } from "../pipeline/notifications.ts";
import { inferBrand } from "../prompt/brandInference.ts";
import { buildLovablePrompt, factCheckPrompt } from "../prompt/lovablePromptBuilder.ts";
import { getResearchPack, buildResearchPack } from "../research/merge.ts";
import { buildWithUrl } from "./client.ts";
import { getLead, insertDraft, setLeadLovablePrompt, setLeadStage } from "../storage/repositories.ts";

/** Sum of today's Iris treasury costs (LLM). */
function irisCostToday(): number {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return listEntries({ since: start.toISOString(), god: "iris", limit: 1000 })
    .filter((e) => e.kind === "cost")
    .reduce((sum, e) => sum + e.amountUsd, 0);
}

export interface BuildOutcome {
  ok: boolean;
  prompt?: string;
  /** Build-with-URL link Brooks clicks to build the site (free credits) in his browser. */
  buildUrl?: string;
  error?: string;
}

/**
 * Compose the master prompt for one lead: research (if needed) → brand brief →
 * mega-prompt → fact-check → persist prompt → Build-with-URL link. Guarded by the
 * kill switch and the daily cost cap. Since Lovable has no API, the build itself is
 * the human clicking the returned link (see lovable/client.ts).
 */
export async function buildSiteForLead(leadId: number): Promise<BuildOutcome> {
  if (irisBlocked()) return { ok: false, error: "paused" };
  if (irisCostToday() >= config.iris.dailyCostCapUsd) {
    emitIrisNotification("cost_cap_warning", leadId, {
      summary: `Daily Iris cost cap ($${config.iris.dailyCostCapUsd}) reached — build deferred.`,
    });
    return { ok: false, error: "daily_cost_cap_reached" };
  }

  const lead = getLead(leadId);
  if (!lead) return { ok: false, error: "lead not found" };

  try {
    let pack = getResearchPack(lead);
    if (!pack) pack = await buildResearchPack(leadId);

    setLeadStage(leadId, "prompting");
    const brief = await inferBrand(pack);
    const prompt = buildLovablePrompt(pack, brief);

    const check = factCheckPrompt(prompt, pack);
    if (!check.ok) {
      emitIrisNotification("build_failed", leadId, {
        businessName: lead.businessName,
        summary: `Fact-check failed: ${check.violations.slice(0, 3).join("; ")}`,
      });
      return { ok: false, error: `fact_check_failed: ${check.violations.join("; ")}`, prompt };
    }

    // Persist the prompt actually handed to Lovable — the revision path reads it later.
    setLeadLovablePrompt(leadId, prompt);
    const photoUrls = pack.photos.map((p) => p.url);
    return { ok: true, prompt, buildUrl: buildWithUrl(prompt, photoUrls) };
  } catch (err) {
    emitIrisNotification("build_failed", leadId, {
      businessName: lead.businessName,
      summary: String(err),
    });
    return { ok: false, error: String(err) };
  }
}

/** Queue the personal preview-delivery email (used on the live-conversation path). */
export function queuePreviewDeliveryDraft(leadId: number, name: string, previewUrl: string): number {
  const subject = `A little something for ${name}`;
  const body = [
    `Hi,`,
    ``,
    `I put together a quick preview of a website for ${name} using your menu and photos — no obligation at all.`,
    ``,
    `Here's the link: ${previewUrl}`,
    ``,
    `Would love to hear what you think. Happy to change anything.`,
  ].join("\n");
  return insertDraft(leadId, subject, body, "preview");
}
