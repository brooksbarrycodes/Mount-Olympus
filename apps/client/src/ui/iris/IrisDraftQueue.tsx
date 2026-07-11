import { useEffect, useMemo, useState } from "react";
import { agentApi, type IrisDraft, type IrisLead, type IrisStatus } from "@/net/agentApi";
import { timeAgo } from "./irisShared";

type DraftFilter = "pending_approval" | "approved" | "sent" | "rejected";

const FILTERS: Array<{ key: DraftFilter; label: string }> = [
  { key: "pending_approval", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "sent", label: "Sent" },
  { key: "rejected", label: "Rejected" },
];

const STATUS_TONE: Record<string, string> = {
  pending_approval: "iris-badge--warn",
  approved: "iris-badge--ok",
  sent: "",
  rejected: "iris-badge--bad",
};

/** Review flow tuned for approving ~100 drafts: edit → Approve → auto-advance to next. */
export function IrisDraftQueue({
  drafts,
  leads,
  status,
  sentToday,
  busy,
  onAct,
}: {
  drafts: IrisDraft[];
  leads: IrisLead[];
  status: IrisStatus | null;
  sentToday: number;
  busy: boolean;
  onAct: (fn: () => Promise<unknown>) => void;
}) {
  const [filter, setFilter] = useState<DraftFilter>("pending_approval");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  const leadById = useMemo(() => new Map(leads.map((l) => [l.id, l])), [leads]);
  const shown = drafts.filter((d) => d.status === filter);
  const selected = shown.find((d) => d.id === selectedId) ?? shown[0] ?? null;
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const d of drafts) c[d.status] = (c[d.status] ?? 0) + 1;
    return c;
  }, [drafts]);

  // Seed the editor whenever the selected draft changes.
  useEffect(() => {
    if (selected) {
      setSubject(selected.subject);
      setBody(selected.body);
    }
  }, [selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const advanceAfter = (id: number) => {
    const idx = shown.findIndex((d) => d.id === id);
    const next = shown[idx + 1] ?? shown[idx - 1] ?? null;
    setSelectedId(next && next.id !== id ? next.id : null);
  };

  const approve = (d: IrisDraft) => {
    const edits =
      subject !== d.subject || body !== d.body ? { [String(d.id)]: { subject, body } } : undefined;
    advanceAfter(d.id);
    onAct(() => agentApi.irisApproveDrafts([d.id], edits));
  };

  const lead = selected ? leadById.get(selected.leadId) : null;
  const pending = counts.pending_approval ?? 0;

  return (
    <div className="iris-view">
      <div className="iris-view-head">
        <h3>Drafts</h3>
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            className={`iris-chip${filter === f.key ? " iris-chip--active" : ""}`}
            onClick={() => {
              setFilter(f.key);
              setSelectedId(null);
            }}
          >
            {f.label} {counts[f.key] ?? 0}
          </button>
        ))}
        <button
          type="button"
          className="iris-btn"
          disabled={busy || (status?.drafting.running ?? false)}
          onClick={() => onAct(() => agentApi.irisGenerateDrafts())}
        >
          {status?.drafting.running ? "Drafting…" : "Generate drafts"}
        </button>
        <button
          type="button"
          className="iris-btn"
          disabled={busy || pending === 0}
          onClick={() => onAct(() => agentApi.irisApproveDrafts(shown.filter((d) => d.status === "pending_approval").map((d) => d.id)))}
        >
          Approve all pending
        </button>
        <button
          type="button"
          className="iris-btn iris-btn--primary"
          disabled={busy || !status?.gmailConnected}
          title={status?.gmailConnected ? undefined : "Connect Gmail first"}
          onClick={() => onAct(() => agentApi.irisSendNow())}
        >
          Send now · {sentToday}/{status?.dailySendCap ?? "–"} today
        </button>
      </div>

      <div className="iris-split">
        <div className="iris-list">
          {shown.length === 0 && <div className="iris-empty">No {filter.replace("_", " ")} drafts.</div>}
          {shown.map((d) => {
            const l = leadById.get(d.leadId);
            return (
              <button
                key={d.id}
                type="button"
                className={`iris-row${selected?.id === d.id ? " iris-row--selected" : ""}`}
                onClick={() => setSelectedId(d.id)}
              >
                <span className="iris-row-top">
                  <span className="iris-row-name">{l?.businessName ?? `Lead #${d.leadId}`}</span>
                  <span className="iris-row-time">{timeAgo(d.createdAt)}</span>
                </span>
                <span className="iris-row-snippet">{d.subject}</span>
                <span className="iris-row-badges">
                  <span className={`iris-badge ${STATUS_TONE[d.status] ?? ""}`}>{d.status.replace("_", " ")}</span>
                  {d.kind !== "cold" && <span className="iris-badge iris-badge--strong">{d.kind}</span>}
                </span>
              </button>
            );
          })}
        </div>

        <div className="iris-pane">
          {!selected ? (
            <div className="iris-empty">Select a draft to review.</div>
          ) : (
            <div className="iris-editor">
              {lead?.notes && (
                <div className="iris-notes">
                  <strong>Why we're pitching {lead.businessName}:</strong> {lead.notes}
                  <span className="iris-muted"> — sanity-check the personalization against this.</span>
                </div>
              )}
              <div className="iris-lead-chips" style={{ marginBottom: 0 }}>
                <span>To: {lead?.email ?? "unknown"}</span>
                {lead?.zip && <span>{lead.zip}</span>}
                {lead?.priceTier && <span>{lead.priceTier}</span>}
              </div>
              <input
                className="iris-input"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                disabled={selected.status !== "pending_approval"}
                aria-label="Subject"
              />
              <textarea
                className="iris-textarea"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                disabled={selected.status !== "pending_approval"}
                aria-label="Email body"
              />
              {selected.status === "pending_approval" && (
                <div className="iris-actionbar" style={{ padding: 0 }}>
                  <button
                    type="button"
                    className="iris-btn iris-btn--primary"
                    disabled={busy}
                    onClick={() => approve(selected)}
                  >
                    Approve{subject !== selected.subject || body !== selected.body ? " with edits" : ""} → next
                  </button>
                  <button
                    type="button"
                    className="iris-btn iris-btn--danger"
                    disabled={busy}
                    onClick={() => {
                      advanceAfter(selected.id);
                      onAct(() => agentApi.irisRejectDraft(selected.id));
                    }}
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
