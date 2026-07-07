import assert from "node:assert/strict";
import { describe, it, before, after } from "node:test";
import { db } from "../core/db.ts";
import { initTreasurySchema } from "./schema.ts";
import { recordCost, recordCredit, treasurySummary, treasuryReport, listEntries } from "./ledger.ts";
import { addRecurring, accrueRecurring, backfillCurrentMonth } from "./recurring.ts";
import { parseDueFromDays, parseDueFromHours } from "../missions/store.ts";

const TEST_REF = "test-treasury-run";

before(() => {
  initTreasurySchema();
  db.prepare(`DELETE FROM treasury_entries WHERE reference LIKE ? OR label LIKE ?`).run(
    `${TEST_REF}%`,
    `${TEST_REF}%`,
  );
  db.prepare(`DELETE FROM treasury_recurring WHERE label LIKE ?`).run(`${TEST_REF}%`);
});

after(() => {
  db.prepare(`DELETE FROM treasury_entries WHERE reference LIKE ? OR label LIKE ?`).run(
    `${TEST_REF}%`,
    `${TEST_REF}%`,
  );
  db.prepare(`DELETE FROM treasury_recurring WHERE label LIKE ?`).run(`${TEST_REF}%`);
});

describe("treasury ledger", () => {
  it("records costs and credits with correct balance", () => {
    recordCost({
      label: "Test API call",
      amountUsd: 2.5,
      category: "api",
      source: "auto",
      reference: `${TEST_REF}:cost`,
    });
    recordCredit({
      label: "Test revenue",
      amountUsd: 10,
      category: "other",
      source: "manual",
      reference: `${TEST_REF}:credit`,
    });
    const s = treasurySummary();
    assert.ok(s.totalCosts >= 2.5);
    assert.ok(s.totalCredits >= 10);
    const entries = listEntries({ limit: 5 });
    assert.ok(entries.some((e) => e.reference === `${TEST_REF}:cost`));
  });

  it("accrues recurring subscriptions", () => {
    addRecurring({
      label: `${TEST_REF} Cursor`,
      amountUsd: 20,
      category: "subscription",
    });
    db.prepare(
      `UPDATE treasury_recurring SET next_accrue_at = ? WHERE label LIKE ?`,
    ).run(new Date(0).toISOString(), `${TEST_REF}%`);
    const n = accrueRecurring();
    assert.ok(n >= 1);
    const entries = listEntries({ limit: 20 });
    assert.ok(entries.some((e) => e.source === "recurring" && e.label.includes(TEST_REF)));
  });

  it("computes week and month net from recent entries", () => {
    const s = treasurySummary();
    assert.equal(typeof s.weekNet, "number");
    assert.equal(typeof s.monthNet, "number");
    assert.equal(typeof s.negative, "boolean");
  });

  it("aggregates report by owner/vendor and splits personal from business", () => {
    // Two same-vendor costs must roll into ONE running line, not two rows.
    recordCost({
      label: `${TEST_REF} Widget`,
      amountUsd: 1,
      category: "api",
      attributedGodId: "zeus",
      source: "auto",
      reference: `${TEST_REF}:agg-a`,
    });
    recordCost({
      label: `${TEST_REF} Widget`,
      amountUsd: 0.5,
      category: "api",
      attributedGodId: "zeus",
      source: "auto",
      reference: `${TEST_REF}:agg-b`,
    });
    recordCost({
      label: `${TEST_REF} Audible`,
      amountUsd: 9.56,
      category: "subscription",
      attributedGodId: "personal",
      source: "recurring",
      reference: `${TEST_REF}:agg-p`,
    });

    const rep = treasuryReport("all");
    const zeus = rep.owners.find((o) => o.ownerId === "zeus");
    const widget = zeus?.vendors.find((v) => v.vendor === `${TEST_REF} Widget`);
    assert.ok(widget, "vendor line exists");
    assert.equal(widget!.costUsd, 1.5, "two entries roll into one running total");

    // All gods render even at $0.
    assert.ok(rep.owners.some((o) => o.ownerId === "poseidon"));

    // Personal is its own bucket and stays out of business totals.
    const personal = rep.owners.find((o) => o.ownerId === "personal");
    assert.equal(personal?.kind, "personal");
    assert.ok(personal!.costUsd >= 9.56);
    assert.ok(rep.totals.grandCost > rep.totals.businessCost);
  });

  it("a newly added subscription accrues into the current month under its owner", () => {
    addRecurring({
      label: `${TEST_REF} Netflix`,
      amountUsd: 12.34,
      category: "subscription",
      attributedGodId: "personal",
    });
    const n = accrueRecurring(); // due at start of current month -> records now
    assert.ok(n >= 1);
    const rep = treasuryReport("month");
    const personal = rep.owners.find((o) => o.ownerId === "personal");
    const line = personal?.vendors.find((v) => v.vendor === `${TEST_REF} Netflix`);
    assert.ok(line, "subscription shows as a vendor line this month");
    assert.equal(line!.costUsd, 12.34);
    assert.ok(rep.totals.personalCost >= 12.34);
  });

  it("rolls credits up into per-owner earnings sources", () => {
    recordCredit({
      label: `${TEST_REF} Arb profit`,
      amountUsd: 40,
      category: "trading",
      attributedGodId: "tyche",
      source: "manual",
      reference: `${TEST_REF}:earn-a`,
    });
    recordCredit({
      label: `${TEST_REF} Arb profit`,
      amountUsd: 12,
      category: "trading",
      attributedGodId: "tyche",
      source: "manual",
      reference: `${TEST_REF}:earn-b`,
    });
    const rep = treasuryReport("all");
    const tyche = rep.owners.find((o) => o.ownerId === "tyche");
    const src = tyche?.earnSources.find((s) => s.source === `${TEST_REF} Arb profit`);
    assert.ok(src, "earnings source line exists");
    assert.equal(src!.earningsUsd, 52, "two credits roll into one running earnings total");
  });

  it("backfills the current month when the recurring cursor advanced past it without an entry", () => {
    // Simulate the broken state: a subscription whose cursor already advanced to
    // next month, but whose current-month entry is missing (e.g. treasury_entries
    // was reset while treasury_recurring persisted).
    const id = addRecurring({
      label: `${TEST_REF} Ghost`,
      amountUsd: 7.77,
      category: "subscription",
      attributedGodId: "personal",
    });
    const nextMonth = new Date();
    nextMonth.setDate(1);
    nextMonth.setHours(0, 0, 0, 0);
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    db.prepare(`UPDATE treasury_recurring SET next_accrue_at = ? WHERE id = ?`).run(
      nextMonth.toISOString(),
      id,
    );

    // Precondition: nothing for it this month.
    const before = treasuryReport("month")
      .owners.find((o) => o.ownerId === "personal")
      ?.vendors.find((v) => v.vendor === `${TEST_REF} Ghost`);
    assert.equal(before, undefined, "no current-month entry before backfill");

    const n = backfillCurrentMonth();
    assert.ok(n >= 1, "backfill records at least the ghost subscription");

    const line = treasuryReport("month")
      .owners.find((o) => o.ownerId === "personal")
      ?.vendors.find((v) => v.vendor === `${TEST_REF} Ghost`);
    assert.ok(line, "backfilled subscription now shows this month");
    assert.equal(line!.costUsd, 7.77);

    // Idempotent: a second pass must not double-charge anything.
    assert.equal(backfillCurrentMonth(), 0, "idempotent — no double charge on re-run");
  });
});

describe("missions due parsing", () => {
  it("parses due dates from hours and days", () => {
    const in24h = parseDueFromHours(24);
    const in7d = parseDueFromDays(7);
    assert.ok(new Date(in24h).getTime() > Date.now());
    assert.ok(new Date(in7d).getTime() > Date.now() + 6 * 86400000);
  });
});
