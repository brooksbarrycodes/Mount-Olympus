import { useState } from "react";
import { agentApi, type IrisEscalation, type IrisLead } from "@/net/agentApi";
import { IRIS_STAGES, stageLabel, stageTint } from "./irisShared";

interface PromptResult {
  prompt: string;
  violations: string[];
}

/** Per-lead workflow: identity → why → escalation → research → prompt → build/preview. */
export function IrisLeadDossier({
  lead,
  escalation,
  busy,
  onBack,
  onAct,
  onViewInbox,
}: {
  lead: IrisLead;
  escalation: IrisEscalation | null;
  busy: boolean;
  onBack: () => void;
  onAct: (fn: () => Promise<unknown>) => void;
  onViewInbox: (leadId: number) => void;
}) {
  const [promptRes, setPromptRes] = useState<PromptResult | null>(null);
  const [promptBusy, setPromptBusy] = useState(false);
  const [promptErr, setPromptErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [previewInput, setPreviewInput] = useState("");
  const [buildUrl, setBuildUrl] = useState<string | null>(null);
  const [buildBusy, setBuildBusy] = useState(false);
  const [buildErr, setBuildErr] = useState<string | null>(null);
  const [revReq, setRevReq] = useState("");
  const [revRes, setRevRes] = useState<PromptResult | null>(null);
  const [revBusy, setRevBusy] = useState(false);
  const [revErr, setRevErr] = useState<string | null>(null);
  const [revCopied, setRevCopied] = useState(false);

  const pack = (() => {
    try {
      return lead.researchPackJson ? (JSON.parse(lead.researchPackJson) as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  })();

  const fetchPrompt = async () => {
    setPromptBusy(true);
    setPromptErr(null);
    try {
      const res = await agentApi.irisPrompt(lead.id);
      setPromptRes({ prompt: res.prompt, violations: res.factCheck?.violations ?? [] });
    } catch (err) {
      setPromptErr(String(err instanceof Error ? err.message : err));
    } finally {
      setPromptBusy(false);
    }
  };

  const copyPrompt = async () => {
    if (!promptRes) return;
    await navigator.clipboard.writeText(promptRes.prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const runBuild = async () => {
    setBuildBusy(true);
    setBuildErr(null);
    try {
      const res = await agentApi.irisBuild(lead.id);
      if (res.ok && res.buildUrl) setBuildUrl(res.buildUrl);
      else setBuildErr(res.error ?? "build failed");
    } catch (err) {
      setBuildErr(String(err instanceof Error ? err.message : err));
    } finally {
      setBuildBusy(false);
    }
  };

  const genRevision = async () => {
    setRevBusy(true);
    setRevErr(null);
    try {
      const res = await agentApi.irisRevisionPrompt(lead.id, revReq.trim() || undefined);
      if (res.ok && res.prompt) {
        setRevRes({ prompt: res.prompt, violations: res.factCheck?.violations ?? [] });
        if (!revReq.trim() && res.sourceRequest) setRevReq(res.sourceRequest);
      } else setRevErr(res.error ?? "failed");
    } catch (err) {
      setRevErr(String(err instanceof Error ? err.message : err));
    } finally {
      setRevBusy(false);
    }
  };

  const copyRevision = async () => {
    if (!revRes) return;
    await navigator.clipboard.writeText(revRes.prompt);
    setRevCopied(true);
    setTimeout(() => setRevCopied(false), 1600);
  };

  return (
    <div className="iris-pane">
      <div className="iris-dossier">
        <div className="iris-dossier-head">
          <button type="button" className="iris-btn iris-btn--ghost" onClick={onBack}>
            ← Back
          </button>
          <h3>{lead.businessName}</h3>
          <span className="iris-badge" style={stageTint(lead.stage)}>
            {stageLabel(lead.stage)}
          </span>
          <select
            className="iris-select"
            value={lead.stage}
            disabled={busy}
            onChange={(e) => {
              const stage = e.target.value;
              onAct(() => agentApi.irisSetStage(lead.id, stage));
            }}
          >
            {IRIS_STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="iris-btn iris-btn--primary"
            disabled={busy || lead.stage === "closed_won"}
            onClick={() => onAct(() => agentApi.irisSetStage(lead.id, "closed_won"))}
          >
            Mark won
          </button>
          <button
            type="button"
            className="iris-btn iris-btn--danger"
            disabled={busy || lead.stage === "closed_lost"}
            onClick={() => onAct(() => agentApi.irisSetStage(lead.id, "closed_lost"))}
          >
            Mark lost
          </button>
        </div>

        <div className="iris-lead-chips">
          {lead.email && <span>✉ {lead.email}</span>}
          {lead.phone && <span>☎ {lead.phone}</span>}
          {lead.address && <span>⌂ {lead.address}</span>}
          {lead.priceTier && <span>{lead.priceTier}</span>}
          {lead.instagramUrl && (
            <a href={lead.instagramUrl} target="_blank" rel="noreferrer noopener" className="iris-preview-link" style={{ fontSize: 11 }}>
              Instagram ↗
            </a>
          )}
          <button
            type="button"
            className="iris-btn iris-btn--ghost"
            style={{ fontSize: 11, padding: "2px 8px" }}
            onClick={() => onViewInbox(lead.id)}
          >
            View emails →
          </button>
        </div>

        {lead.notes && (
          <div className="iris-notes">
            <strong>Why we're pitching:</strong> {lead.notes}
          </div>
        )}

        {escalation && (
          <div className="iris-section">
            <h4>Escalation</h4>
            <dl className="iris-dl" style={{ fontSize: 12 }}>
              <dt>Owner replied</dt>
              <dd>{new Date(escalation.ownerRepliedAt).toLocaleString()}</dd>
              <dt>Nudge day</dt>
              <dd>{escalation.nudgeDay}</dd>
              {escalation.irisAutoRepliedAt && (
                <>
                  <dt>Iris auto-replied</dt>
                  <dd>{new Date(escalation.irisAutoRepliedAt).toLocaleString()}</dd>
                </>
              )}
            </dl>
            <div className="iris-actionbar">
              <button
                type="button"
                className="iris-btn"
                disabled={busy}
                onClick={() => onAct(() => agentApi.irisMarkHandled(lead.id))}
              >
                I handled this in Gmail
              </button>
            </div>
          </div>
        )}

        <div className="iris-section">
          <h4>Research</h4>
          {pack ? (
            <dl className="iris-dl" style={{ fontSize: 12, gridTemplateColumns: "auto 1fr", gap: "4px 14px" }}>
              {Object.entries(pack)
                .filter(([k]) => k !== "leadId")
                .map(([k, v]) => (
                  <FragmentRow key={k} k={k} v={v} />
                ))}
            </dl>
          ) : (
            <div className="iris-muted" style={{ fontSize: 12 }}>
              No research pack yet.
            </div>
          )}
          <div className="iris-actionbar">
            <button
              type="button"
              className="iris-btn"
              disabled={busy}
              onClick={() => onAct(() => agentApi.irisResearch(lead.id))}
            >
              {pack ? "Re-run research" : "Run research"}
            </button>
          </div>
        </div>

        <div className="iris-section">
          <h4>Lovable prompt</h4>
          <div className="iris-actionbar" style={{ padding: 0 }}>
            <button type="button" className="iris-btn" disabled={promptBusy} onClick={fetchPrompt}>
              {promptBusy ? "Composing…" : promptRes ? "Regenerate prompt" : "Generate prompt"}
            </button>
            {promptRes && (
              <button type="button" className="iris-btn iris-btn--spectrum" onClick={copyPrompt}>
                {copied ? "Copied ✓" : "Copy prompt"}
              </button>
            )}
          </div>
          {promptErr && <div className="iris-violations">{promptErr}</div>}
          {promptRes && promptRes.violations.length > 0 && (
            <div className="iris-violations">
              Fact-check flags: {promptRes.violations.join("; ")}
            </div>
          )}
          {promptRes && (
            <>
              <pre className="iris-prompt">{promptRes.prompt}</pre>
              <p className="iris-muted" style={{ fontSize: 11, margin: "8px 0 0" }}>
                Manual mode: paste this into Lovable, then paste the preview URL below.
              </p>
            </>
          )}
        </div>

        <div className="iris-section">
          <h4>Build &amp; preview</h4>
          {lead.previewUrl ? (
            <a href={lead.previewUrl} target="_blank" rel="noreferrer noopener" className="iris-preview-link">
              {lead.previewUrl} ↗
            </a>
          ) : (
            <div className="iris-muted" style={{ fontSize: 12 }}>
              No preview yet.
            </div>
          )}
          <div className="iris-actionbar">
            <button type="button" className="iris-btn" disabled={buildBusy} onClick={runBuild}>
              {buildBusy ? "Composing…" : "Compose master prompt & build link"}
            </button>
            {buildUrl && (
              <a href={buildUrl} target="_blank" rel="noreferrer noopener" className="iris-btn iris-btn--spectrum">
                Build in Lovable ↗
              </a>
            )}
          </div>
          {buildErr && <div className="iris-violations">{buildErr}</div>}
          {buildUrl && (
            <p className="iris-muted" style={{ fontSize: 11, margin: "6px 0 0" }}>
              Opens Lovable and auto-builds (uses a free daily credit). When it finishes, paste the
              preview URL below.
            </p>
          )}
          <div className="iris-field-row">
            <input
              className="iris-input"
              placeholder="https://project.lovable.app — paste preview URL after a manual build"
              value={previewInput}
              onChange={(e) => setPreviewInput(e.target.value)}
            />
            <button
              type="button"
              className="iris-btn iris-btn--primary"
              disabled={busy || !/^https?:\/\//i.test(previewInput.trim())}
              onClick={() =>
                onAct(async () => {
                  await agentApi.irisSetPreview(lead.id, { previewUrl: previewInput.trim() });
                  setPreviewInput("");
                })
              }
            >
              Save
            </button>
          </div>
        </div>

        {lead.previewUrl && (
          <div className="iris-section">
            <h4>Owner asked for changes</h4>
            <p className="iris-muted" style={{ fontSize: 11, margin: "0 0 8px" }}>
              PromptSmith turns their request into a grounded revision prompt — it never goes to
              Lovable raw.
            </p>
            <textarea
              className="iris-textarea"
              style={{ minHeight: 90 }}
              placeholder="Paste their request, or leave blank to use their latest reply."
              value={revReq}
              onChange={(e) => setRevReq(e.target.value)}
            />
            <div className="iris-actionbar" style={{ padding: "8px 0 0" }}>
              <button type="button" className="iris-btn" disabled={revBusy} onClick={genRevision}>
                {revBusy ? "Interpreting…" : "Generate revision prompt"}
              </button>
              {revRes && (
                <button type="button" className="iris-btn iris-btn--spectrum" onClick={copyRevision}>
                  {revCopied ? "Copied ✓" : "Copy prompt"}
                </button>
              )}
            </div>
            {revErr && <div className="iris-violations">{revErr}</div>}
            {revRes && revRes.violations.length > 0 && (
              <div className="iris-violations">Fact-check flags: {revRes.violations.join("; ")}</div>
            )}
            {revRes && (
              <>
                <pre className="iris-prompt">{revRes.prompt}</pre>
                <p className="iris-muted" style={{ fontSize: 11, margin: "8px 0 0" }}>
                  Paste this into the existing Lovable project's chat — do NOT use Build-with-URL for
                  revisions (it creates a new project).
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Generic research-pack row: renders nested JSON values compactly without hand-modeling the pack. */
function FragmentRow({ k, v }: { k: string; v: unknown }) {
  let text: string;
  if (v == null) text = "–";
  else if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") text = String(v);
  else if (Array.isArray(v)) text = v.length === 0 ? "none" : `${v.length} item${v.length === 1 ? "" : "s"}`;
  else text = JSON.stringify(v).slice(0, 160);
  return (
    <>
      <dt style={{ textTransform: "capitalize" }}>{k.replace(/([A-Z])/g, " $1").toLowerCase()}</dt>
      <dd style={{ textAlign: "left", overflowWrap: "anywhere" }}>{text}</dd>
    </>
  );
}
