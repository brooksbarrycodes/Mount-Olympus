/**
 * Offline smoke test for Iris pipeline logic (no server, no Gmail, no LLM).
 * Exercises: schema, discovery filters, intent keyword classifier, escalation
 * nudge/pause paths, and the pipeline summary.
 *   npm run smoke:iris --workspace apps/server
 */
import assert from "node:assert";
import { db } from "../src/core/db.ts";
import { initIrisSchema } from "../src/iris/storage/schema.ts";
import {
  createEscalation,
  getLead,
  insertEmail,
  insertLead,
  listOpenEscalations,
  setLeadStage,
} from "../src/iris/storage/repositories.ts";
import { classifyIntent } from "../src/iris/inbox/classifyIntent.ts";
import { evaluateEscalations } from "../src/iris/inbox/escalation.ts";
import { setIrisPaused } from "../src/iris/killSwitch.ts";
import { getIrisPipelineSummary } from "../src/iris/pipeline/summary.ts";
import { runDiscovery } from "../src/iris/discovery/leadQueue.ts";
import { closeWon } from "../src/iris/pipeline/close.ts";
import { treasuryReport } from "../src/treasury/ledger.ts";
import { accrueRecurring, listRecurring } from "../src/treasury/recurring.ts";
import { initTreasurySchema } from "../src/treasury/schema.ts";

function ok(msg: string): void {
  console.log(`OK: ${msg}`);
}

const DAY_MS = 24 * 60 * 60 * 1000;

async function main() {
  initIrisSchema();

  // --- Discovery filters (mock mode) ---------------------------------------
  // Clear any mock leads from a prior run so dedupe-by-place_id doesn't skip them.
  db.prepare(`DELETE FROM iris_leads WHERE place_id LIKE 'mock-99%'`).run();
  db.prepare(`DELETE FROM iris_disqualified WHERE place_id LIKE 'mock-99%'`).run();
  const before = db.prepare(`SELECT COUNT(*) AS n FROM iris_leads`).get() as { n: number };
  await runDiscovery({ zips: ["99001", "99002"], maxLeads: 10 });
  const afterCount = db.prepare(`SELECT COUNT(*) AS n FROM iris_leads`).get() as { n: number };
  assert(afterCount.n > before.n, "discovery should queue at least one mock lead");
  const dq = db
    .prepare(`SELECT reason, COUNT(*) AS n FROM iris_disqualified GROUP BY reason`)
    .all() as Array<{ reason: string; n: number }>;
  const reasons = new Set(dq.map((r) => r.reason));
  assert(reasons.has("chain"), "chain should be disqualified");
  ok(`discovery queued ${afterCount.n - before.n} leads; disqualified reasons: ${[...reasons].join(", ")}`);

  // --- Intent classifier (keyword fallback, LLM off) -----------------------
  const strong = await classifyIntent("This is great, let's do it — how do I pay?");
  assert.equal(strong.tier, "strong", "strong intent phrase");
  const soft = await classifyIntent("Looks nice, can we talk about what's included?");
  assert.equal(soft.tier, "soft", "soft intent phrase");
  const none = await classifyIntent("Please remove me, not interested at all.");
  assert.equal(none.tier, "none", "neutral/negative phrase");
  ok("intent classifier: strong / soft / none all correct");

  // --- Escalation: day-2 nudge, then paused day-4 skips send ---------------
  const leadId = insertLead({ businessName: "Escalation Test Cafe", email: "owner@test.example" });
  setLeadStage(leadId, "awaiting_brooks");
  insertEmail({
    leadId,
    direction: "inbound",
    sentBy: "owner",
    bodyText: "Sounds interesting, tell me more.",
  });
  // Owner replied 2 days ago.
  createEscalation(leadId, new Date(Date.now() - 2 * DAY_MS).toISOString());

  const r1 = await evaluateEscalations();
  assert(r1.nudged >= 1, "day-2 should produce a nudge");
  ok(`escalation day-2 nudged=${r1.nudged}`);

  // Backdate to 5 days and pause → auto-reply must be skipped, not sent.
  const esc = listOpenEscalations().find((e) => e.leadId === leadId)!;
  db.prepare(`UPDATE iris_escalations SET owner_replied_at = ?, nudge_day = 3 WHERE id = ?`).run(
    new Date(Date.now() - 5 * DAY_MS).toISOString(),
    esc.id,
  );
  setIrisPaused(true);
  const r2 = await evaluateEscalations();
  assert.equal(r2.autoReplied, 0, "paused must not auto-send");
  assert(r2.skippedPaused >= 1, "paused day-4 should be counted as skipped");
  setIrisPaused(false);
  ok(`escalation paused day-4: autoReplied=${r2.autoReplied} skippedPaused=${r2.skippedPaused}`);

  const lead = getLead(leadId)!;
  assert(lead.stage !== "iris_replied", "no auto-reply while paused");

  // --- Pipeline summary ----------------------------------------------------
  const summary = getIrisPipelineSummary();
  assert(typeof summary.funnel.awaiting_brooks === "number", "summary funnel present");
  ok(`summary: awaiting_brooks=${summary.repliesWaitingOnBrooks} openEscalations=${summary.openEscalations}`);

  // --- Close-won → $200/mo recurring credit + revenue ----------------------
  initTreasurySchema();
  const wonLead = insertLead({ businessName: "Won Bistro Smoke", email: "won@test.example" });
  const beforeEarn =
    treasuryReport("all").owners.find((o) => o.ownerId === "iris")?.earningsUsd ?? 0;
  const res = closeWon(wonLead);
  assert(res.ok && res.recurringId, "closeWon should create a recurring credit");
  const rec = listRecurring().find((r) => r.id === res.recurringId)!;
  assert.equal(rec.kind, "credit", "recurring row is a credit");
  assert.equal(rec.amountUsd, 200, "recurring is $200/mo");
  assert.equal(rec.attributedGodId, "iris", "attributed to Iris");
  accrueRecurring();
  const afterEarn = treasuryReport("all").owners.find((o) => o.ownerId === "iris")!.earningsUsd;
  assert(afterEarn >= beforeEarn + 200, "Iris earnings should rise by at least $200 after accrual");
  // Idempotent: second close doesn't add a second subscription.
  const dupBefore = listRecurring().filter((r) => r.label === rec.label).length;
  closeWon(wonLead);
  const dupAfter = listRecurring().filter((r) => r.label === rec.label).length;
  assert.equal(dupBefore, dupAfter, "closeWon is idempotent");
  ok(`close-won: $200/mo credit; Iris earnings ${beforeEarn} -> ${afterEarn}`);

  // Cleanup test rows so repeated runs stay clean.
  db.prepare(`DELETE FROM iris_emails WHERE lead_id = ?`).run(leadId);
  db.prepare(`DELETE FROM iris_escalations WHERE lead_id = ?`).run(leadId);
  db.prepare(`DELETE FROM iris_leads WHERE id = ?`).run(leadId);
  db.prepare(`DELETE FROM treasury_recurring WHERE id = ?`).run(res.recurringId);
  db.prepare(`DELETE FROM treasury_entries WHERE reference = ?`).run(`recurring:${res.recurringId}`);
  db.prepare(`DELETE FROM revenue WHERE order_ref = ?`).run(`iris-client:${wonLead}`);
  db.prepare(`DELETE FROM iris_leads WHERE id = ?`).run(wonLead);

  console.log("\nAll Iris smoke checks passed.");
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
