# Treasury Overlay Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the Treasury overlay so it's functional and readable — profitability headline on top, a scannable per-owner ledger (Earn · Cost · Net) with expandable line items, personal costs always visible, and generous spacing so nothing bunches at the panel edge.

**Architecture:** Server report gains a per-owner earnings-source rollup (mirroring the existing cost `vendors` rollup). The client overlay is rebuilt into a summary band + single grouped ledger (Gods → HQ → Personal); the "Include personal" toggle only switches the headline Net number. The Chart/Table toggle and bar-chart view are removed.

**Tech Stack:** Fastify + better-sqlite3 (server, `.ts` via tsx), React + TypeScript (client), plain CSS (`overlay.css`). Server tests use `node:test` + `node:assert`.

## Global Constraints

- No commits unless the user explicitly asks — but this plan's tasks each END with a commit step; that is the explicit standing request for this work. Do not commit anything outside the listed files.
- `TreasuryReport.totals` shape is unchanged. The only additive API change is `earnSources` on `OwnerReport`.
- Personal costs render on screen unconditionally. `includePersonal` controls ONLY which number the headline Net shows (off = `businessNet`, on = `grandNet`).
- Spacing is an acceptance criterion: no text/number/row edge may touch the panel border; rows must breathe. Reasonable, not excessive.
- Windows/PowerShell: use `Invoke-RestMethod` for HTTP checks, not the `curl` alias.
- Run server tests with: `cd apps/server && npx tsx --test src/treasury/treasury.test.ts`

---

### Task 1: Add earnings-source rollup to the server report

**Files:**
- Modify: `apps/server/src/treasury/ledger.ts` (interfaces near line 193-218; `treasuryReport` line 247-316)
- Test: `apps/server/src/treasury/treasury.test.ts` (add a case in the existing `describe("treasury ledger")` block)

**Interfaces:**
- Consumes: existing `treasuryReport(range, month?)`, `OwnerReport`, `VendorTotal`, `vendorOf`.
- Produces: `EarnSource { source: string; earningsUsd: number }` and `OwnerReport.earnSources: EarnSource[]` — a per-owner rollup of credit entries by `vendorOf` label, sorted descending by amount. Consumed by Task 2 (client type + expand rows).

- [ ] **Step 1: Write the failing test**

Add this case inside `describe("treasury ledger", () => { ... })` in `apps/server/src/treasury/treasury.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/server && npx tsx --test src/treasury/treasury.test.ts`
Expected: FAIL — `tyche.earnSources` is `undefined` (property does not exist), test errors on `.find`.

- [ ] **Step 3: Add the `EarnSource` type and `earnSources` field**

In `apps/server/src/treasury/ledger.ts`, add the interface right after `VendorTotal` (line ~196):

```ts
export interface EarnSource {
  source: string;
  earningsUsd: number;
}
```

Then add the field to `OwnerReport` (after `vendors: VendorTotal[];`):

```ts
export interface OwnerReport {
  ownerId: string;
  kind: OwnerKind;
  costUsd: number;
  earningsUsd: number;
  vendors: VendorTotal[];
  earnSources: EarnSource[];
}
```

- [ ] **Step 4: Build the rollup in `treasuryReport`**

In `treasuryReport`, change the accumulator to also track credit vendors. Replace the accumulator init and the per-row loop body:

```ts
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
      const v = vendorOf(e);
      a.earnVendors.set(v, (a.earnVendors.get(v) ?? 0) + e.amountUsd);
    } else {
      a.cost += e.amountUsd;
      const v = vendorOf(e);
      a.vendors.set(v, (a.vendors.get(v) ?? 0) + e.amountUsd);
    }
  }
```

Then in the `owners` map, build and include `earnSources`:

```ts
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
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd apps/server && npx tsx --test src/treasury/treasury.test.ts`
Expected: PASS — all cases green, including the new earnings-source case.

- [ ] **Step 6: Commit**

```bash
git add apps/server/src/treasury/ledger.ts apps/server/src/treasury/treasury.test.ts
git commit -m "feat(treasury): roll credits into per-owner earnings sources"
```

---

### Task 2: Rebuild the overlay component and styles

**Files:**
- Modify: `apps/client/src/net/agentApi.ts` (interfaces near line 286-297)
- Rewrite: `apps/client/src/ui/TreasuryBreakdown.tsx` (full file)
- Modify: `apps/client/src/styles/overlay.css` (treasury section ~line 1395-1459)

