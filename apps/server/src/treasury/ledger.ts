import { db, nowIso } from "../core/db.ts";
import { OWNERS, isBusinessOwner, type OwnerKind } from "./owners.ts";

export type TreasuryKind = "cost" | "credit";
export type TreasuryCategory = "api" | "subscription" | "infra" | "trading" | "other";
export type TreasurySource = "auto" | "manual" | "recurring" | "zeus";

export interface TreasuryEntry {
  id: number;
  kind: TreasuryKind;
  label: string;
  amountUsd: number;
  category: TreasuryCategory;
  attributedGodId: string;
  source: TreasurySource;
  reference: string | null;
  createdAt: string;
}

export interface TreasurySummary {
  balance: number;
  totalCosts: number;
  totalCredits: number;
  weekNet: number;
  monthNet: number;
  allTimeProfit: number;
  negative: boolean;
  /** All-time personal-bucket costs, excluded from the business figures above. */
  personalCost: number;
  /** Business balance minus personal costs — the "everything" number for the UI toggle. */
  grandBalance: number;
}

function startOfWeekIso(): string {
  const d = new Date();
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function startOfMonthIso(): string {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

/** Net (credits − costs) since a timestamp, business owners only (excludes Personal). */
function netSince(since: string): number {
  const rows = db
    .prepare(
      `SELECT kind, attributed_god_id, amount_usd FROM treasury_entries WHERE created_at >= ?`,
    )
    .all(since) as Array<{ kind: string; attributed_god_id: string; amount_usd: number }>;
  let net = 0;
  for (const r of rows) {
    if (!isBusinessOwner(r.attributed_god_id)) continue;
    if (r.kind === "credit") net += r.amount_usd;
    else net -= r.amount_usd;
  }
  return net;
}

function totalsSplit(): { bizCosts: number; bizCredits: number; personalCosts: number } {
  const rows = db
    .prepare(`SELECT kind, attributed_god_id, amount_usd FROM treasury_entries`)
    .all() as Array<{ kind: string; attributed_god_id: string; amount_usd: number }>;
  let bizCosts = 0;
  let bizCredits = 0;
  let personalCosts = 0;
  for (const r of rows) {
    const biz = isBusinessOwner(r.attributed_god_id);
    if (r.kind === "credit") {
      if (biz) bizCredits += r.amount_usd;
    } else if (biz) {
      bizCosts += r.amount_usd;
    } else {
      personalCosts += r.amount_usd;
    }
  }
  return { bizCosts, bizCredits, personalCosts };
}

export function treasurySummary(): TreasurySummary {
  const { bizCosts, bizCredits, personalCosts } = totalsSplit();
  const balance = bizCredits - bizCosts;
  return {
    balance,
    totalCosts: bizCosts,
    totalCredits: bizCredits,
    weekNet: netSince(startOfWeekIso()),
    monthNet: netSince(startOfMonthIso()),
    allTimeProfit: balance,
    negative: balance < 0,
    personalCost: personalCosts,
    grandBalance: balance - personalCosts,
  };
}

export function recordCost(opts: {
  label: string;
  amountUsd: number;
  category?: TreasuryCategory;
  attributedGodId?: string;
  source?: TreasurySource;
  reference?: string;
}): number {
  const r = db
    .prepare(
      `INSERT INTO treasury_entries
        (kind, label, amount_usd, category, attributed_god_id, source, reference, created_at)
       VALUES ('cost', ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      opts.label,
      opts.amountUsd,
      opts.category ?? "other",
      opts.attributedGodId ?? "archon",
      opts.source ?? "manual",
      opts.reference ?? null,
      nowIso(),
    );
  return Number(r.lastInsertRowid);
}

export function recordCredit(opts: {
  label: string;
  amountUsd: number;
  category?: TreasuryCategory;
  attributedGodId?: string;
  source?: TreasurySource;
  reference?: string;
}): number {
  const r = db
    .prepare(
      `INSERT INTO treasury_entries
        (kind, label, amount_usd, category, attributed_god_id, source, reference, created_at)
       VALUES ('credit', ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      opts.label,
      opts.amountUsd,
      opts.category ?? "other",
      opts.attributedGodId ?? "archon",
      opts.source ?? "manual",
      opts.reference ?? null,
      nowIso(),
    );
  return Number(r.lastInsertRowid);
}

export function listEntries(opts: {
  since?: string;
  god?: string;
  limit?: number;
}): TreasuryEntry[] {
  let sql = `SELECT * FROM treasury_entries WHERE 1=1`;
  const params: unknown[] = [];
  if (opts.since) {
    sql += ` AND created_at >= ?`;
    params.push(opts.since);
  }
  if (opts.god) {
    sql += ` AND attributed_god_id = ?`;
    params.push(opts.god);
  }
  sql += ` ORDER BY created_at DESC LIMIT ?`;
  params.push(opts.limit ?? 100);
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map(rowToEntry);
}

function rowToEntry(row: Record<string, unknown>): TreasuryEntry {
  return {
    id: Number(row.id),
    kind: row.kind as TreasuryKind,
    label: String(row.label),
    amountUsd: Number(row.amount_usd),
    category: row.category as TreasuryCategory,
    attributedGodId: String(row.attributed_god_id),
    source: row.source as TreasurySource,
    reference: row.reference == null ? null : String(row.reference),
    createdAt: String(row.created_at),
  };
}

// --- Aggregated report (owner → vendor rollup) -----------------------------

export type ReportRange = "month" | "all";

export interface VendorTotal {
  vendor: string;
  costUsd: number;
}

export interface EarnSource {
  source: string;
  earningsUsd: number;
}

export interface OwnerReport {
  ownerId: string;
  kind: OwnerKind;
  costUsd: number;
  earningsUsd: number;
  vendors: VendorTotal[];
  earnSources: EarnSource[];
}

export interface TreasuryReport {
  range: ReportRange;
  month: string | null;
  owners: OwnerReport[];
  totals: {
    businessCost: number;
    businessEarnings: number;
    businessNet: number;
    personalCost: number;
    grandCost: number;
    grandNet: number;
  };
}

/** Collapse an entry to a vendor label so per-call costs roll into one running line. */
function vendorOf(e: TreasuryEntry): string {
  const ref = e.reference ?? "";
  if (ref.startsWith("llm:")) return "Claude (Anthropic)";
  if (ref.startsWith("tts:")) return "ElevenLabs";
  if (e.category === "trading" || ref.startsWith("trade-")) return "Tyche trading";
  return e.label; // subscriptions / manual costs group by their own label
}

function monthWindow(month?: string): { since: string; until: string; label: string } {
  const now = new Date();
  let y = now.getFullYear();
  let m = now.getMonth();
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    y = Number(month.slice(0, 4));
    m = Number(month.slice(5, 7)) - 1;
  }
  const since = new Date(y, m, 1);
  since.setHours(0, 0, 0, 0);
  const until = new Date(y, m + 1, 1);
  until.setHours(0, 0, 0, 0);
  const label = `${y}-${String(m + 1).padStart(2, "0")}`;
  return { since: since.toISOString(), until: until.toISOString(), label };
}

const OWNER_IDS = new Set(OWNERS.map((o) => o.id));

export function treasuryReport(range: ReportRange, month?: string): TreasuryReport {
  let rows: Array<Record<string, unknown>>;
  let monthLabel: string | null = null;
  if (range === "month") {
    const w = monthWindow(month);
    monthLabel = w.label;
    rows = db
      .prepare(
        `SELECT * FROM treasury_entries WHERE created_at >= ? AND created_at < ? ORDER BY created_at`,
      )
      .all(w.since, w.until) as Array<Record<string, unknown>>;
  } else {
    rows = db.prepare(`SELECT * FROM treasury_entries ORDER BY created_at`).all() as Array<
      Record<string, unknown>
    >;
  }

  const acc = new Map<
    string,
    { cost: number; earn: number; vendors: Map<string, number>; earnVendors: Map<string, number> }
  >();
  for (const o of OWNERS) acc.set(o.id, { cost: 0, earn: 0, vendors: new Map(), earnVendors: new Map() });

  for (const raw of rows) {
    const e = rowToEntry(raw);
    // Unknown attributions fold into HQ so nothing silently disappears.
    const oid = OWNER_IDS.has(e.attributedGodId) ? e.attributedGodId : "archon";
    const a = acc.get(oid)!;
    if (e.kind === "credit") {
      a.earn += e.amountUsd;
      a.earnVendors.set(e.label, (a.earnVendors.get(e.label) ?? 0) + e.amountUsd);
    } else {
      a.cost += e.amountUsd;
      const v = vendorOf(e);
      a.vendors.set(v, (a.vendors.get(v) ?? 0) + e.amountUsd);
    }
  }

  const owners: OwnerReport[] = OWNERS.map((o) => {
    const a = acc.get(o.id)!;
    const vendors = [...a.vendors.entries()]
      .map(([vendor, costUsd]) => ({ vendor, costUsd }))
      .sort((x, y) => y.costUsd - x.costUsd);
    const earnSources = [...a.earnVendors.entries()]
      .map(([source, earningsUsd]) => ({ source, earningsUsd }))
      .sort((x, y) => y.earningsUsd - x.earningsUsd);
    return { ownerId: o.id, kind: o.kind, costUsd: a.cost, earningsUsd: a.earn, vendors, earnSources };
  });

  let businessCost = 0;
  let businessEarnings = 0;
  let personalCost = 0;
  let personalEarnings = 0;
  for (const o of owners) {
    if (o.kind === "personal") {
      personalCost += o.costUsd;
      personalEarnings += o.earningsUsd;
    } else {
      businessCost += o.costUsd;
      businessEarnings += o.earningsUsd;
    }
  }
  const grandCost = businessCost + personalCost;
  return {
    range,
    month: monthLabel,
    owners,
    totals: {
      businessCost,
      businessEarnings,
      businessNet: businessEarnings - businessCost,
      personalCost,
      grandCost,
      grandNet: businessEarnings + personalEarnings - grandCost,
    },
  };
}
