/**
 * Canonical treasury "owner" roster — the source of truth for who a cost/credit
 * is attributed to. Used by the aggregation report so every god renders even at
 * $0, and to split business vs personal totals.
 *
 * Display accents/portraits live client-side (agentStates / character.ts); the
 * server only needs ids, names, and kind.
 */

export type OwnerKind = "god" | "hq" | "personal";

export interface Owner {
  id: string;
  displayName: string;
  kind: OwnerKind;
}

/** Ordered: gods first (world order), then HQ, then Personal. */
export const OWNERS: Owner[] = [
  { id: "zeus", displayName: "Zeus", kind: "god" },
  { id: "oracle", displayName: "The Oracle", kind: "god" },
  { id: "apollo", displayName: "Apollo", kind: "god" },
  { id: "tyche", displayName: "Tyche", kind: "god" },
  { id: "athena", displayName: "Athena", kind: "god" },
  { id: "hermes", displayName: "Hermes", kind: "god" },
  { id: "hephaestus", displayName: "Hephaestus", kind: "god" },
  { id: "poseidon", displayName: "Poseidon", kind: "god" },
  { id: "demeter", displayName: "Demeter", kind: "god" },
  { id: "archon", displayName: "HQ / Operations", kind: "hq" },
  { id: "personal", displayName: "Personal", kind: "personal" },
];

const BY_ID = new Map(OWNERS.map((o) => [o.id, o]));

/** Unknown ids fall back to HQ so a stray attribution never vanishes from the report. */
export function ownerKind(id: string): OwnerKind {
  return BY_ID.get(id)?.kind ?? "hq";
}

export function ownerName(id: string): string {
  return BY_ID.get(id)?.displayName ?? id;
}

/** Everything except the Personal bucket counts toward the Olympus business. */
export function isBusinessOwner(id: string): boolean {
  return ownerKind(id) !== "personal";
}
