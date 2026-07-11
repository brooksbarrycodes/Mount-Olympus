import type { FastifyInstance } from "fastify";
import { initIrisSchema } from "./storage/schema.ts";
import {
  IRIS_STAGES,
  type IrisStage,
  getLead,
  listLeads,
  listDisqualified,
  listNotifications,
  markNotificationsRead,
  setLeadStage,
  stageCounts,
} from "./storage/repositories.ts";
import { isIrisPaused, setIrisPaused } from "./killSwitch.ts";
import { getIrisLoopState } from "./irisLoop.ts";
import { getDiscoveryState, runDiscovery } from "./discovery/leadQueue.ts";
import {
  approveDraft,
  drainApprovedSends,
  generateDrafts,
  getDraftingState,
  rejectDraft,
} from "./outreach/approvalQueue.ts";
import {
  hasOutboundEmail,
  insertDraft,
  latestInboundBody,
  listDrafts,
  listEmailsForLead,
  listOpenEscalations,
  listRecentEmails,
  openEscalationForLead,
  rejectPendingDraftsForLead,
  resolveEscalation,
  setLeadPreview,
  type DraftStatus,
} from "./storage/repositories.ts";
import { syncInbox } from "./inbox/sync.ts";
import { evaluateEscalations } from "./inbox/escalation.ts";
import { buildResearchPack, getResearchPack } from "./research/merge.ts";
import { inferBrand } from "./prompt/brandInference.ts";
import { buildLovablePrompt, factCheckPrompt } from "./prompt/lovablePromptBuilder.ts";
import { buildSiteForLead, queuePreviewDeliveryDraft } from "./lovable/buildPipeline.ts";
import { pickTodaysGift, todaysGift } from "./lovable/dailyGift.ts";
import { draftColdEmail } from "./outreach/draftColdEmail.ts";
import { recordDraftFeatures } from "./outreach/approvalQueue.ts";
import { buildRevisionPrompt } from "./prompt/revisionPrompt.ts";
import { outreachStats, buildPlaybook } from "./stats/outreachStats.ts";
import { closeWon } from "./pipeline/close.ts";
import { consentUrl, exchangeCode } from "./gmail/oauth.ts";
import { gmailReady } from "./gmail/client.ts";
import { loadExamples } from "./outreach/draftColdEmail.ts";
import { config } from "../config.ts";

