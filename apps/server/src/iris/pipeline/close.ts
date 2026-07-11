import { db } from "../../core/db.ts";
import { recordRevenue } from "../../core/ledger.ts";
import { addRecurring } from "../../treasury/recurring.ts";
import { getLead } from "../storage/repositories.ts";

const MONTHLY_USD = 200;

/**
 * Mark a lead won: start the $200/mo recurring credit (MRR, attributed to Iris)
 * and record revenue on the iris-web business unit. Idempotent — a second call
 * for the same lead won't double-subscribe.
 */
export function closeWon(leadId: number): { ok: boolean; recurringId?: number } {
  const lead = getLead(leadId);
  if (!lead) return { ok: false };

  const reference = `iris-client:${leadId}`;
  const already = db
    .prepare(`SELECT id FROM treasury_recurring WHERE label = ? AND active = 1`)
    .get(`Iris client — ${lead.businessName}`) as { id: number } | undefined;
  if (already) return { ok: true, recurringId: already.id };

  const recurringId = addRecurring({
    label: `Iris client — ${lead.businessName}`,
    amountUsd: MONTHLY_USD,
    kind: "credit",
    category: "subscription",
    attributedGodId: "iris",
    cadence: "monthly",
  });
  recordRevenue("iris-web", `${lead.businessName} — first month`, MONTHLY_USD, reference);
  return { ok: true, recurringId };
}
