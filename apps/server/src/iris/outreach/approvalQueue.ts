import { config } from "../../config.ts";
import { gmailReady, sendEmail } from "../gmail/client.ts";
import { irisBlocked } from "../killSwitch.ts";
import {
  approvedDrafts,
  draftExistsForLead,
  getDraft,
  getLead,
  insertDraft,
  insertEmail,
  insertEmailFeatures,
  listLeads,
  markDraftSent,
  sentTodayCount,
  setLeadStage,
  updateDraft,
  type IrisLead,
} from "../storage/repositories.ts";
import { getResearchPack } from "../research/merge.ts";
import { draftColdEmail, type DraftFeatures } from "./draftColdEmail.ts";

/** Persist the drafter's self-labelled features + lead-derived cuisine/tier. */
export function recordDraftFeatures(draftId: number, lead: IrisLead, features: DraftFeatures | null): void {
  insertEmailFeatures({
    draftId,
    leadId: lead.id,
    subjectStyle: features?.subjectStyle,
    openingType: features?.openingType,
    tone: features?.tone,
    keywords: features?.keywords,
    cuisine: cuisineOf(lead),
    priceTier: lead.priceTier,
  });
}

function cuisineOf(lead: IrisLead): string | null {
  const pack = getResearchPack(lead);
  const c = pack?.identity?.cuisine;
  return Array.isArray(c) && c.length ? String(c[0]).toLowerCase() : null;
}

export interface DraftingState {
  running: boolean;
  drafted: number;
  failed: number;
  error: string | null;
}

const drafting: DraftingState = { running: false, drafted: 0, failed: 0, error: null };

export function getDraftingState(): DraftingState {
  return { ...drafting };
}

/** Draft cold emails for every `discovered` lead that has none yet. */
export async function generateDrafts(limit = 100): Promise<DraftingState> {
  if (drafting.running) return getDraftingState();
  drafting.running = true;
  drafting.drafted = 0;
  drafting.failed = 0;
  drafting.error = null;
  try {
    const leads = listLeads({ stage: "discovered", limit });
    for (const lead of leads) {
      if (!lead.email || draftExistsForLead(lead.id)) continue;
      try {
        const draft = await draftColdEmail(lead);
        const draftId = insertDraft(lead.id, draft.subject, draft.body, "cold");
        recordDraftFeatures(draftId, lead, draft.features);
        setLeadStage(lead.id, "draft_pending");
        drafting.drafted += 1;
      } catch (err) {
        drafting.failed += 1;
        drafting.error = String(err);
        // Missing examples file fails every lead identically — stop early.
        if (String(err).includes("example emails")) break;
      }
    }
  } finally {
    drafting.running = false;
  }
  return getDraftingState();
}

/** Approve (optionally with edits) — the drip drain sends them later. */
export function approveDraft(id: number, edits?: { subject?: string; body?: string }): boolean {
  const draft = getDraft(id);
  if (!draft || draft.status === "sent") return false;
  updateDraft(id, { ...edits, status: "approved" });
  const lead = getLead(draft.leadId);
  if (lead && lead.stage === "draft_pending") setLeadStage(lead.id, "approved");
  return true;
}

export function rejectDraft(id: number): boolean {
  const draft = getDraft(id);
  if (!draft || draft.status === "sent") return false;
  updateDraft(id, { status: "rejected" });
  return true;
}

/**
 * Daily drip: send approved drafts up to IRIS_DAILY_SEND_CAP. Called from the
 * Iris loop tick; respects the kill switch and requires Gmail to be connected.
 */
export async function drainApprovedSends(): Promise<{ sent: number; skipped: string | null }> {
  if (irisBlocked()) return { sent: 0, skipped: "paused" };
  if (!gmailReady()) return { sent: 0, skipped: "gmail_not_connected" };

  const remaining = config.iris.dailySendCap - sentTodayCount();
  if (remaining <= 0) return { sent: 0, skipped: "daily_cap_reached" };

  let sent = 0;
  for (const draft of approvedDrafts(remaining)) {
    const lead = getLead(draft.leadId);
    if (!lead?.email) continue;
    const msg = await sendEmail({ to: lead.email, subject: draft.subject, body: draft.body });
    markDraftSent(draft.id);
    insertEmail({
      leadId: lead.id,
      gmailMessageId: msg.id,
      threadId: msg.threadId,
      direction: "outbound",
      sentBy: "iris",
      subject: draft.subject,
      bodyText: draft.body,
    });
    setLeadStage(lead.id, "cold_sent");
    sent += 1;
  }
  return { sent, skipped: null };
}
