import { useCallback, useEffect, useMemo, useState } from "react";
import {
  agentApi,
  type IrisDisqualified,
  type IrisDraft,
  type IrisEmail,
  type IrisEscalation,
  type IrisLead,
  type IrisNotification,
  type IrisStatus,
} from "@/net/agentApi";
import { IrisFunnelBar } from "./IrisFunnelBar";
import { IrisRail, type IrisView } from "./IrisRail";
import { IrisInbox } from "./IrisInbox";
import { IrisDraftQueue } from "./IrisDraftQueue";
import { IrisPipeline } from "./IrisPipeline";
import { IrisLeadDossier } from "./IrisLeadDossier";
import { IrisActivity, leadNameLookup } from "./IrisActivity";
import { IrisDailyGift } from "./IrisDailyGift";

interface Props {
  onClose: () => void;
}

/** Iris Command Board — "The Rainbow Bridge". Thin orchestrator over ./iris panels. */
export function IrisCommandBoard({ onClose }: Props) {
  const [status, setStatus] = useState<IrisStatus | null>(null);
  const [leads, setLeads] = useState<IrisLead[]>([]);
  const [emails, setEmails] = useState<IrisEmail[]>([]);
  const [drafts, setDrafts] = useState<IrisDraft[]>([]);
  const [notifications, setNotifications] = useState<IrisNotification[]>([]);
  const [disqualified, setDisqualified] = useState<IrisDisqualified[]>([]);
  const [escalations, setEscalations] = useState<IrisEscalation[]>([]);
  const [money, setMoney] = useState<{ earn: number; cost: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [view, setView] = useState<IrisView>("inbox");
  const [selectedLeadId, setSelectedLeadId] = useState<number | null>(null);
  const [stageFilter, setStageFilter] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [s, l, e, dr, n, dq, esc] = await Promise.all([
        agentApi.irisStatus(),
        agentApi.irisLeads(),
        agentApi.irisEmails(300),
        agentApi.irisDrafts(),
        agentApi.irisNotifications(),
        agentApi.irisDisqualified(),
        agentApi.irisEscalations(),
      ]);
      setStatus(s);
      setLeads(l.leads);
      setEmails(e.emails);
      setDrafts(dr.drafts);
      setNotifications(n.notifications);
      setDisqualified(dq.disqualified);
      setEscalations(esc.escalations);
      setError(null);
      try {
        const report = await agentApi.treasuryReport({ range: "all" });
        const iris = report.owners.find((o) => o.ownerId === "iris");
        setMoney(iris ? { earn: iris.earningsUsd, cost: iris.costUsd } : { earn: 0, cost: 0 });
      } catch {
        /* treasury strip is best-effort */
      }
    } catch {
      setError("Agent server offline. Start it with: npm run dev:server");
    }
  }, []);

  useEffect(() => {
    void refresh();
    const poll = setInterval(() => void refresh(), 12_000);
    return () => clearInterval(poll);
  }, [refresh]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const act = useCallback(
    async (fn: () => Promise<unknown>) => {
      setBusy(true);
      try {
        await fn();
      } catch {
        /* refresh below surfaces state; server logs the error */
      }
      await refresh();
      setBusy(false);
    },
    [refresh],
  );

  // Derived
  const unreadCount = useMemo(() => {
    const latestByLead = new Map<number, IrisEmail>();
    for (const e of emails) {
      const cur = latestByLead.get(e.leadId);
      if (!cur || e.receivedAt > cur.receivedAt) latestByLead.set(e.leadId, e);
    }
    let n = 0;
    for (const [leadId, latest] of latestByLead) {
      const lead = leads.find((l) => l.id === leadId);
      if (
        latest.direction === "inbound" &&
        lead &&
        (lead.stage === "replied" || lead.stage === "awaiting_brooks")
      )
        n += 1;
    }
    return n;
  }, [emails, leads]);

  const pendingDrafts = drafts.filter((d) => d.status === "pending_approval").length;
  const today = new Date().toDateString();
  const sentToday = drafts.filter(
    (d) => d.status === "sent" && d.sentAt && new Date(d.sentAt).toDateString() === today,
  ).length;

  const selectedLead = leads.find((l) => l.id === selectedLeadId) ?? null;
  const selectedEscalation = escalations.find((e) => e.leadId === selectedLeadId) ?? null;
  const leadName = useMemo(() => leadNameLookup(leads), [leads]);

  const openWorkflow = (leadId: number) => {
    setSelectedLeadId(leadId);
    setView("pipeline");
  };

  const openInbox = (leadId: number) => {
    setSelectedLeadId(leadId);
    setView("inbox");
  };

  return (
    <div className="iris-backdrop" onClick={onClose}>
      <div className="iris-shell" onClick={(e) => e.stopPropagation()}>
        <header className="iris-header">
          <div>
            <p className="iris-eyebrow">Temple of Iris · Web Herald</p>
            <h2>Iris — Herald of Olympus</h2>
            <p className="iris-header-sub">
              She carries offers to those with no bridge to the web.
            </p>
          </div>
          <div className="iris-header-actions">
            {status?.paused && <span className="iris-pill iris-pill--warn">Paused</span>}
            {status?.discovery.running && <span className="iris-pill">Scanning</span>}
            {status?.drafting.running && <span className="iris-pill">Drafting</span>}
            {status && !status.gmailConnected && (
              <span className="iris-pill iris-pill--bad">Gmail offline</span>
            )}
            <button type="button" className="iris-btn iris-btn--ghost" onClick={onClose}>
              Close ✕
            </button>
          </div>
        </header>

        {error && <p className="iris-error">{error}</p>}

        <IrisFunnelBar
          funnel={status?.funnel ?? {}}
          onStageClick={(stage) => {
            setStageFilter(stage);
            setSelectedLeadId(null);
            setView("pipeline");
          }}
        />

        {view === "pipeline" && <IrisDailyGift onChanged={() => void refresh()} />}

        <div className="iris-body">
          <IrisRail
            status={status}
            view={view}
            unreadCount={unreadCount}
            pendingDrafts={pendingDrafts}
            sentToday={sentToday}
            money={money}
            busy={busy}
            onView={(v) => {
              setView(v);
              if (v !== "pipeline") setSelectedLeadId(null);
            }}
            onAct={act}
          />

          {view === "inbox" && (
            <IrisInbox
              emails={emails}
              leads={leads}
              escalations={escalations}
              selectedLeadId={selectedLeadId}
              busy={busy}
              onSelectLead={setSelectedLeadId}
              onAct={act}
              onOpenWorkflow={openWorkflow}
            />
          )}

          {view === "drafts" && (
            <IrisDraftQueue
              drafts={drafts}
              leads={leads}
              status={status}
              sentToday={sentToday}
              busy={busy}
              onAct={act}
            />
          )}

          {view === "pipeline" &&
            (selectedLead ? (
              <div className="iris-view">
                <IrisLeadDossier
                  lead={selectedLead}
                  escalation={selectedEscalation}
                  busy={busy}
                  onBack={() => setSelectedLeadId(null)}
                  onAct={act}
                  onViewInbox={openInbox}
                />
              </div>
            ) : (
              <IrisPipeline
                leads={leads}
                stageFilter={stageFilter}
                onStageFilter={setStageFilter}
                onOpenLead={setSelectedLeadId}
              />
            ))}

          {view === "activity" && (
            <IrisActivity
              notifications={notifications}
              disqualified={disqualified}
              status={status}
              leadName={leadName}
              onAct={act}
              onOpenLead={openWorkflow}
            />
          )}
        </div>
      </div>
    </div>
  );
}
