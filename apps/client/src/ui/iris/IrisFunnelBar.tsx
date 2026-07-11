import { IRIS_STAGES, stageColor, stageLabel } from "./irisShared";

/** The rainbow bridge: every pipeline stage as a spectrum-tinted chip. */
export function IrisFunnelBar({
  funnel,
  onStageClick,
}: {
  funnel: Record<string, number>;
  onStageClick: (stage: string) => void;
}) {
  return (
    <div className="iris-funnel">
      {IRIS_STAGES.map((stage) => {
        const n = funnel[stage] ?? 0;
        return (
          <button
            key={stage}
            type="button"
            className={`iris-funnel-chip${n === 0 ? " iris-funnel-chip--zero" : ""}`}
            onClick={() => onStageClick(stage)}
            title={stage}
          >
            <span className="iris-funnel-count" style={{ color: stageColor(stage) }}>
              {n}
            </span>
            <span className="iris-funnel-label">{stageLabel(stage)}</span>
          </button>
        );
      })}
    </div>
  );
}