**Interfaces:**
- Consumes: `agentApi.treasuryReport`, `OwnerReport` (now with `earnSources`), `TreasuryReport.totals` (`businessNet`, `grandNet`, `businessEarnings`, `businessCost`), `ownerMeta(id)`, `GodHeadIcon`.
- Produces: the rebuilt overlay. No exports change; `TreasuryBreakdown({ onClose })` stays the same.

This task has no unit test (React UI with no component-test harness in this repo); it ends with a manual verification step against the running app, then a commit.

- [ ] **Step 1: Mirror the API type on the client**

In `apps/client/src/net/agentApi.ts`, add after `VendorTotal` (line ~289):

```ts
export interface EarnSource {
  source: string;
  earningsUsd: number;
}
```

And add the field to `OwnerReport`:

```ts
export interface OwnerReport {
  ownerId: string;
  kind: "god" | "hq" | "personal";
  costUsd: number;
  earningsUsd: number;
  vendors: VendorTotal[];
  earnSources: EarnSource[];
}
```

- [ ] **Step 2: Rewrite `TreasuryBreakdown.tsx`**

Replace the ENTIRE contents of `apps/client/src/ui/TreasuryBreakdown.tsx` with:

```tsx
import { useCallback, useEffect, useMemo, useState } from "react";
import { agentApi, type OwnerReport, type TreasuryReport } from "@/net/agentApi";
import { GodHeadIcon } from "./components/GodHeadIcon";
import { ownerMeta } from "./treasuryRoster";

interface Props {
  onClose: () => void;
}

function usd(n: number): string {
  return `$${n.toFixed(2)}`;
}
function signedUsd(n: number): string {
  return `${n < 0 ? "-" : "+"}$${Math.abs(n).toFixed(2)}`;
}
function monthParamOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function TreasuryBreakdown({ onClose }: Props) {
  const [report, setReport] = useState<TreasuryReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<"month" | "all">("month");
  const [viewMonth, setViewMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [includePersonal, setIncludePersonal] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const month = monthParamOf(viewMonth);
  const isCurrentMonth = useMemo(() => {
    const now = new Date();
    return viewMonth.getFullYear() === now.getFullYear() && viewMonth.getMonth() === now.getMonth();
  }, [viewMonth]);

  const refresh = useCallback(async () => {
    try {
      const r = await agentApi.treasuryReport({ range, month });
      setReport(r);
      setError(null);
    } catch {
      setError("Treasury offline — start the agent server.");
    }
  }, [range, month]);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => void refresh(), 30000);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const gods = report?.owners.filter((o) => o.kind === "god") ?? [];
  const hq = report?.owners.filter((o) => o.kind === "hq") ?? [];
  const personal = report?.owners.filter((o) => o.kind === "personal") ?? [];
  const t = report?.totals;

  const scopeLabel =
    range === "all" ? "All-time" : viewMonth.toLocaleString(undefined, { month: "long", year: "numeric" });
  const net = t ? (includePersonal ? t.grandNet : t.businessNet) : 0;

  return (
    <div className="dash-backdrop" onClick={onClose}>
      <div className="dash-panel treasury-panel treasury-panel--wide" onClick={(e) => e.stopPropagation()}>
        <header className="treasury-header">
          <div>
            <h2>Treasury</h2>
            <p className="treasury-sub">Costs &amp; earnings by god — {scopeLabel}</p>
          </div>
          <button type="button" className="tyche-btn tyche-btn--ghost" onClick={onClose}>
            Close
          </button>
        </header>

        <div className="treasury-controls">
          <div className={`treasury-monthnav ${range === "all" ? "is-dim" : ""}`}>
            <button
              type="button"
              className="treasury-navbtn"
              disabled={range === "all"}
              onClick={() => setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
              aria-label="Previous month"
            >
              ◂
            </button>
            <span className="treasury-monthlabel">
              {viewMonth.toLocaleString(undefined, { month: "short", year: "numeric" })}
            </span>
            <button
              type="button"
              className="treasury-navbtn"
              disabled={range === "all" || isCurrentMonth}
              onClick={() => setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
              aria-label="Next month"
            >
              ▸
            </button>
          </div>

          <div className="treasury-seg">
            <button
              type="button"
              className={`treasury-seg-btn ${range === "month" ? "is-active" : ""}`}
              onClick={() => setRange("month")}
            >
              Month
            </button>
            <button
              type="button"
              className={`treasury-seg-btn ${range === "all" ? "is-active" : ""}`}
              onClick={() => setRange("all")}
            >
              All-time
            </button>
          </div>

          <label className="treasury-switch">
            <input
              type="checkbox"
              checked={includePersonal}
              onChange={(e) => setIncludePersonal(e.target.checked)}
            />
            Include personal
          </label>
        </div>

        {error && <p className="tyche-error">{error}</p>}
        {!report && !error && <p className="tyche-muted">Loading…</p>}

        {t && (
          <div className="treasury-summary">
            <div className={`treasury-net ${net < 0 ? "is-neg" : "is-pos"}`}>
              <div className="treasury-net-val">{signedUsd(net)}</div>
              <div className="treasury-net-label">
                {includePersonal ? "Net · incl. personal" : "Business net"} · {scopeLabel}
              </div>
            </div>
            <div className="treasury-summary-stats">
              <div className="treasury-stat">
                <div className="treasury-stat-val is-earn">{usd(t.businessEarnings)}</div>
                <div className="treasury-stat-label">Earnings</div>
              </div>
              <div className="treasury-stat">
                <div className="treasury-stat-val is-cost">{usd(t.businessCost)}</div>
                <div className="treasury-stat-label">Costs</div>
              </div>
            </div>
          </div>
        )}

        {report && (
          <div className="treasury-ledger">
            <div className="treasury-ledger-head">
              <span className="treasury-col-name">Owner</span>
              <span className="treasury-col-num">Earn</span>
              <span className="treasury-col-num">Cost</span>
              <span className="treasury-col-num">Net</span>
              <span className="treasury-col-caret" />
            </div>
            <OwnerGroup title="Gods" owners={gods} expanded={expanded} onToggle={toggleExpand} />
            <OwnerGroup title="HQ / Operations" owners={hq} expanded={expanded} onToggle={toggleExpand} />
            <OwnerGroup
              title="Personal"
              note="off the business books"
              owners={personal}
              expanded={expanded}
              onToggle={toggleExpand}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function OwnerGroup({
  title,
  note,
  owners,
  expanded,
  onToggle,
}: {
  title: string;
  note?: string;
  owners: OwnerReport[];
  expanded: Set<string>;
  onToggle: (id: string) => void;
}) {
  if (owners.length === 0) return null;
  return (
    <section className="treasury-group">
      <div className="treasury-group-head">
        <h3 className="treasury-group-title">{title}</h3>
        {note && <span className="treasury-group-note">{note}</span>}
      </div>
      {owners.map((o) => {
        const meta = ownerMeta(o.ownerId);
        const isOpen = expanded.has(o.ownerId);
        const net = o.earningsUsd - o.costUsd;
        const canOpen = o.vendors.length > 0 || o.earnSources.length > 0;
        const isEmpty = o.costUsd === 0 && o.earningsUsd === 0;
        return (
          <div key={o.ownerId} className={`treasury-owner ${isEmpty ? "is-empty" : ""}`}>
            <button
              type="button"
              className="treasury-owner-row"
              onClick={() => canOpen && onToggle(o.ownerId)}
              style={{ cursor: canOpen ? "pointer" : "default" }}
            >
              <span className="treasury-col-name">
                <GodHeadIcon godId={o.ownerId} size={22} />
                <span className="treasury-owner-name">{meta.name}</span>
              </span>
              <span className="treasury-col-num is-earn">
                {o.earningsUsd > 0 ? `+${usd(o.earningsUsd)}` : "—"}
              </span>
              <span className="treasury-col-num is-cost">
                {o.costUsd > 0 ? `-${usd(o.costUsd)}` : "—"}
              </span>
              <span className={`treasury-col-num treasury-owner-net ${net < 0 ? "is-neg" : "is-pos"}`}>
                {isEmpty ? "—" : signedUsd(net)}
              </span>
              <span className="treasury-col-caret">{canOpen ? (isOpen ? "▾" : "▸") : ""}</span>
            </button>
            {isOpen && (
              <div className="treasury-sublines">
                {o.earnSources.map((s) => (
                  <div key={`e-${s.source}`} className="treasury-subline">
                    <span className="treasury-subline-name">{s.source}</span>
                    <span className="treasury-subline-amt is-earn">+{usd(s.earningsUsd)}</span>
                  </div>
                ))}
                {o.vendors.map((v) => (
                  <div key={`c-${v.vendor}`} className="treasury-subline">
                    <span className="treasury-subline-name">{v.vendor}</span>
                    <span className="treasury-subline-amt is-cost">-{usd(v.costUsd)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
```

