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
  { label: "Claude Code (max)", amountUsd: 200, ownerId: "archon" },
  { label: "ChatGPT Pro", amountUsd: 21.27, ownerId: "archon" },
  // ElevenLabs voice plan covers ALL god voices (shared HQ infra), billed yearly.
  // Amortized to 1/12 per month so the monthly view isn't spiked by the lump;
  // the "(charged yearly)" label flags the real billing cadence. Per-use TTS is
  // still metered to each god separately.
  { label: "ElevenLabs (charged yearly)", amountUsd: config.treasury.elevenlabsSubscriptionUsd / 12, ownerId: "archon" },
  // Personal — unrelated to Olympus (tracked separately, off the business books)
  { label: "Prime Video / Paramount+", amountUsd: 14.88, ownerId: "personal" },
  { label: "Audible", amountUsd: 9.56, ownerId: "personal" },
  { label: "BeatStars", amountUsd: 19.99, ownerId: "personal" },
  // Billed yearly; amortized to 1/12 per month (see ElevenLabs note above).
  { label: "AutoTune (charged yearly)", amountUsd: 319.05 / 12, ownerId: "personal" },
  { label: "Splice Serum 2", amountUsd: 10.62, ownerId: "personal" },
  { label: "Splice", amountUsd: 9.56, ownerId: "personal" },
  { label: "Soundcloud", amountUsd: 6.65, ownerId: "personal" },
  { label: "Spitfire Audio", amountUsd: 12.99, ownerId: "personal" },
];

export function seedTreasuryRecurring(): void {
  // Cursor is no longer paid — retire it and drop its entries so it's gone.
  db.prepare(`UPDATE treasury_recurring SET active = 0 WHERE label = 'Cursor subscription'`).run();
  db.prepare(`DELETE FROM treasury_entries WHERE label = 'Cursor subscription'`).run();

  // Claude Code was renamed to "Claude Code (max)" and repriced 21.27 -> 200.
  // Retire old labels + drop their entries so the new seed line replaces them.
  for (const old of ["Claude Code", "Claude Code (ax)"]) {
    db.prepare(`UPDATE treasury_recurring SET active = 0 WHERE label = ?`).run(old);
    db.prepare(`DELETE FROM treasury_entries WHERE label = ?`).run(old);
  }

  // ElevenLabs moved from a per-Zeus $5/mo line to a shared HQ yearly plan.
  // Retire the old recurring row and drop the flat subscription charges it
  // accrued to Zeus (metered "ElevenLabs TTS (zeus)" usage stays on Zeus).
  db.prepare(`UPDATE treasury_recurring SET active = 0 WHERE label = 'ElevenLabs Starter'`).run();
  db.prepare(`DELETE FROM treasury_entries WHERE label = 'ElevenLabs Starter'`).run();

  // Yearly subs are now amortized into monthly "(charged yearly)" lines. Retire
  // the old lump-sum rows and drop their lump entries so the two don't double up.
  for (const old of ["AutoTune", "ElevenLabs (voices)"]) {
    db.prepare(`UPDATE treasury_recurring SET active = 0 WHERE label = ?`).run(old);
    db.prepare(`DELETE FROM treasury_entries WHERE label = ?`).run(old);
  }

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
