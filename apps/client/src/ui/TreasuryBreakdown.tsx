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
  return `${n < 0 ? "-" : ""}$${Math.abs(n).toFixed(2)}`;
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
  const [view, setView] = useState<"chart" | "table">("chart");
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
  const godsBySpend = [...gods].sort((a, b) => b.costUsd - a.costUsd);
  const maxGodCost = Math.max(0.01, ...gods.map((g) => g.costUsd));
  const t = report?.totals;

  const scopeLabel =
    range === "all" ? "All-time" : viewMonth.toLocaleString(undefined, { month: "long", year: "numeric" });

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

          <div className="treasury-seg treasury-seg--right">
            <button
              type="button"
              className={`treasury-seg-btn ${view === "chart" ? "is-active" : ""}`}
              onClick={() => setView("chart")}
            >
              Chart
            </button>
            <button
              type="button"
              className={`treasury-seg-btn ${view === "table" ? "is-active" : ""}`}
              onClick={() => setView("table")}
            >
              Table
            </button>
          </div>
        </div>

        {error && <p className="tyche-error">{error}</p>}

        {t && (
          <div className="dash-kpis">
            <div className={`dash-kpi ${(includePersonal ? t.grandNet : t.businessNet) < 0 ? "tone-rust" : "tone-green"}`}>
              <div className="dash-kpi-val">{signedUsd(includePersonal ? t.grandNet : t.businessNet)}</div>
              <div className="dash-kpi-label">{includePersonal ? "Net (all)" : "Business net"}</div>
            </div>
            <div className="dash-kpi tone-rust">
              <div className="dash-kpi-val">{usd(includePersonal ? t.grandCost : t.businessCost)}</div>
              <div className="dash-kpi-label">Costs</div>
            </div>
            <div className="dash-kpi tone-gold">
              <div className="dash-kpi-val">{usd(t.businessEarnings)}</div>
              <div className="dash-kpi-label">Earnings</div>
            </div>
            <div className="dash-kpi tone-plain">
              <div className="dash-kpi-val">{usd(t.personalCost)}</div>
              <div className="dash-kpi-label">Personal</div>
            </div>
          </div>
        )}

        {!report && !error && <p className="tyche-muted">Loading…</p>}

        {report && view === "chart" && (
          <>
            <section className="dash-card">
              <h3 className="dash-card-title">Spend by god · {scopeLabel}</h3>
              <div className="dash-hbars">
                {godsBySpend.map((g) => {
                  const meta = ownerMeta(g.ownerId);
                  return (
                    <div key={g.ownerId} className="dash-hbar-row">
                      <span className="dash-hbar-label">{meta.name}</span>
                      <span className="dash-hbar-track">
                        <span
                          className="dash-hbar-fill"
                          style={{
                            width: `${(g.costUsd / maxGodCost) * 100}%`,
                            background: meta.accent,
                          }}
                        />
                      </span>
                      <span className="dash-hbar-val">{usd(g.costUsd)}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            <OwnerGroup
              title="Gods"
              owners={gods}
              expanded={expanded}
              onToggle={toggleExpand}
            />
            <OwnerGroup title="HQ / Operations" owners={hq} expanded={expanded} onToggle={toggleExpand} />
            <OwnerGroup
              title="Personal"
              note={includePersonal ? "counted in Net above" : "not counted in business Net"}
              owners={personal}
              expanded={expanded}
              onToggle={toggleExpand}
              dim={!includePersonal}
            />
          </>
        )}

        {report && view === "table" && <TreasuryTable owners={report.owners} />}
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
  dim,
}: {
  title: string;
  note?: string;
  owners: OwnerReport[];
  expanded: Set<string>;
  onToggle: (id: string) => void;
  dim?: boolean;
}) {
  if (owners.length === 0) return null;
  return (
    <section className={`treasury-group ${dim ? "is-dim" : ""}`}>
      <div className="treasury-group-head">
        <h3 className="treasury-group-title">{title}</h3>
        {note && <span className="treasury-group-note">{note}</span>}
      </div>
      {owners.map((o) => {
        const meta = ownerMeta(o.ownerId);
        const isOpen = expanded.has(o.ownerId);
        const canOpen = o.vendors.length > 0;
        return (
          <div key={o.ownerId} className={`treasury-owner ${o.costUsd === 0 && o.earningsUsd === 0 ? "is-empty" : ""}`}>
            <button
              type="button"
              className="treasury-owner-head"
              onClick={() => canOpen && onToggle(o.ownerId)}
              style={{ cursor: canOpen ? "pointer" : "default" }}
            >
              <GodHeadIcon godId={o.ownerId} size={26} />
              <span className="treasury-owner-name">{meta.name}</span>
              <span className="treasury-owner-earn">
                {o.earningsUsd > 0 ? `+${usd(o.earningsUsd)}` : "—"}
              </span>
              <span className="treasury-owner-cost">{o.costUsd > 0 ? `-${usd(o.costUsd)}` : usd(0)}</span>
              <span className="treasury-caret">{canOpen ? (isOpen ? "▾" : "▸") : ""}</span>
            </button>
            {isOpen && (
              <div className="treasury-vendors">
                {o.vendors.map((v) => (
                  <div key={v.vendor} className="treasury-vendor">
                    <span className="treasury-vendor-name">{v.vendor}</span>
                    <span className="treasury-vendor-track">
                      <span
                        className="treasury-vendor-fill"
                        style={{
                          width: `${(v.costUsd / Math.max(0.01, o.costUsd)) * 100}%`,
                          background: meta.accent,
                        }}
                      />
                    </span>
                    <span className="treasury-vendor-cost">-{usd(v.costUsd)}</span>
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

function TreasuryTable({ owners }: { owners: OwnerReport[] }) {
  const rows = owners.flatMap((o) => {
    const meta = ownerMeta(o.ownerId);
    if (o.vendors.length === 0) {
      return [{ owner: meta.name, vendor: o.earningsUsd > 0 ? "(earnings)" : "—", cost: 0, earn: o.earningsUsd }];
    }
    return o.vendors.map((v, i) => ({
      owner: i === 0 ? meta.name : "",
      vendor: v.vendor,
      cost: v.costUsd,
      earn: i === 0 ? o.earningsUsd : 0,
    }));
  });
  return (
    <section className="dash-card">
      <h3 className="dash-card-title">All line items</h3>
      <table className="dash-table">
        <thead>
          <tr>
            <th>Owner</th>
            <th>Vendor</th>
            <th className="num">Earnings</th>
            <th className="num">Cost</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td>{r.owner}</td>
              <td>{r.vendor}</td>
              <td className="num pos">{r.earn > 0 ? `+${usd(r.earn)}` : ""}</td>
              <td className="num neg">{r.cost > 0 ? `-${usd(r.cost)}` : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
