import { config } from "../config.ts";
import { addRecurring, type RecurringCadence } from "./recurring.ts";
import { db } from "../core/db.ts";

interface SubSeed {
  label: string;
  amountUsd: number;
  ownerId: string;
  cadence?: RecurringCadence;
}

const SUBSCRIPTIONS: SubSeed[] = [
  // HQ / Operations — shared Olympus infra + dev tools (not tied to one god)
  { label: "Hetzner server", amountUsd: config.treasury.hetznerSubscriptionUsd, ownerId: "archon" },
  { label: "Lovable subscription", amountUsd: config.treasury.lovableSubscriptionUsd, ownerId: "archon" },
  { label: "Claude Code", amountUsd: 21.27, ownerId: "archon" },
  { label: "ChatGPT Pro", amountUsd: 21.27, ownerId: "archon" },
  // Zeus — his voice
  { label: "ElevenLabs Starter", amountUsd: config.treasury.elevenlabsSubscriptionUsd, ownerId: "zeus" },
  // Personal — unrelated to Olympus (tracked separately, off the business books)
  { label: "Prime Video / Paramount+", amountUsd: 14.88, ownerId: "personal" },
  { label: "Audible", amountUsd: 9.56, ownerId: "personal" },
  { label: "BeatStars", amountUsd: 19.99, ownerId: "personal" },
  { label: "AutoTune", amountUsd: 319.05, ownerId: "personal", cadence: "yearly" },
  { label: "Splice Serum 2", amountUsd: 10.62, ownerId: "personal" },
  { label: "Splice", amountUsd: 9.56, ownerId: "personal" },
  { label: "Soundcloud", amountUsd: 6.65, ownerId: "personal" },
  { label: "Spitfire Audio", amountUsd: 12.99, ownerId: "personal" },
];

export function seedTreasuryRecurring(): void {
  // Cursor is no longer paid — retire it if a prior seed added it.
  db.prepare(`UPDATE treasury_recurring SET active = 0 WHERE label = 'Cursor subscription'`).run();

  // Idempotent per-label: adds any missing subscription without duplicating
  // ones already seeded on an existing DB.
  for (const s of SUBSCRIPTIONS) ensureRecurring(s);
}

function ensureRecurring(s: SubSeed): void {
  const existing = db.prepare("SELECT id FROM treasury_recurring WHERE label = ?").get(s.label);
  if (existing) return;
  addRecurring({
    label: s.label,
    amountUsd: s.amountUsd,
    category: "subscription",
    attributedGodId: s.ownerId,
    cadence: s.cadence,
  });
}
