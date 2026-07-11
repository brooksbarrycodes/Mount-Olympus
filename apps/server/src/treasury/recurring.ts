import { db, nowIso } from "../core/db.ts";
import { recordCost, recordCredit } from "./ledger.ts";
import type { TreasuryCategory, TreasuryKind } from "./ledger.ts";

export interface RecurringCost {
  id: number;
  label: string;
  amountUsd: number;
  cadence: string;
  kind: TreasuryKind;
  category: TreasuryCategory;
  attributedGodId: string;
  nextAccrueAt: string;
  active: boolean;
}

/** Record a recurring row's charge as a cost or credit per its kind. */
function recordRecurring(row: {
  kind: string;
  label: string;
  amount_usd: number;
  category: TreasuryCategory;
  attributed_god_id: string;
  reference: string;
}): void {
  const opts = {
    label: String(row.label),
    amountUsd: Number(row.amount_usd),
    category: row.category as TreasuryCategory,
    attributedGodId: String(row.attributed_god_id),
    source: "recurring" as const,
    reference: row.reference,
  };
  if (String(row.kind) === "credit") recordCredit(opts);
  else recordCost(opts);
}

export type RecurringCadence = "monthly" | "yearly";

function advance(d: Date, cadence: RecurringCadence): void {
  if (cadence === "yearly") d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
}

function retreat(d: Date, cadence: RecurringCadence): void {
  if (cadence === "yearly") d.setFullYear(d.getFullYear() - 1);
  else d.setMonth(d.getMonth() - 1);
}

export function addRecurring(opts: {
  label: string;
  amountUsd: number;
  category?: TreasuryCategory;
  attributedGodId?: string;
  cadence?: RecurringCadence;
  kind?: TreasuryKind;
}): number {
  const cadence = opts.cadence ?? "monthly";
  // Due at the start of the current month so the first charge accrues right away
  // (on the next accrueRecurring pass); accrueRecurring then advances by cadence.
  const next = new Date();
  next.setDate(1);
  next.setHours(0, 0, 0, 0);
  const r = db
    .prepare(
      `INSERT INTO treasury_recurring
        (label, amount_usd, cadence, category, attributed_god_id, next_accrue_at, active, kind, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    )
    .run(
      opts.label,
      opts.amountUsd,
      cadence,
      opts.category ?? "subscription",
      opts.attributedGodId ?? "archon",
      next.toISOString(),
      opts.kind ?? "cost",
      nowIso(),
    );
  return Number(r.lastInsertRowid);
}

export function listRecurring(): RecurringCost[] {
  const rows = db
    .prepare(`SELECT * FROM treasury_recurring WHERE active = 1 ORDER BY label`)
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: Number(r.id),
    label: String(r.label),
    amountUsd: Number(r.amount_usd),
    cadence: String(r.cadence),
    kind: (String(r.kind ?? "cost") === "credit" ? "credit" : "cost") as TreasuryKind,
    category: r.category as TreasuryCategory,
    attributedGodId: String(r.attributed_god_id),
    nextAccrueAt: String(r.next_accrue_at),
    active: Boolean(r.active),
  }));
}

/**
 * Ensure every active recurring cost has an entry for the current month.
 *
 * Time-based accrual advances `next_accrue_at` forward and assumes entries are
 * never deleted. If `treasury_entries` is ever reset while `treasury_recurring`
 * persists (a dev DB reset), the current month silently shows nothing. This
 * backfills that gap idempotently: for each active row whose most recent
 * scheduled charge lands in the current month, it records the charge only if no
 * entry for that row already exists this month — so it can never double-charge,
 * and it coexists with accrueRecurring at month boundaries.
 */
export function backfillCurrentMonth(): number {
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const monthEnd = new Date(monthStart);
  monthEnd.setMonth(monthEnd.getMonth() + 1);
  const startIso = monthStart.toISOString();

  const rows = db
    .prepare(`SELECT * FROM treasury_recurring WHERE active = 1`)
    .all() as Array<Record<string, unknown>>;
  let count = 0;
  for (const row of rows) {
    const cadence: RecurringCadence = String(row.cadence) === "yearly" ? "yearly" : "monthly";
    // Most recent scheduled charge = the cursor rolled back one cadence period.
    const lastCharge = new Date(String(row.next_accrue_at));
    retreat(lastCharge, cadence);
    if (lastCharge < monthStart || lastCharge >= monthEnd) continue; // not due this month

    const reference = `recurring:${row.id}`;
    const existing = db
      .prepare(`SELECT 1 FROM treasury_entries WHERE reference = ? AND created_at >= ? LIMIT 1`)
      .get(reference, startIso);
    if (existing) continue;

    recordRecurring({
      kind: String(row.kind ?? "cost"),
      label: String(row.label),
      amount_usd: Number(row.amount_usd),
      category: row.category as TreasuryCategory,
      attributed_god_id: String(row.attributed_god_id),
      reference,
    });
    count++;
  }
  return count;
}

/** Accrue any recurring costs whose next_accrue_at has passed. */
export function accrueRecurring(): number {
  const now = nowIso();
  const due = db
    .prepare(`SELECT * FROM treasury_recurring WHERE active = 1 AND next_accrue_at <= ?`)
    .all(now) as Array<Record<string, unknown>>;
  let count = 0;
  for (const row of due) {
    recordRecurring({
      kind: String(row.kind ?? "cost"),
      label: String(row.label),
      amount_usd: Number(row.amount_usd),
      category: row.category as TreasuryCategory,
      attributed_god_id: String(row.attributed_god_id),
      reference: `recurring:${row.id}`,
    });
    const next = new Date(String(row.next_accrue_at));
    advance(next, (String(row.cadence) === "yearly" ? "yearly" : "monthly"));
    db.prepare(`UPDATE treasury_recurring SET next_accrue_at = ? WHERE id = ?`).run(
      next.toISOString(),
      row.id,
    );
    count++;
  }
  return count;
}
