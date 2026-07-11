import { agentApi, type IrisStatus } from "@/net/agentApi";
import { fmtUsd } from "../tyche/format";

export type IrisView = "inbox" | "drafts" | "pipeline" | "activity";

const NAV: Array<{ view: IrisView; label: string; icon: string }> = [
  { view: "inbox", label: "Inbox", icon: "✉" },
  { view: "drafts", label: "Drafts", icon: "✎" },
  { view: "pipeline", label: "Pipeline", icon: "⛁" },
  { view: "activity", label: "Activity", icon: "⚡" },
];

export function IrisRail({
  status,
  view,
  unreadCount,
  pendingDrafts,
  sentToday,
  money,
  busy,
  onView,
  onAct,
}: {
  status: IrisStatus | null;
  view: IrisView;
  unreadCount: number;
  pendingDrafts: number;
  sentToday: number | null;
  money: { earn: number; cost: number } | null;
  busy: boolean;
  onView: (v: IrisView) => void;
  onAct: (fn: () => Promise<unknown>) => void;
}) {
  const badges: Partial<Record<IrisView, number>> = {
    inbox: unreadCount,
    drafts: pendingDrafts,
  };
  const scanning = status?.discovery.running ?? false;
  const drafting = status?.drafting.running ?? false;
  const net = money ? money.earn - money.cost : null;

  return (
    <aside className="iris-rail">
      <nav className="iris-nav">
        {NAV.map((n) => (
          <button
            key={n.view}
            type="button"
            className={`iris-nav-btn${view === n.view ? " iris-nav-btn--active" : ""}`}
            onClick={() => onView(n.view)}
          >
            <span aria-hidden>{n.icon}</span>
            {n.label}
            {(badges[n.view] ?? 0) > 0 && <span className="iris-nav-badge">{badges[n.view]}</span>}
          </button>
        ))}
      </nav>

      <div className="iris-rail-block">
        <h4>Controls</h4>
        <div className="iris-rail-actions">
          {status?.paused ? (
            <button
              type="button"
              className="iris-btn iris-btn--spectrum"
              disabled={busy}
              onClick={() => onAct(() => agentApi.irisPause(false))}
            >
              ▶ Resume Iris
            </button>
          ) : (
            <button
              type="button"
              className="iris-btn iris-btn--danger"
              disabled={busy}
              onClick={() => onAct(() => agentApi.irisPause(true))}
            >
              ⏸ Pause Iris
            </button>
          )}
          <button
            type="button"
            className="iris-btn"
            disabled={busy || scanning}
            onClick={() => onAct(() => agentApi.irisDiscover())}
          >
            {scanning ? "Scanning…" : "Run discovery"}
          </button>
          <button
            type="button"
            className="iris-btn"
            disabled={busy || drafting}
            onClick={() => onAct(() => agentApi.irisGenerateDrafts())}
          >
            {drafting ? "Drafting…" : "Draft emails"}
          </button>
          <button
            type="button"
            className="iris-btn"
            disabled={busy || !status?.gmailConnected}
            onClick={() => onAct(() => agentApi.irisSendNow())}
          >
            Send approved now
          </button>
          <button
            type="button"
            className="iris-btn"
            disabled={busy || !status?.gmailConnected}
            onClick={() => onAct(() => agentApi.irisInboxSync())}
          >
            Sync inbox
          </button>
          {status && !status.gmailConnected && (
            <button
              type="button"
              className="iris-btn iris-btn--spectrum"
              onClick={async () => {
                const { url } = await agentApi.irisGmailConnect();
                window.open(url, "_blank", "noopener");
              }}
            >
              Connect Gmail
            </button>
          )}
        </div>
      </div>

      <div className="iris-rail-block">
        <h4>Status</h4>
        <dl className="iris-dl">
          <dt>Gmail</dt>
          <dd>{status?.gmailConnected ? "connected" : "not connected"}</dd>
          <dt>Voice examples</dt>
          <dd>{status?.examplesLoaded ? "loaded" : "missing"}</dd>
          <dt>Sent today</dt>
          <dd>
            {sentToday ?? "–"}/{status?.dailySendCap ?? "–"}
          </dd>
          <dt>Loop tick</dt>
          <dd>{status?.loop.lastTickAt ? new Date(status.loop.lastTickAt).toLocaleTimeString() : "–"}</dd>
          {status?.loop.lastSendResult && (
            <>
              <dt>Last send</dt>
              <dd>
                {status.loop.lastSendResult.sent} sent
                {status.loop.lastSendResult.skipped ? ` · ${status.loop.lastSendResult.skipped}` : ""}
              </dd>
            </>
          )}
          {status?.discovery.finishedAt && (
            <>
              <dt>Last scan</dt>
              <dd>
                {status.discovery.queued} queued / {status.discovery.candidates}
              </dd>
            </>
          )}
        </dl>
      </div>

      <div className="iris-rail-block">
        <h4>Treasury</h4>
        {money ? (
          <div className={`iris-money${net != null && net < 0 ? " iris-money--neg" : ""}`}>
            <strong>{fmtUsd(net ?? 0)}</strong> net
            <div className="iris-muted">
              {fmtUsd(money.earn)} earned · {fmtUsd(money.cost)} spent
            </div>
          </div>
        ) : (
          <div className="iris-muted" style={{ fontSize: 11 }}>
            no treasury data
          </div>
        )}
      </div>
    </aside>
  );
}
