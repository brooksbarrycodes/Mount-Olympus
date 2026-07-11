import { config } from "../../config.ts";
import { gmailReady, getMessage, listThreadMessageIds } from "../gmail/client.ts";
import { classifyIntent } from "./classifyIntent.ts";
import { emitIrisNotification } from "../pipeline/notifications.ts";
import {
  createEscalation,
  emailExists,
  getLead,
  insertEmail,
  openEscalationForLead,
  resolveEscalation,
  setEmailIntent,
  setLeadIntent,
  setLeadStage,
  trackedThreadIds,
} from "../storage/repositories.ts";

/** Is this message from Iris/Brooks (outbound) rather than the owner? */
function isOwnAddress(from: string): boolean {
  const addr = config.iris.gmail.address.toLowerCase();
  const f = from.toLowerCase();
  if (addr && f.includes(addr)) return true;
  // Brooks replying from his own Gmail also counts as "handled".
  return f.includes("brooksmbarry@gmail.com");
}

export interface InboxSyncResult {
  threadsChecked: number;
  newInbound: number;
  newOutbound: number;
  skipped: string | null;
}

/**
 * Poll every tracked thread for messages we haven't logged. Owner inbounds get
 * classified + notified and open/refresh an escalation; our own outbound (incl.
 * Brooks replying from Gmail) resolves the open escalation for that lead.
 */
export async function syncInbox(): Promise<InboxSyncResult> {
  if (!gmailReady()) return { threadsChecked: 0, newInbound: 0, newOutbound: 0, skipped: "gmail_not_connected" };

  const threads = trackedThreadIds();
  let newInbound = 0;
  let newOutbound = 0;

  for (const { threadId, leadId } of threads) {
    const lead = getLead(leadId);
    if (!lead) continue;
    let ids: string[];
    try {
      ids = await listThreadMessageIds(threadId);
    } catch {
      continue;
    }

    for (const id of ids) {
      if (emailExists(id)) continue;
      const msg = await getMessage(id);
      const outbound = isOwnAddress(msg.from);

      const rowId = insertEmail({
        leadId,
        gmailMessageId: msg.id,
        threadId,
        direction: outbound ? "outbound" : "inbound",
        sentBy: outbound ? (msg.from.toLowerCase().includes("brooks") ? "brooks" : "iris") : "owner",
        subject: msg.subject,
        bodyText: msg.bodyText,
        receivedAt: msg.internalDate,
      });
      if (rowId == null) continue;

      if (outbound) {
        newOutbound += 1;
        // A Brooks/Iris outbound means the thread is handled — close escalation.
        const esc = openEscalationForLead(leadId);
        if (esc) resolveEscalation(esc.id);
        continue;
      }

      // Owner inbound.
      newInbound += 1;
      setLeadStage(leadId, "awaiting_brooks");
      const intent = await classifyIntent(msg.bodyText);
      setEmailIntent(rowId, intent.tier, intent.confidence, intent.evidence);

      emitIrisNotification("new_reply", leadId, {
        businessName: lead.businessName,
        summary: msg.bodyText.slice(0, 200),
      });
      if (intent.tier === "strong") {
        setLeadIntent(leadId, "strong");
        setLeadStage(leadId, "ready_to_close");
        emitIrisNotification("strong_intent", leadId, {
          businessName: lead.businessName,
          summary: intent.evidence,
        });
      } else if (intent.tier === "soft") {
        setLeadIntent(leadId, "soft");
        emitIrisNotification("soft_interest", leadId, {
          businessName: lead.businessName,
          summary: intent.evidence,
        });
      }

      // Reset the escalation clock to this inbound.
      if (!openEscalationForLead(leadId)) createEscalation(leadId, msg.internalDate);
    }
  }

  return { threadsChecked: threads.length, newInbound, newOutbound, skipped: null };
}
