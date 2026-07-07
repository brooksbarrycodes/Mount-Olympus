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
