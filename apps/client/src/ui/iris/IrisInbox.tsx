import { useMemo, useState } from "react";
import {
  agentApi,
  type IrisEmail,
  type IrisEscalation,
  type IrisLead,
} from "@/net/agentApi";
import { stageLabel, stageTint, timeAgo } from "./irisShared";

interface Conversation {
  lead: IrisLead;
  messages: IrisEmail[];
  latest: IrisEmail;
  unread: boolean;
  intent: string | null;
  escalation: IrisEscalation | null;
}

/** Gmail-style inbox: conversation list grouped by lead + full reading pane. */
export function IrisInbox({
  emails,
  leads,
  escalations,
  selectedLeadId,
  busy,
  onSelectLead,
  onAct,
  onOpenWorkflow,
}: {
  emails: IrisEmail[];
  leads: IrisLead[];
  escalations: IrisEscalation[];
  selectedLeadId: number | null;
  busy: boolean;
  onSelectLead: (id: number | null) => void;
  onAct: (fn: () => Promise<unknown>) => void;
  onOpenWorkflow: (leadId: number) => void;
}) {
  const [showSent, setShowSent] = useState(true);

  const conversations = useMemo<Conversation[]>(() => {
    const leadById = new Map(leads.map((l) => [l.id, l]));
    const escByLead = new Map(escalations.map((e) => [e.leadId, e]));
    const byLead = new Map<number, IrisEmail[]>();
    for (const e of emails) {
      const arr = byLead.get(e.leadId);
      if (arr) arr.push(e);
      else byLead.set(e.leadId, [e]);
    }
    const convos: Conversation[] = [];
    for (const [leadId, msgs] of byLead) {
      const lead = leadById.get(leadId);
      if (!lead) continue;
      msgs.sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
      const latest = msgs[msgs.length - 1];
      convos.push({
        lead,
        messages: msgs,
        latest,
        unread:
          latest.direction === "inbound" &&
          (lead.stage === "replied" || lead.stage === "awaiting_brooks"),
        intent: lead.intentTier,
        escalation: escByLead.get(leadId) ?? null,
      });
    }
    convos.sort((a, b) => b.latest.receivedAt.localeCompare(a.latest.receivedAt));
    return convos;
  }, [emails, leads, escalations]);

  const shown = showSent ? conversations : conversations.filter((c) => c.unread || c.latest.direction === "inbound");
  const open = conversations.find((c) => c.lead.id === selectedLeadId) ?? null;

  return (
    <div className="iris-view">
      <div className="iris-view-head">
        <h3>Inbox · {conversations.length} conversations</h3>
        <button
          type="button"
          className={`iris-chip${showSent ? " iris-chip--active" : ""}`}
          onClick={() => setShowSent(true)}
        >
          All mail
        </button>
        <button
          type="button"
          className={`iris-chip${!showSent ? " iris-chip--active" : ""}`}
          onClick={() => setShowSent(false)}
        >
          Replies only
        </button>
        <button
          type="button"
          className="iris-btn iris-btn--ghost"
          disabled={busy}
          onClick={() => onAct(() => agentApi.irisInboxSync())}
        >
          ⟳ Sync
        </button>
      </div>

      <div className="iris-split">
        <div className="iris-list">
          {shown.length === 0 && (
            <div className="iris-empty">
              No mail yet — approve drafts and Iris will begin her rounds.
            </div>
          )}
          {shown.map((c) => (
            <button
              key={c.lead.id}
              type="button"
              className={`iris-row${c.unread ? " iris-row--unread" : ""}${
                open?.lead.id === c.lead.id ? " iris-row--selected" : ""
              }`}
              onClick={() => onSelectLead(c.lead.id)}
            >
              <span className="iris-row-top">
                {c.unread && <span className="iris-unread-dot" />}
                <span className="iris-row-name">{c.lead.businessName}</span>
                <span className="iris-row-time">{timeAgo(c.latest.receivedAt)}</span>
              </span>
              <span className="iris-row-snippet">
                {c.latest.direction === "inbound" ? "↘ " : "↗ "}
                {(c.latest.bodyText ?? c.latest.subject ?? "").slice(0, 90)}
              </span>
              <span className="iris-row-badges">
                {c.intent && (
                  <span className={`iris-badge iris-badge--${c.intent === "strong" ? "strong" : "soft"}`}>
                    {c.intent} intent
                  </span>
                )}
                {c.escalation && !c.escalation.irisAutoRepliedAt && c.escalation.nudgeDay > 0 && (
                  <span className="iris-badge iris-badge--warn">day {c.escalation.nudgeDay} nudge</span>
                )}
                {c.escalation?.irisAutoRepliedAt && (
                  <span className="iris-badge iris-badge--ok">iris auto-replied</span>
                )}
              </span>
            </button>
          ))}
        </div>

        <div className="iris-pane">
          {!open ? (
            <div className="iris-empty">Select a conversation.</div>
          ) : (
            <>
              <h3 className="iris-thread-subject">
                {open.messages[0]?.subject ?? open.lead.businessName}
              </h3>
              <div className="iris-lead-chips">
                <span className="iris-badge" style={stageTint(open.lead.stage)}>
                  {stageLabel(open.lead.stage)}
                </span>
                {open.lead.email && <span>{open.lead.email}</span>}
                {open.lead.phone && <span>{open.lead.phone}</span>}
                {open.lead.zip && <span>{open.lead.zip}</span>}
              </div>

              {open.messages.map((m) => (
                <article
                  key={m.id}
                  className={`iris-msg${m.direction === "inbound" ? " iris-msg--inbound" : ""}`}
                >
                  <div className="iris-msg-head">
                    <span className="iris-msg-sender">
                      {m.direction === "inbound"
                        ? `${open.lead.businessName} (owner)`
                        : m.sentBy === "iris"
                          ? "Iris (auto)"
                          : "You"}
                    </span>
                    <span className="iris-msg-time">{new Date(m.receivedAt).toLocaleString()}</span>
                  </div>
                  <p className="iris-msg-body">{m.bodyText ?? "(no body)"}</p>
                  {m.intentTier && (
                    <div className="iris-msg-intent">
                      intent: <strong>{m.intentTier}</strong>
                      {m.intentConfidence != null && ` (${m.intentConfidence.toFixed(2)})`}
                      {m.intentEvidence && ` — "${m.intentEvidence}"`}
                    </div>
                  )}
                </article>
              ))}

              <div className="iris-actionbar">
                {open.escalation && (
                  <button
                    type="button"
                    className="iris-btn"
                    disabled={busy}
                    onClick={() => onAct(() => agentApi.irisMarkHandled(open.lead.id))}
                  >
                    I handled this in Gmail
                  </button>
                )}
                <button
                  type="button"
                  className="iris-btn iris-btn--spectrum"
                  onClick={() => onOpenWorkflow(open.lead.id)}
                >
                  Open workflow →
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
