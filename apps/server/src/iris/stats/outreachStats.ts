import { db } from "../../core/db.ts";

/**
 * The learning loop: join every SENT draft to its self-labelled features and the
 * lead's outcome, then aggregate reply-rates per dimension. buildPlaybook() turns
 * proven winners into a line injected back into the drafter's prompt.
 *
 * Outcomes are computed live (no snapshots): replied_14d = an inbound email within
 * 14 days of the send; intent = lead reached soft/strong; won = stage closed_won.
 * ponytail: plain SQL + JS group-by; no ML. Aggregation IS the "learning".
 */

const DIMENSIONS = ["kind", "subject_style", "opening_type", "tone", "cuisine", "price_tier"] as const;
type Dimension = (typeof DIMENSIONS)[number];

interface SentRow {
  kind: string | null;
  subject_style: string | null;
  opening_type: string | null;
  tone: string | null;
  cuisine: string | null;
  price_tier: string | null;
  intent_tier: string | null;
  stage: string;
  replied: number;
}

export interface DimValueStat {
  value: string;
  sent: number;
  replied: number;
  replyRate: number;
  intentReached: number;
  closedWon: number;
}

export interface OutreachStats {
  totalSent: number;
  totalReplied: number;
  replyRate: number;
  dims: Record<Dimension, DimValueStat[]>;
}

function sentRows(): SentRow[] {
  return db
    .prepare(
      `SELECT d.kind, f.subject_style, f.opening_type, f.tone, f.cuisine, f.price_tier,
              l.stage, l.intent_tier,
              EXISTS(
                SELECT 1 FROM iris_emails e
                WHERE e.lead_id = d.lead_id AND e.direction = 'inbound'
                  AND julianday(e.received_at) >= julianday(d.sent_at)
                  AND julianday(e.received_at) <= julianday(d.sent_at) + 14
              ) AS replied
       FROM iris_outreach_drafts d
       LEFT JOIN iris_email_features f ON f.draft_id = d.id
       JOIN iris_leads l ON l.id = d.lead_id
       WHERE d.status = 'sent' AND d.sent_at IS NOT NULL`,
    )
    .all() as SentRow[];
}

export function outreachStats(): OutreachStats {
  const rows = sentRows();
  const totalSent = rows.length;
  const totalReplied = rows.reduce((n, r) => n + (r.replied ? 1 : 0), 0);

  const dims = {} as Record<Dimension, DimValueStat[]>;
  for (const dim of DIMENSIONS) {
    const byValue = new Map<string, DimValueStat>();
    for (const r of rows) {
      const value = r[dim];
      if (!value) continue;
      let s = byValue.get(value);
      if (!s) {
        s = { value, sent: 0, replied: 0, replyRate: 0, intentReached: 0, closedWon: 0 };
        byValue.set(value, s);
      }
      s.sent += 1;
      if (r.replied) s.replied += 1;
      if (r.intent_tier === "soft" || r.intent_tier === "strong") s.intentReached += 1;
      if (r.stage === "closed_won") s.closedWon += 1;
    }
    dims[dim] = [...byValue.values()]
      .map((s) => ({ ...s, replyRate: s.sent ? s.replied / s.sent : 0 }))
      .sort((a, b) => b.replyRate - a.replyRate);
  }

  return {
    totalSent,
    totalReplied,
    replyRate: totalSent ? totalReplied / totalSent : 0,
    dims,
  };
}

// Thresholds are deliberate guesses — revisit after the first ~100 sends.
// ponytail: 30 sends before any playbook; a pattern needs 8 samples and 1.5x lift.
const MIN_SENT = 30;
const MIN_SAMPLES = 8;
const LIFT = 1.5;

const DIM_LABEL: Record<Dimension, string> = {
  kind: "Email kind",
  subject_style: "Subject style",
  opening_type: "Opening",
  tone: "Tone",
  cuisine: "Cuisine",
  price_tier: "Price tier",
};

/** One line per proven-winning pattern, or null until there's enough signal. */
export function buildPlaybook(): string | null {
  const stats = outreachStats();
  if (stats.totalSent < MIN_SENT || stats.replyRate === 0) return null;
  const lines: string[] = [];
  for (const dim of DIMENSIONS) {
    for (const s of stats.dims[dim]) {
      if (s.sent >= MIN_SAMPLES && s.replyRate >= stats.replyRate * LIFT) {
        lines.push(
          `- ${DIM_LABEL[dim]} "${s.value}": ${s.replied}/${s.sent} replied (${Math.round(
            s.replyRate * 100,
          )}%) vs ${Math.round(stats.replyRate * 100)}% overall.`,
        );
      }
    }
  }
  return lines.length ? lines.join("\n") : null;
}
