import { opps, futureGods } from "@/game/world/agentStates";

/** Display metadata for a treasury "owner" (a god, HQ, or Personal). */
export interface OwnerMeta {
  id: string;
  name: string;
  accent: string;
  hasPortrait: boolean;
}

const GODS: OwnerMeta[] = [...opps, ...futureGods].map((o) => ({
  id: o.id,
  name: o.name,
  accent: o.accent,
  hasPortrait: true,
}));

/** Non-god buckets have no pixel portrait — rendered as an accent badge instead. */
const NON_GODS: OwnerMeta[] = [
  { id: "archon", name: "HQ / Operations", accent: "#c98b3a", hasPortrait: false },
  { id: "personal", name: "Personal", accent: "#8b7fae", hasPortrait: false },
];

const BY_ID: Record<string, OwnerMeta> = Object.fromEntries(
  [...GODS, ...NON_GODS].map((m) => [m.id, m]),
);

export function ownerMeta(id: string): OwnerMeta {
  return BY_ID[id] ?? { id, name: id, accent: "#c98b3a", hasPortrait: false };
}
