import { OppPortrait } from "../OppPortrait";
import { ownerMeta } from "../treasuryRoster";

interface Props {
  godId: string;
  size?: number;
}

/** Small identity chip for treasury rows: pixel portrait for gods, accent badge for HQ/Personal. */
export function GodHeadIcon({ godId, size = 28 }: Props) {
  const meta = ownerMeta(godId);

  if (!meta.hasPortrait) {
    return (
      <span
        className="god-head god-badge"
        style={{ background: meta.accent, width: size, height: size }}
        title={meta.name}
        aria-label={meta.name}
      >
        {meta.name.slice(0, 1)}
      </span>
    );
  }

  return (
    <span className="god-head" title={meta.name} aria-label={meta.name}>
      <OppPortrait oppId={godId} size={size} />
    </span>
  );
}

export function godDisplayName(godId: string): string {
  return ownerMeta(godId).name;
}