- [ ] **Step 3: Replace the treasury CSS**

In `apps/client/src/styles/overlay.css`, keep `.treasury-panel--wide` (line ~1416) but ADD generous panel padding and the new layout classes. Add this block immediately after the existing `.treasury-panel--wide { max-width: 960px; }` line, and DELETE the now-unused rules `.treasury-owner-head`, `.treasury-owner-earn`, `.treasury-owner-cost`, `.treasury-caret`, `.treasury-vendors`, `.treasury-vendor`, `.treasury-vendor-name`, `.treasury-vendor-track`, `.treasury-vendor-fill`, `.treasury-vendor-cost`, and `.treasury-seg--right` (lines ~1443-1459 and ~1430):

```css
/* Breathing room: content never touches the panel edge. */
.treasury-panel { padding: 26px 30px 30px; }

/* Summary band: big Net + two stat tiles */
.treasury-summary { display: flex; gap: 14px; align-items: stretch; margin-bottom: 22px; }
.treasury-net {
  flex: 1.5; background: rgba(0, 0, 0, 0.25); border: 1px solid rgba(245, 200, 76, 0.2);
  border-radius: 12px; padding: 16px 18px; display: flex; flex-direction: column; justify-content: center; gap: 4px;
}
.treasury-net-val { font-size: 32px; font-weight: 700; letter-spacing: -0.5px; font-variant-numeric: tabular-nums; }
.treasury-net.is-pos .treasury-net-val { color: #8fd07e; }
.treasury-net.is-neg .treasury-net-val { color: #e08a6f; }
.treasury-net-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--text-soft); }
.treasury-summary-stats { flex: 1; display: flex; gap: 10px; }
.treasury-stat {
  flex: 1; background: rgba(0, 0, 0, 0.25); border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px; padding: 14px; display: flex; flex-direction: column; justify-content: center; gap: 4px;
}
.treasury-stat-val { font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; }
.treasury-stat-val.is-earn { color: var(--gold-light); }
.treasury-stat-val.is-cost { color: #e08a6f; }
.treasury-stat-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--text-soft); }

/* Ledger: header + rows share one grid */
.treasury-ledger { display: flex; flex-direction: column; }
.treasury-ledger-head,
.treasury-owner-row {
  display: grid; grid-template-columns: 1fr 96px 96px 96px 22px;
  align-items: center; gap: 14px;
}
.treasury-ledger-head {
  padding: 0 4px 8px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px;
  color: var(--text-soft); border-bottom: 1px solid rgba(245, 200, 76, 0.2);
}
.treasury-col-num { text-align: right; font-variant-numeric: tabular-nums; }
.treasury-col-caret { text-align: center; }

.treasury-owner { border-bottom: 1px solid rgba(255, 255, 255, 0.06); }
.treasury-owner.is-empty { opacity: 0.45; }
.treasury-owner-row {
  width: 100%; background: transparent; border: none; cursor: pointer;
  padding: 11px 4px; color: inherit; text-align: left;
}
.treasury-owner-row:hover { background: rgba(245, 200, 76, 0.05); }
.treasury-col-name { display: flex; align-items: center; gap: 9px; min-width: 0; }
.treasury-owner-name { font-size: 14px; color: var(--marble-light); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.treasury-col-num.is-earn { color: #a6e3a1; }
.treasury-col-num.is-cost { color: #e08a6f; }
.treasury-owner-net { font-weight: 700; }
.treasury-owner-net.is-pos { color: #8fd07e; }
.treasury-owner-net.is-neg { color: #e08a6f; }
.treasury-caret { font-size: 11px; color: var(--text-soft); }

/* Expanded sub-lines (earnings sources + cost vendors) */
.treasury-sublines { padding: 2px 4px 12px 40px; display: flex; flex-direction: column; gap: 7px; }
.treasury-subline { display: flex; justify-content: space-between; gap: 12px; font-size: 12px; }
.treasury-subline-name { color: var(--text-soft); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.treasury-subline-amt { font-variant-numeric: tabular-nums; white-space: nowrap; }
.treasury-subline-amt.is-earn { color: #a6e3a1; }
.treasury-subline-amt.is-cost { color: var(--text-soft); }

.treasury-group { margin-top: 18px; }
```

