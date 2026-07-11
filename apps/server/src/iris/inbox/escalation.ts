import { getLlm } from "../../core/llm/index.ts";
import { llmIsLive } from "../../config.ts";
import { gmailReady, sendEmail } from "../gmail/client.ts";
import { irisBlocked } from "../killSwitch.ts";
import { emitIrisNotification } from "../pipeline/notifications.ts";
import { loadExamples } from "../outreach/draftColdEmail.ts";
import {
  getLead,
  insertEmail,
  listEmailsForLead,
  listOpenEscalations,
  setEscalationAutoReplied,
  setEscalationNudge,
  setLeadStage,
} from "../storage/repositories.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

function daysSince(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / DAY_MS);
}

/** Compose the day-4 auto-reply from full thread context + example voice. */
async function composeAutoReply(leadId: number): Promise<string> {
  const emails = listEmailsForLead(leadId);
  const thread = emails
    .map((e) => `[${e.direction === "inbound" ? "Owner" : "Us"}] ${e.bodyText ?? ""}`)
    .join("\n\n");
  const examples = loadExamples() ?? "";

  if (!llmIsLive()) {
    return "Thank you so much for getting back to me — I'd love to put together a quick preview for you. I'll follow up shortly with a first look. No obligation at all.";
  }

  const res = await getLlm().complete({
    system: [
      "You are Iris, writing a friendly follow-up on Brooks's behalf to a restaurant owner who replied",
      "to a complimentary-website offer and hasn't heard back in a few days. Keep it short, warm, and human.",
      "Do NOT promise pricing or terms not already discussed. Match the voice of the example emails.",
      "Respond with the email body only — no subject, no signature block beyond a simple sign-off.",
    ].join("\n"),
    messages: [
      {
        role: "user",
        content: `EXAMPLE VOICE:\n${examples}\n\nTHREAD SO FAR:\n${thread}\n\nWrite the follow-up.`,
      },
    ],
    tier: "balanced",
    meta: { agent: "iris" },
  });
  return res.text.trim();
}

export interface EscalationResult {
  evaluated: number;
  nudged: number;
  autoReplied: number;
  skippedPaused: number;
}

/**
 * Daily evaluator (called from scheduler): for each open escalation with no
 * Brooks/Iris outbound since the owner's reply, nudge on days 1-3 and send an
 * auto-reply on day 4. Paused ⇒ notify only, never send (safest — doc decision).
 */
export async function evaluateEscalations(): Promise<EscalationResult> {
  const result: EscalationResult = { evaluated: 0, nudged: 0, autoReplied: 0, skippedPaused: 0 };
  const paused = irisBlocked();

  for (const esc of listOpenEscalations()) {
    result.evaluated += 1;
    const lead = getLead(esc.leadId);
    if (!lead) continue;
    const days = daysSince(esc.ownerRepliedAt);

    // Days 1-3: nudge Brooks (idempotent — only fire once per day threshold).
    if (days >= 1 && days <= 3 && esc.nudgeDay < days) {
      setEscalationNudge(esc.id, days);
      emitIrisNotification(`brooks_nudge_day_${days}` as "brooks_nudge_day_1", esc.leadId, {
        businessName: lead.businessName,
        summary: `Owner replied ${days} day(s) ago — still waiting on you.`,
      });
      result.nudged += 1;
      continue;
    }

    // Day 4+: Iris auto-replies once, unless paused.
    if (days >= 4 && !esc.irisAutoRepliedAt) {
      if (paused) {
        result.skippedPaused += 1;
        emitIrisNotification("brooks_nudge_day_3", esc.leadId, {
          businessName: lead.businessName,
          summary: "Day-4 auto-reply skipped (Iris paused) — please reply manually.",
        });
        continue;
      }
      if (!gmailReady() || !lead.email) continue;
      const body = await composeAutoReply(esc.leadId);
      const lastInbound = listEmailsForLead(esc.leadId).filter((e) => e.direction === "inbound").at(-1);
      const msg = await sendEmail({
        to: lead.email,
        subject: `Re: a quick note`,
        body,
        threadId: lastInbound?.threadId ?? undefined,
      });
      insertEmail({
        leadId: esc.leadId,
        gmailMessageId: msg.id,
        threadId: msg.threadId,
        direction: "outbound",
        sentBy: "iris",
        subject: "Re: a quick note",
        bodyText: body,
        receivedAt: new Date().toISOString(),
      });
      setEscalationAutoReplied(esc.id);
      setLeadStage(esc.leadId, "iris_replied");
      emitIrisNotification("iris_auto_replied", esc.leadId, {
        businessName: lead.businessName,
        summary: body.slice(0, 200),
      });
      result.autoReplied += 1;
    }
  }

  return result;
}
