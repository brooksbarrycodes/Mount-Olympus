import { useEffect, useState } from "react";
import {
  agentApi,
  type IrisDisqualified,
  type IrisLead,
  type IrisNotification,
  type IrisStats,
  type IrisStatus,
} from "@/net/agentApi";
import { timeAgo } from "./irisShared";

const DIM_LABELS: Record<string, string> = {
  kind: "Email kind",
  subject_style: "Subject style",
  opening_type: "Opening",
  tone: "Tone",
  cuisine: "Cuisine",
  price_tier: "Price tier",
};

const pct = (r: number) => `${Math.round(r * 100)}%`;

/** Self-fetching learning-stats panel: overall reply rate + per-dimension tables. */
function StatsPanel() {
  const [stats, setStats] = useState<IrisStats | null>(null);
  const [playbook, setPlaybook] = useState<string | null>(null);

  useEffect(() => {
    agentApi
      .irisStats()
      .then((r) => {
        setStats(r.stats);
        setPlaybook(r.playbook);
      })
      .catch(() => {
        /* best-effort */
      });
  }, []);

  if (!stats) return null;

  return (
    <div className="iris-section">
      <h4>What's working ({stats.totalSent} sent · {pct(stats.replyRate)} reply rate)</h4>
      {stats.totalSent === 0 ? (
        <div className="iris-muted" style={{ fontSize: 12 }}>
          No sent emails yet — stats appear once outreach begins.
        </div>
      ) : (
        <>
          {playbook && (
            <div className="iris-notes" style={{ whiteSpace: "pre-wrap" }}>
              <strong>Playbook (now steering the drafter):</strong>
              {"\n" + playbook}
            </div>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 8 }}>
            {Object.entries(stats.dims)
              .filter(([, rows]) => rows.length > 0)
              .map(([dim, rows]) => (
                <table key={dim} className="iris-table" style={{ width: "auto", minWidth: 200 }}>
                  <thead>
                    <tr>
                      <th>{DIM_LABELS[dim] ?? dim}</th>
                      <th>sent</th>
                      <th>reply</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 6).map((s) => (
                      <tr key={s.value}>
                        <td>{s.value}</td>
                        <td>{s.sent}</td>
                        <td>{pct(s.replyRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
          </div>
        </>
      )}
    </div>
  );
}

const TYPE_TONE: Record<string, string> = {
  strong_intent: "iris-badge--strong",
  ready_to_close: "iris-badge--strong",
  soft_interest: "iris-badge--soft",
  new_reply: "iris-badge--ok",
  iris_auto_replied: "iris-badge--warn",
  build_failed: "iris-badge--bad",
  cost_cap_warning: "iris-badge--bad",
};

export function IrisActivity({
  notifications,
  disqualified,
  status,
  leadName,
  onAct,
  onOpenLead,
}: {
  notifications: IrisNotification[];
  disqualified: IrisDisqualified[];
  status: IrisStatus | null;
  leadName: (id: number | null) => string | null;
  onAct: (fn: () => Promise<unknown>) => void;
  onOpenLead: (leadId: number) => void;
}) {
  const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);

  return (
    <div className="iris-view">
      <div className="iris-view-head">
        <h3>Activity</h3>
        {unreadIds.length > 0 && (
          <button
            type="button"
            className="iris-btn iris-btn--ghost"
            onClick={() => onAct(() => agentApi.irisNotificationsRead(unreadIds))}
          >
            Mark all read ({unreadIds.length})
          </button>
        )}
      </div>
      <div className="iris-pane">
        {status?.discovery.error && (
          <div className="iris-violations">Discovery error: {status.discovery.error}</div>
        )}
        {status?.drafting.error && (
          <div className="iris-violations">Drafting error: {status.drafting.error}</div>
        )}

        <StatsPanel />

        <div className="iris-section">
          <h4>Notifications</h4>
          <div className="iris-feed">
            {notifications.length === 0 && <div className="iris-empty">Quiet on the wind.</div>}
            {notifications.map((n) => {
              const name = leadName(n.leadId);
              const summary =
                typeof n.payload?.summary === "string" ? (n.payload.summary as string) : null;
              return (
                <div key={n.id} className={`iris-feed-row${n.read ? "" : " iris-feed-row--unread"}`}>
                  <span className={`iris-badge ${TYPE_TONE[n.type] ?? ""}`}>{n.type.replace(/_/g, " ")}</span>
                  {name ? (
                    <button
                      type="button"
                      className="iris-btn iris-btn--ghost"
                      style={{ border: "none", padding: 0, fontSize: 12 }}
                      onClick={() => n.leadId != null && onOpenLead(n.leadId)}
                    >
                      {name}
                    </button>
                  ) : null}
                  {summary && <span className="iris-muted">{summary}</span>}
                  <span className="iris-feed-time">{timeAgo(n.createdAt)}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="iris-section">
          <h4>Disqualified this scan ({disqualified.length})</h4>
          <div className="iris-feed">
            {disqualified.length === 0 && <div className="iris-empty">None recorded.</div>}
            {disqualified.slice(0, 60).map((d) => (
              <div key={d.id} className="iris-feed-row">
                <span className="iris-row-name">{d.businessName}</span>
                <span className="iris-muted">{d.zip ?? ""}</span>
                <span className="iris-badge">{d.reason}</span>
                <span className="iris-feed-time">{timeAgo(d.createdAt)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Re-exported here so the orchestrator doesn't need a direct import of the lead list helper.
export function leadNameLookup(leads: IrisLead[]): (id: number | null) => string | null {
  const byId = new Map(leads.map((l) => [l.id, l.businessName]));
  return (id) => (id == null ? null : (byId.get(id) ?? null));
}