export function registerIrisRoutes(app: FastifyInstance): void {
  initIrisSchema();

  app.get("/iris/status", async () => ({
    ok: true,
    paused: isIrisPaused(),
    loop: getIrisLoopState(),
    funnel: stageCounts(),
    discovery: getDiscoveryState(),
    drafting: getDraftingState(),
    gmailConnected: gmailReady(),
    examplesLoaded: loadExamples() != null,
    dailySendCap: config.iris.dailySendCap,
  }));

  app.post<{ Body: { zips?: string[]; maxLeads?: number } }>(
    "/iris/leads/discover",
    async (req) => {
      // Fire-and-forget: batch runs async; progress via /iris/status discovery block.
      void runDiscovery({
        zips: req.body?.zips,
        maxLeads: req.body?.maxLeads,
      }).catch((err) => console.warn("Iris discovery failed:", err));
      return { ok: true, discovery: getDiscoveryState() };
    },
  );

  app.get<{ Querystring: { stage?: string; limit?: string } }>("/iris/leads", async (req) => ({
    leads: listLeads({
      stage: req.query?.stage,
      limit: req.query?.limit ? Number(req.query.limit) : undefined,
    }),
  }));

  app.get<{ Params: { id: string } }>("/iris/leads/:id", async (req, reply) => {
    const lead = getLead(Number(req.params.id));
    if (!lead) return reply.code(404).send({ error: "lead not found" });
    return { lead };
  });

  app.patch<{ Params: { id: string }; Body: { stage?: string } }>(
    "/iris/leads/:id/stage",
    async (req, reply) => {
      const stage = String(req.body?.stage ?? "") as IrisStage;
      if (!IRIS_STAGES.includes(stage)) return reply.code(400).send({ error: "invalid stage" });
      const lead = getLead(Number(req.params.id));
      if (!lead) return reply.code(404).send({ error: "lead not found" });
      setLeadStage(lead.id, stage);
      if (stage === "closed_won") closeWon(lead.id);
      return { ok: true, lead: getLead(lead.id) };
    },
  );

  app.get<{ Querystring: { limit?: string } }>("/iris/disqualified", async (req) => ({
    disqualified: listDisqualified(Number(req.query?.limit ?? 100)),
  }));

  app.get<{ Querystring: { limit?: string } }>("/iris/notifications", async (req) => ({
    notifications: listNotifications(Number(req.query?.limit ?? 100)),
  }));

  app.post<{ Body: { ids?: number[] } }>("/iris/notifications/read", async (req) => {
    markNotificationsRead((req.body?.ids ?? []).map(Number));
    return { ok: true };
  });

  // --- Outreach -------------------------------------------------------------
  app.get<{ Querystring: { status?: string } }>("/iris/drafts", async (req) => ({
    drafts: listDrafts(req.query?.status as DraftStatus | undefined),
  }));

  app.post("/iris/outreach/draft", async () => {
    void generateDrafts().catch((err) => console.warn("Iris drafting failed:", err));
    return { ok: true, drafting: getDraftingState() };
  });

  app.post<{ Body: { ids?: number[]; edits?: Record<string, { subject?: string; body?: string }> } }>(
    "/iris/outreach/approve",
    async (req) => {
      const ids = (req.body?.ids ?? []).map(Number);
      let approved = 0;
      for (const id of ids) {
        if (approveDraft(id, req.body?.edits?.[String(id)])) approved += 1;
      }
      return { ok: true, approved };
    },
  );

  app.post<{ Params: { id: string } }>("/iris/outreach/:id/reject", async (req) => ({
    ok: rejectDraft(Number(req.params.id)),
  }));

  app.post("/iris/outreach/send-now", async () => ({
    ok: true,
    result: await drainApprovedSends(),
  }));

  app.get<{ Params: { id: string } }>("/iris/leads/:id/emails", async (req) => ({
    emails: listEmailsForLead(Number(req.params.id)),
  }));

  // Newest-first across all leads — powers the board's Gmail-style inbox.
  app.get<{ Querystring: { limit?: string } }>("/iris/emails", async (req) => ({
    emails: listRecentEmails(Number(req.query?.limit ?? 200)),
  }));

  app.get("/iris/escalations", async () => ({ escalations: listOpenEscalations() }));

  // Manual "I handled this in Gmail" — resolves the escalation clock.
  app.patch<{ Params: { id: string } }>("/iris/leads/:id/handled", async (req, reply) => {
    const lead = getLead(Number(req.params.id));
    if (!lead) return reply.code(404).send({ error: "lead not found" });
    const esc = openEscalationForLead(lead.id);
    if (esc) resolveEscalation(esc.id);
    return { ok: true };
  });

  app.post("/iris/inbox/sync", async () => ({ ok: true, result: await syncInbox() }));

  app.post("/iris/escalations/run", async () => ({ ok: true, result: await evaluateEscalations() }));

  // --- Research -------------------------------------------------------------
  app.post<{ Params: { id: string } }>("/iris/leads/:id/research", async (req, reply) => {
    const lead = getLead(Number(req.params.id));
    if (!lead) return reply.code(404).send({ error: "lead not found" });
    try {
      const pack = await buildResearchPack(lead.id);
      return { ok: true, pack };
    } catch (err) {
      return reply.code(502).send({ error: String(err) });
    }
  });

  // Compose the Lovable mega-prompt without building — for review/manual copy-paste.
  app.get<{ Params: { id: string } }>("/iris/leads/:id/prompt", async (req, reply) => {
    const lead = getLead(Number(req.params.id));
    if (!lead) return reply.code(404).send({ error: "lead not found" });
    const pack = getResearchPack(lead);
    if (!pack) return reply.code(422).send({ error: "run research first" });
    const prompt = buildLovablePrompt(pack, await inferBrand(pack));
    return { ok: true, prompt, factCheck: factCheckPrompt(prompt, pack) };
  });

  // Write-back after a manual Lovable build: Brooks pastes the preview URL here.
  // Forks on whether we've emailed this lead yet:
  //  - never emailed (Herald's Gift): draft the "I made you this" premade email.
  //  - live conversation: queue the personal preview-delivery email.
  app.patch<{ Params: { id: string }; Body: { previewUrl?: string; lovableProjectId?: string } }>(
    "/iris/leads/:id/preview",
    async (req, reply) => {
      const lead = getLead(Number(req.params.id));
      if (!lead) return reply.code(404).send({ error: "lead not found" });
      const previewUrl = String(req.body?.previewUrl ?? "").trim();
      if (!/^https?:\/\//i.test(previewUrl)) {
        return reply.code(400).send({ error: "previewUrl must be an http(s) URL" });
      }
      setLeadPreview(lead.id, previewUrl, req.body?.lovableProjectId);

      if (!hasOutboundEmail(lead.id)) {
        // Gift/premade path: refreshed lead now has previewUrl → drafter uses the premade variant.
        rejectPendingDraftsForLead(lead.id);
        const fresh = getLead(lead.id)!;
        const draft = await draftColdEmail(fresh);
        const draftId = insertDraft(fresh.id, draft.subject, draft.body, "premade");
        recordDraftFeatures(draftId, fresh, draft.features);
        setLeadStage(lead.id, "draft_pending");
      } else {
        // Live conversation path: personal preview-delivery email.
        queuePreviewDeliveryDraft(lead.id, lead.businessName, previewUrl);
        setLeadStage(lead.id, "preview_sent");
      }
      return { ok: true, lead: getLead(lead.id) };
    },
  );

  // --- Herald's Gift (daily premade-site email using Lovable's free credits) --
  app.get("/iris/gift/today", async () => ({ gift: todaysGift() }));

  app.post("/iris/gift/pick", async (_req, reply) => {
    const result = await pickTodaysGift();
    if (!result.ok) return reply.code(422).send(result);
    return result;
  });

  // --- Learning stats -------------------------------------------------------
  app.get("/iris/stats", async () => ({ stats: outreachStats(), playbook: buildPlaybook() }));

  // --- PromptSmith: interpret an owner's change request into a revision prompt -
  app.post<{ Params: { id: string }; Body: { request?: string } }>(
    "/iris/leads/:id/revision-prompt",
    async (req, reply) => {
      const lead = getLead(Number(req.params.id));
      if (!lead) return reply.code(404).send({ error: "lead not found" });
      const request = (req.body?.request ?? "").trim() || latestInboundBody(lead.id);
      if (!request) return reply.code(422).send({ error: "no request text and no inbound email to use" });
      try {
        const { prompt, factCheck } = await buildRevisionPrompt(lead, request);
        setLeadStage(lead.id, "revising");
        return { ok: true, prompt, factCheck, sourceRequest: request };
      } catch (err) {
        return reply.code(422).send({ error: String(err) });
      }
    },
  );

  // --- Build (manual trigger, v1) -------------------------------------------
  app.post<{ Params: { id: string } }>("/iris/leads/:id/build", async (req, reply) => {
    const lead = getLead(Number(req.params.id));
    if (!lead) return reply.code(404).send({ error: "lead not found" });
    const outcome = await buildSiteForLead(lead.id);
    if (!outcome.ok) return reply.code(422).send(outcome);
    return outcome;
  });

  // --- Gmail OAuth (admin, one-time) ----------------------------------------
  app.get("/iris/gmail/connect", async (_req, reply) => {
    if (!config.iris.gmail.clientId) {
      return reply
        .code(400)
        .send({ error: "Set IRIS_GMAIL_CLIENT_ID and IRIS_GMAIL_CLIENT_SECRET in apps/server/.env first" });
    }
    return { url: consentUrl() };
  });

  app.get<{ Querystring: { code?: string } }>("/iris/gmail/callback", async (req, reply) => {
    const code = req.query?.code;
    if (!code) return reply.code(400).send({ error: "missing code" });
    const result = await exchangeCode(code);
    if (!result.ok) return reply.code(502).send(result);
    return reply
      .type("text/html")
      .send("<h3>Iris Gmail connected. You can close this tab.</h3>");
  });

  app.post<{ Body: { paused?: boolean } }>("/iris/pause", async (req) => {
    const paused = Boolean(req.body?.paused);
    setIrisPaused(paused);
    return { ok: true, paused };
  });
}