Note: keep the existing `.treasury-group`, `.treasury-group-head`, `.treasury-group-title`, `.treasury-group-note` rules (lines ~1437-1441) — they're reused. If the added `.treasury-group { margin-top: 18px; }` conflicts with the existing `margin-top: 14px`, delete the old one and keep the new.

- [ ] **Step 4: Typecheck**

Run: `cd "c:\Users\brook\Mount Olympus\Mount-Olympus" && npm run typecheck`
Expected: PASS — no type errors. (Confirms client `OwnerReport.earnSources` matches usage.)

- [ ] **Step 5: Manual verification against the running app**

Start the app: `npm run dev`. Open the client (`:5173`), open the Treasury overlay. Confirm ALL of:
1. Personal line items (Audible, BeatStars, Splice, etc.) are visible **without** touching "Include personal".
2. Toggling "Include personal" changes ONLY the big Net number + its label (business net ↔ incl. personal); personal rows stay visible either way.
3. Each owner row shows Earn / Cost / Net aligned in columns; clicking a row expands to show earnings sources (green) and cost vendors under it.
4. Spacing: no number or row touches the panel edge; the layout reads open, not squished. Compare against the old crowded version.
5. Chart/Table toggle is gone; no bar-chart section.

If personal rows show $0 or are missing, STOP and do Task 3 before committing.

