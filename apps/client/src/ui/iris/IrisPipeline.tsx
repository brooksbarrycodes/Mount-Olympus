import type { IrisLead } from "@/net/agentApi";
import { IRIS_STAGES, stageLabel, stageTint, timeAgo } from "./irisShared";

export function IrisPipeline({
  leads,
  stageFilter,
  onStageFilter,
  onOpenLead,
}: {
  leads: IrisLead[];
  stageFilter: string | null;
  onStageFilter: (stage: string | null) => void;
  onOpenLead: (id: number) => void;
}) {
  const shown = stageFilter ? leads.filter((l) => l.stage === stageFilter) : leads;
  const activeStages = IRIS_STAGES.filter((s) => leads.some((l) => l.stage === s));

  return (
    <div className="iris-view">
      <div className="iris-view-head">
        <h3>Pipeline · {shown.length} leads</h3>
        <button
          type="button"
          className={`iris-chip${stageFilter == null ? " iris-chip--active" : ""}`}
          onClick={() => onStageFilter(null)}
        >
          All
        </button>
        {activeStages.map((s) => (
          <button
            key={s}
            type="button"
            className={`iris-chip${stageFilter === s ? " iris-chip--active" : ""}`}
            onClick={() => onStageFilter(s)}
          >
            {stageLabel(s)}
          </button>
        ))}
      </div>
      <div className="iris-scroll">
        <table className="iris-table">
          <thead>
            <tr>
              <th>Business</th>
              <th>Zip</th>
              <th>Tier</th>
              <th>Email</th>
              <th>Intent</th>
              <th>Stage</th>
              <th>Preview</th>
              <th>Found</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={8}>
                  <div className="iris-empty">No leads here yet — run discovery.</div>
                </td>
              </tr>
            )}
            {shown.map((l) => (
              <tr key={l.id} onClick={() => onOpenLead(l.id)}>
                <td className="iris-ellipsis" title={l.businessName}>
                  {l.businessName}
                </td>
                <td className="iris-mono">{l.zip ?? "–"}</td>
                <td>{l.priceTier ?? "–"}</td>
                <td className="iris-ellipsis iris-muted" title={l.email ?? undefined}>
                  {l.email ?? "–"}
                </td>
                <td>
                  {l.intentTier ? (
                    <span className={`iris-badge iris-badge--${l.intentTier === "strong" ? "strong" : "soft"}`}>
                      {l.intentTier}
                    </span>
                  ) : (
                    <span className="iris-muted">–</span>
                  )}
                </td>
                <td>
                  <span className="iris-badge" style={stageTint(l.stage)}>
                    {stageLabel(l.stage)}
                  </span>
                </td>
                <td>
                  {l.previewUrl ? (
                    <a
                      href={l.previewUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      onClick={(e) => e.stopPropagation()}
                      className="iris-preview-link"
                      style={{ fontSize: 12 }}
                    >
                      open ↗
                    </a>
                  ) : (
                    <span className="iris-muted">–</span>
                  )}
                </td>
                <td className="iris-muted">{timeAgo(l.discoveredAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
