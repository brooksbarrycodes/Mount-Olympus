import { useEffect, useState } from "react";
import { agentApi, type IrisGift } from "@/net/agentApi";

/**
 * Herald's Gift: one premade-site email a day using Lovable's 5 free credits.
 * Iris picks the best lead and composes the master prompt; Brooks clicks the
 * build link, pastes the preview URL back in the dossier, and the "I made you
 * this" email drafts itself for approval.
 */
export function IrisDailyGift({ onChanged }: { onChanged: () => void }) {
  const [gift, setGift] = useState<IrisGift | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    try {
      const { gift } = await agentApi.irisGiftToday();
      setGift(gift);
    } catch {
      /* board shows the offline banner */
    } finally {
      setLoaded(true);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const pick = async () => {
    setBusy(true);
    setErr(null);
    try {
      const res = await agentApi.irisGiftPick();
      if (!res.ok) setErr(prettyErr(res.error));
      await load();
      onChanged();
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  };

  if (!loaded) return null;

  const lead = gift?.lead ?? null;
  const drafted = Boolean(lead?.previewUrl);

  return (
    <div className="iris-gift">
      <span className="iris-gift-icon" aria-hidden>🎁</span>
      <div className="iris-gift-body">
        <strong>Herald's Gift</strong>
        {!lead && <span className="iris-muted"> — spend today's free Lovable credits on one premade-site email.</span>}
        {lead && !drafted && (
          <span>
            {" "}— chosen: <strong>{lead.businessName}</strong>. Build it, then paste the preview URL in its dossier.
          </span>
        )}
        {lead && drafted && (
          <span>
            {" "}— <strong>{lead.businessName}</strong> is ready. Approve the email in Drafts.
          </span>
        )}
        {err && <div className="iris-violations" style={{ marginTop: 6 }}>{err}</div>}
      </div>
      <div className="iris-gift-actions">
        {!lead && (
          <button type="button" className="iris-btn iris-btn--spectrum" disabled={busy} onClick={pick}>
            {busy ? "Choosing…" : "Pick today's gift"}
          </button>
        )}
        {lead && !drafted && gift?.buildUrl && (
          <a href={gift.buildUrl} target="_blank" rel="noreferrer noopener" className="iris-btn iris-btn--spectrum">
            Build in Lovable ↗
          </a>
        )}
      </div>
    </div>
  );
}

function prettyErr(code?: string): string {
  switch (code) {
    case "already_picked_today":
      return "Today's gift is already chosen.";
    case "no_candidate":
      return "No eligible lead to gift right now.";
    case "paused":
      return "Iris is paused — resume her first.";
    default:
      return code ?? "Could not pick a gift.";
  }
}
