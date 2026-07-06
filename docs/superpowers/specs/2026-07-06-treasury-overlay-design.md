# Treasury Overlay Rebuild — Design

Date: 2026-07-06
Status: Approved (design), pending implementation plan

## Problem

The Treasury overlay (`apps/client/src/ui/TreasuryBreakdown.tsx`) is both non-functional
and visually poor:

1. **Personal payments don't show.** Seeded personal subscriptions (Audible, BeatStars,
   Splice, etc.) don't appear on screen even with "Include personal" checked. They roll up
   under a single collapsed "Personal" owner row and/or carry $0 because accrual never ran.
2. **"Include personal" does too much.** It gates visibility of personal costs. It should
   only change the net math.
3. **Layout is crowded.** Everything is a full-width single column bunched at the panel
   edges; the profitability number isn't the visual anchor; a redundant bar-chart section
   plus a Chart/Table toggle add noise.

## Goals

- Profitability headline is the visual anchor at the top.
- The whole overlay is scannable on one screen: where money is going and coming from.
- Personal costs are **always visible**.
- "Include personal" does exactly one thing: fold personal costs into the headline Net.
- Fix the crowding.

## Non-goals

- No changes to how costs are *recorded* (LLM/TTS/trading attribution stays as-is).
- No new persistence, no editing of subscriptions from the UI (still seed/DB driven).

## Data behavior

### Personal always visible
The Personal group renders unconditionally. `includePersonal` no longer controls visibility
of any row or stat tile — it only selects which number the headline Net shows:

- Off → **Business net** = `businessEarnings − businessCost`
- On → **Grand net** = `grandNet` (business + personal), and the headline label reflects it.

The Costs and Earnings stat tiles continue to show business figures; only the big Net number
and its label switch with the toggle. (This matches the existing `totals.businessNet` /
`totals.grandNet` from `treasuryReport`.)

### Personal rows must carry real amounts
Confirm during implementation why seeded personal subs render empty. Expected cause: the
DB was never re-seeded/accrued after `seed.ts` gained the personal list, so no
`treasury_entries` exist for them in the current month. The fix ensures
`initTreasury()` → `seedTreasuryRecurring()` → `accrueRecurring()` produces current-month
entries so July shows real numbers. Verify against the live DB (query
`treasury_entries` for `attributed_god_id = 'personal'`) before claiming done — do not
assume the seed path is the cause.

## Layout (Option B, refined)

```
┌ Treasury ─────────────────── [◂ Jul 2026 ▸] [Month|All] [☐ Include personal] [×] ┐
│                                                                                   │
│  ┌─ Business net · July ─┐   ┌ Earn $460 ┐ ┌ Cost $318 ┐                          │
│  │      +$142.10         │   └───────────┘ └───────────┘                          │
│  └───────────────────────┘                                                        │
│                                                                                   │
│   Owner                                    Earn      Cost      Net                │
│   ── Gods ─────────────────────────────────────────────────────────              │
│   ● Tyche                             ▸    +$402     -$96     +$306                │
│   ● Zeus                              ▸      —       -$61      -$61                │
│   ● Apollo                            ▾    +$58      -$18      +$40                │
│       └ arb profit          +$58                                                  │
│       └ Claude (Anthropic)            -$18                                         │
│   ── HQ / Operations ──────────────────────────────────────────                   │
│   ● Hetzner                                  —       -$21      -$21                │
│   ── Personal · off the business books ────────────────────────                   │
│   ● BeatStars                                —     -$19.99   -$19.99               │
│   ● Audible                                  —      -$9.56    -$9.56               │
└───────────────────────────────────────────────────────────────────────────────────┘
```

### Summary band
- Big **Net** number (business net, or grand net when Include personal is on) with a label
  that names which it is.
- Two stat tiles: **Earnings** and **Costs** (business figures).
- Tone: green net when ≥ 0, rust when negative (reuse existing `tone-*` classes).

### Ledger
- One list, three groups in order: **Gods → HQ / Operations → Personal**.
- Column header row: `Owner · Earn · Cost · Net`, right-aligned numeric columns.
- **One row per owner.** Row shows owner name (with accent dot / `GodHeadIcon`), Earn, Cost,
  and Net (= earn − cost). Net is colored green/rust.
- **Expand on click** (owners with detail): reveals sub-lines — cost vendors (from
  `OwnerReport.vendors`) and earnings sources when applicable. **The report must gain an
  earnings-source rollup:** today `treasuryReport` aggregates credits into a single
  `earningsUsd` per owner with no breakdown. Add an `earnSources: VendorTotal[]` (or
  similarly named) array on `OwnerReport`, built by rolling up credit entries by
  `vendorOf`/label the same way costs already roll up into `vendors`. If an owner has one
  earnings source, the expand shows one line; that's fine.
- Personal group carries a "off the business books" note and always renders. Its rows'
  Net = negative cost.

### Spacing (first-class requirement)
The overlay must feel open and smooth, not squished. Today content runs right to the panel
border. Required:
- Generous, consistent inner padding on the panel so **no** text, number, or row edge
  touches the panel border — a clear margin all the way around.
- Comfortable vertical rhythm between the summary band, group labels, and rows (rows should
  breathe, not stack tightly).
- Column gutters between Owner / Earn / Cost / Net so numbers aren't jammed together or
  against the right edge.
- Reasonable, not excessive — enough air to read cleanly, without wasting the panel.

This is a primary acceptance criterion: a reviewer glancing at the result should immediately
see the "bunched at the edges" problem is gone.

## Controls
- **Keep:** month nav (`◂ ▸`), Month / All-time segment, Include personal switch, Close.
- **Remove:** the Chart / Table segmented toggle.

## Code changes
- `TreasuryBreakdown.tsx`: rebuild render to the layout above. Remove the `view`
  (chart/table) state, the `TreasuryTable` component, the "Spend by god" bar-chart section,
  and the old `OwnerGroup` earn/cost markup (replace with the 3-column row + expand).
- Keep using `agentApi.treasuryReport`, `ownerMeta`, `GodHeadIcon`, and the existing
  `totals` fields. **One additive API change:** `OwnerReport` gains `earnSources`
  (per-owner credit rollup) so the expand can show earnings sources; the client type in
  `agentApi.ts` mirrors it. Cost `vendors` and the business/grand totals are unchanged.
- `overlay.css`: new styles for the summary band, ledger header, 3-column rows, group
  labels, and expand rows; remove now-dead bar-chart/table styles.
- Server (`ledger.ts`): add the `earnSources` credit rollup to `treasuryReport` /
  `OwnerReport`. No schema or route change. Confirm seed + accrual populate personal
  entries for the current month.

## Testing
- Server (`treasury.test.ts`): assert personal costs are excluded from `businessNet`,
  included in `grandNet`, and that the report lists personal owners with non-zero amounts
  after seed + accrue.
- Client: `npm run dev`, open overlay — confirm personal rows show **without** the toggle,
  expand reveals sub-lines, and the headline Net switches correctly business ↔ grand when
  toggling Include personal.

## Out of scope / later
- Net trend chart, editing subscriptions from the UI, drachma conversion display.