- [ ] **Step 6: Commit**

```bash
git add apps/client/src/net/agentApi.ts apps/client/src/ui/TreasuryBreakdown.tsx apps/client/src/styles/overlay.css
git commit -m "feat(treasury): rebuild overlay — summary band + per-owner Earn/Cost/Net ledger"
```

---

### Task 3: Verify personal payments populate end-to-end

**Files:** none changed unless a data gap is found. This task confirms the seeded personal subscriptions actually exist as `treasury_entries` for the current month, which is what makes them render.

**Interfaces:** Consumes the running server's `/treasury/report` endpoint and `initTreasury()` seed+accrue path (`apps/server/src/treasury/routes.ts:95-100`, `seed.ts`, `recurring.ts`).

- [ ] **Step 1: Restart the server so seed + accrual run**

`initTreasury()` runs `seedTreasuryRecurring()` then `accrueRecurring()` on boot. The seed is idempotent per-label; accrual records any due recurring cost for the current month. Restart the server:

Run: `cd "c:\Users\brook\Mount Olympus\Mount-Olympus" && npm run dev:server`

- [ ] **Step 2: Query the report for personal line items**

In a second terminal:

```powershell
$r = Invoke-RestMethod "http://localhost:8787/treasury/report?range=month"
($r.owners | Where-Object { $_.ownerId -eq "personal" }).vendors
$r.totals.personalCost
```

Expected: the `vendors` list shows the seeded personal subscriptions (Audible, BeatStars, Splice, etc.) with non-zero `costUsd`, and `personalCost` is > 0 for the current month.

- [ ] **Step 3: If personal vendors are empty or $0 — diagnose**

Only if Step 2 returns nothing: the recurring rows exist but haven't accrued into this month. Check the recurring table via the report for other months (`?range=all`) to confirm the subscriptions are seeded at all. If seeded but not accrued, confirm `accrueRecurring()` ran (server boot log) and that `next_accrue_at` for personal rows is `<= now`. Do NOT invent new seed data — the list in `seed.ts` is the source of truth (confirmed correct with the user). Fix the accrual gap, not the amounts.

- [ ] **Step 4: Final confirmation in the UI**

With the server confirmed serving personal data, reload the client overlay and re-check items 1-5 from Task 2 Step 5. This is the acceptance gate for the whole feature.

- [ ] **Step 5: Commit (only if code changed in Step 3)**

If Step 3 required a code fix:

```bash
git add -A
git commit -m "fix(treasury): ensure personal subscriptions accrue into the current month"
```

Otherwise nothing to commit — the data was already correct once the server restarted.

---

## Self-Review

**Spec coverage:**
- Personal always visible → Task 2 (OwnerGroup renders personal unconditionally, no dim/toggle gating). ✓
- Include personal = net math only → Task 2 (`net = includePersonal ? grandNet : businessNet`; label switches; rows unaffected). ✓
- Profitability headline on top → Task 2 (`.treasury-summary` band). ✓
- Per-owner Earn · Cost · Net columns → Task 2 (ledger grid + `net` per row). ✓
- One row per owner, expand for sub-costs → Task 2 (`toggleExpand`, `.treasury-sublines`). ✓
- Earnings broken into sources → Task 1 (`earnSources` rollup) + Task 2 (expand renders them). ✓
- Remove Chart/Table toggle + bar chart → Task 2 (removed from JSX; dead CSS deleted). ✓
- Keep month nav + All-time → Task 2 (both retained). ✓
- Spacing first-class → Task 2 Step 3 (panel padding, gutters) + Step 5 item 4 (acceptance check). ✓
- Personal rows carry real amounts → Task 3 (DB/endpoint verification). ✓

**Placeholder scan:** No TBD/TODO; all code blocks complete; no "add error handling" hand-waves. ✓

**Type consistency:** `EarnSource { source, earningsUsd }` defined identically in `ledger.ts` (Task 1) and `agentApi.ts` (Task 2). `OwnerReport.earnSources` used in Task 2's `OwnerGroup` matches. `treasuryReport` totals fields (`businessNet`, `grandNet`, `businessEarnings`, `businessCost`) match the existing `TreasuryReport.totals` shape. ✓
