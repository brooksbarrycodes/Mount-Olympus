import { db, nowIso } from "../../core/db.ts";

/** Pipeline stages — see docs/iris/IrisImplementationPlan.md §4. */
export const IRIS_STAGES = [
  "discovered",
  "draft_pending",
  "approved",
  "cold_sent",
  "replied",
  "awaiting_brooks",
  "iris_replied",
  "researching",
  "prompting",
  "building",
  "preview_sent",
  "revising",
  "ready_to_close",
  "closed_won",
  "closed_lost",
  "disqualified",
] as const;
export type IrisStage = (typeof IRIS_STAGES)[number];

export interface IrisLead {
  id: number;
  businessName: string;
  placeId: string | null;
  yelpId: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  zip: string | null;
  priceTier: string | null;
  stage: IrisStage;
  instagramUrl: string | null;
  hasDomain: boolean;
  photosMissing: boolean;
  intentTier: string | null;
  researchPackJson: string | null;
  lovableProjectId: string | null;
  previewUrl: string | null;
  discoveredAt: string;
  closedAt: string | null;
  notes: string | null;
  lovablePrompt: string | null;
  giftDate: string | null;
}

function rowToLead(row: Record<string, unknown>): IrisLead {
  return {
    id: Number(row.id),
    businessName: String(row.business_name),
    placeId: row.place_id == null ? null : String(row.place_id),
    yelpId: row.yelp_id == null ? null : String(row.yelp_id),
    email: row.email == null ? null : String(row.email),
    phone: row.phone == null ? null : String(row.phone),
    address: row.address == null ? null : String(row.address),
    zip: row.zip == null ? null : String(row.zip),
    priceTier: row.price_tier == null ? null : String(row.price_tier),
    stage: row.stage as IrisStage,
    instagramUrl: row.instagram_url == null ? null : String(row.instagram_url),
    hasDomain: Boolean(row.has_domain),
    photosMissing: Boolean(row.photos_missing),
    intentTier: row.intent_tier == null ? null : String(row.intent_tier),
    researchPackJson: row.research_pack_json == null ? null : String(row.research_pack_json),
    lovableProjectId: row.lovable_project_id == null ? null : String(row.lovable_project_id),
    previewUrl: row.preview_url == null ? null : String(row.preview_url),
    discoveredAt: String(row.discovered_at),
    closedAt: row.closed_at == null ? null : String(row.closed_at),
    notes: row.notes == null ? null : String(row.notes),
    lovablePrompt: row.lovable_prompt == null ? null : String(row.lovable_prompt),
    giftDate: row.gift_date == null ? null : String(row.gift_date),
  };
}

export function insertLead(lead: {
  businessName: string;
  placeId?: string;
  yelpId?: string;
  email?: string;
  phone?: string;
  address?: string;
  zip?: string;
  priceTier?: string;
  instagramUrl?: string;
  hasDomain?: boolean;
  notes?: string;
}): number {
  const r = db
    .prepare(
      `INSERT INTO iris_leads
        (business_name, place_id, yelp_id, email, phone, address, zip, price_tier, instagram_url, has_domain, notes, discovered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      lead.businessName,
      lead.placeId ?? null,
      lead.yelpId ?? null,
      lead.email ?? null,
      lead.phone ?? null,
      lead.address ?? null,
      lead.zip ?? null,
      lead.priceTier ?? null,
      lead.instagramUrl ?? null,
      lead.hasDomain ? 1 : 0,
      lead.notes ?? null,
      nowIso(),
    );
  return Number(r.lastInsertRowid);
}

export function leadExistsByPlaceId(placeId: string): boolean {
  return db.prepare(`SELECT 1 FROM iris_leads WHERE place_id = ?`).get(placeId) != null;
}

export function getLead(id: number): IrisLead | null {
  const row = db.prepare(`SELECT * FROM iris_leads WHERE id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? rowToLead(row) : null;
}

export function listLeads(opts: { stage?: string; limit?: number } = {}): IrisLead[] {
  let sql = `SELECT * FROM iris_leads`;
  const params: unknown[] = [];
  if (opts.stage) {
    sql += ` WHERE stage = ?`;
    params.push(opts.stage);
  }
  sql += ` ORDER BY discovered_at DESC LIMIT ?`;
  params.push(opts.limit ?? 200);
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map(rowToLead);
}

export function setLeadStage(id: number, stage: IrisStage): void {
  const closed = stage === "closed_won" || stage === "closed_lost";
  db.prepare(`UPDATE iris_leads SET stage = ?, closed_at = COALESCE(closed_at, ?) WHERE id = ?`).run(
    stage,
    closed ? nowIso() : null,
    id,
  );
}

export function setLeadLovablePrompt(id: number, prompt: string): void {
  db.prepare(`UPDATE iris_leads SET lovable_prompt = ? WHERE id = ?`).run(prompt, id);
}

export function setLeadGiftDate(id: number, date: string): void {
  db.prepare(`UPDATE iris_leads SET gift_date = ? WHERE id = ?`).run(date, id);
}

/** The lead already chosen as today's gift, if any (the one-per-day lock). */
export function todaysGiftLead(date: string): IrisLead | null {
  const row = db.prepare(`SELECT * FROM iris_leads WHERE gift_date = ? LIMIT 1`).get(date) as
    | Record<string, unknown>
    | undefined;
  return row ? rowToLead(row) : null;
}

export function setLeadPreview(id: number, previewUrl: string, projectId?: string | null): void {
  db.prepare(`UPDATE iris_leads SET preview_url = ?, lovable_project_id = COALESCE(?, lovable_project_id) WHERE id = ?`).run(
    previewUrl,
    projectId ?? null,
    id,
  );
}

export function stageCounts(): Record<string, number> {
  const rows = db
    .prepare(`SELECT stage, COUNT(*) AS n FROM iris_leads GROUP BY stage`)
    .all() as Array<{ stage: string; n: number }>;
  const counts: Record<string, number> = {};
  for (const s of IRIS_STAGES) counts[s] = 0;
  for (const r of rows) counts[r.stage] = r.n;
  return counts;
}

export function insertDisqualified(entry: {
  businessName: string;
  placeId?: string;
  zip?: string;
  reason: string;
}): void {
  db.prepare(
    `INSERT INTO iris_disqualified (business_name, place_id, zip, reason, created_at) VALUES (?, ?, ?, ?, ?)`,
  ).run(entry.businessName, entry.placeId ?? null, entry.zip ?? null, entry.reason, nowIso());
}

export interface IrisDisqualified {
  id: number;
  businessName: string;
  placeId: string | null;
  zip: string | null;
  reason: string;
  createdAt: string;
}

export function listDisqualified(limit = 100): IrisDisqualified[] {
  const rows = db
    .prepare(`SELECT * FROM iris_disqualified ORDER BY created_at DESC LIMIT ?`)
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    id: Number(row.id),
    businessName: String(row.business_name),
    placeId: row.place_id == null ? null : String(row.place_id),
    zip: row.zip == null ? null : String(row.zip),
    reason: String(row.reason),
    createdAt: String(row.created_at),
  }));
}

// --- Outreach drafts --------------------------------------------------------

export type DraftStatus = "pending_approval" | "approved" | "sent" | "rejected";
/** cold = offer-only; premade = "I already built you a preview"; preview = delivery email. */
export type DraftKind = "cold" | "premade" | "preview";

export interface IrisDraft {
  id: number;
  leadId: number;
  subject: string;
  body: string;
  status: DraftStatus;
  kind: DraftKind;
  approvedAt: string | null;
  sentAt: string | null;
  createdAt: string;
}

function rowToDraft(row: Record<string, unknown>): IrisDraft {
  return {
    id: Number(row.id),
    leadId: Number(row.lead_id),
    subject: String(row.subject),
    body: String(row.body),
    status: row.status as DraftStatus,
    kind: (row.kind as DraftKind) ?? "cold",
    approvedAt: row.approved_at == null ? null : String(row.approved_at),
    sentAt: row.sent_at == null ? null : String(row.sent_at),
    createdAt: String(row.created_at),
  };
}

export function insertDraft(leadId: number, subject: string, body: string, kind: DraftKind = "cold"): number {
  const r = db
    .prepare(
      `INSERT INTO iris_outreach_drafts (lead_id, subject, body, kind, created_at) VALUES (?, ?, ?, ?, ?)`,
    )
    .run(leadId, subject, body, kind, nowIso());
  return Number(r.lastInsertRowid);
}

/** Reject any still-pending drafts for a lead (used before re-drafting the premade variant). */
export function rejectPendingDraftsForLead(leadId: number): void {
  db.prepare(
    `UPDATE iris_outreach_drafts SET status = 'rejected' WHERE lead_id = ? AND status = 'pending_approval'`,
  ).run(leadId);
}

export function listDrafts(status?: DraftStatus, limit = 200): IrisDraft[] {
  const rows = (
    status
      ? db.prepare(`SELECT * FROM iris_outreach_drafts WHERE status = ? ORDER BY created_at DESC LIMIT ?`).all(status, limit)
      : db.prepare(`SELECT * FROM iris_outreach_drafts ORDER BY created_at DESC LIMIT ?`).all(limit)
  ) as Array<Record<string, unknown>>;
  return rows.map(rowToDraft);
}

export function getDraft(id: number): IrisDraft | null {
  const row = db.prepare(`SELECT * FROM iris_outreach_drafts WHERE id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? rowToDraft(row) : null;
}

export function draftExistsForLead(leadId: number): boolean {
  return db.prepare(`SELECT 1 FROM iris_outreach_drafts WHERE lead_id = ?`).get(leadId) != null;
}

export function updateDraft(id: number, fields: { subject?: string; body?: string; status?: DraftStatus }): void {
  const d = getDraft(id);
  if (!d) return;
  db.prepare(
    `UPDATE iris_outreach_drafts SET subject = ?, body = ?, status = ?,
       approved_at = CASE WHEN ? = 'approved' AND approved_at IS NULL THEN ? ELSE approved_at END
     WHERE id = ?`,
  ).run(
    fields.subject ?? d.subject,
    fields.body ?? d.body,
    fields.status ?? d.status,
    fields.status ?? d.status,
    nowIso(),
    id,
  );
}

export function markDraftSent(id: number): void {
  db.prepare(`UPDATE iris_outreach_drafts SET status = 'sent', sent_at = ? WHERE id = ?`).run(nowIso(), id);
}

export function sentTodayCount(): number {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const row = db
    .prepare(`SELECT COUNT(*) AS n FROM iris_outreach_drafts WHERE status = 'sent' AND sent_at >= ?`)
    .get(start.toISOString()) as { n: number };
  return row.n;
}

/** Oldest approved drafts, up to limit — the daily send drain. */
export function approvedDrafts(limit: number): IrisDraft[] {
  const rows = db
    .prepare(`SELECT * FROM iris_outreach_drafts WHERE status = 'approved' ORDER BY approved_at ASC LIMIT ?`)
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map(rowToDraft);
}

// --- Emails (thread log) ----------------------------------------------------

export interface IrisEmail {
  id: number;
  leadId: number;
  gmailMessageId: string | null;
  threadId: string | null;
  direction: "inbound" | "outbound";
  sentBy: string | null;
  subject: string | null;
  bodyText: string | null;
  receivedAt: string;
  intentTier: string | null;
  intentConfidence: number | null;
  intentEvidence: string | null;
}

function rowToEmail(row: Record<string, unknown>): IrisEmail {
  return {
    id: Number(row.id),
    leadId: Number(row.lead_id),
    gmailMessageId: row.gmail_message_id == null ? null : String(row.gmail_message_id),
    threadId: row.thread_id == null ? null : String(row.thread_id),
    direction: row.direction as "inbound" | "outbound",
    sentBy: row.sent_by == null ? null : String(row.sent_by),
    subject: row.subject == null ? null : String(row.subject),
    bodyText: row.body_text == null ? null : String(row.body_text),
    receivedAt: String(row.received_at),
    intentTier: row.intent_tier == null ? null : String(row.intent_tier),
    intentConfidence: row.intent_confidence == null ? null : Number(row.intent_confidence),
    intentEvidence: row.intent_evidence == null ? null : String(row.intent_evidence),
  };
}

/** Idempotent on gmail_message_id; returns row id or null when already logged. */
export function insertEmail(email: {
  leadId: number;
  gmailMessageId?: string;
  threadId?: string;
  direction: "inbound" | "outbound";
  sentBy?: string;
  subject?: string;
  bodyText?: string;
  receivedAt?: string;
}): number | null {
  try {
    const r = db
      .prepare(
        `INSERT INTO iris_emails (lead_id, gmail_message_id, thread_id, direction, sent_by, subject, body_text, received_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        email.leadId,
        email.gmailMessageId ?? null,
        email.threadId ?? null,
        email.direction,
        email.sentBy ?? null,
        email.subject ?? null,
        email.bodyText ?? null,
        email.receivedAt ?? nowIso(),
      );
    return Number(r.lastInsertRowid);
  } catch {
    return null; // UNIQUE(gmail_message_id) — already synced
  }
}

export function listEmailsForLead(leadId: number): IrisEmail[] {
  const rows = db
    .prepare(`SELECT * FROM iris_emails WHERE lead_id = ? ORDER BY received_at ASC`)
    .all(leadId) as Array<Record<string, unknown>>;
  return rows.map(rowToEmail);
}

/** Newest-first across all leads — powers the inbox list without N+1 queries. */
export function listRecentEmails(limit = 200): IrisEmail[] {
  const rows = db
    .prepare(`SELECT * FROM iris_emails ORDER BY received_at DESC LIMIT ?`)
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map(rowToEmail);
}

export function leadIdForThread(threadId: string): number | null {
  const row = db
    .prepare(`SELECT lead_id FROM iris_emails WHERE thread_id = ? LIMIT 1`)
    .get(threadId) as { lead_id: number } | undefined;
  return row ? Number(row.lead_id) : null;
}

/** Distinct Gmail thread ids we're tracking (leads that have been emailed). */
export function trackedThreadIds(): Array<{ threadId: string; leadId: number }> {
  const rows = db
    .prepare(`SELECT DISTINCT thread_id, lead_id FROM iris_emails WHERE thread_id IS NOT NULL`)
    .all() as Array<{ thread_id: string; lead_id: number }>;
  return rows.map((r) => ({ threadId: String(r.thread_id), leadId: Number(r.lead_id) }));
}

export function emailExists(gmailMessageId: string): boolean {
  return db.prepare(`SELECT 1 FROM iris_emails WHERE gmail_message_id = ?`).get(gmailMessageId) != null;
}

/** True once any email has gone out to this lead — distinguishes gift/premade from a live thread. */
export function hasOutboundEmail(leadId: number): boolean {
  return db.prepare(`SELECT 1 FROM iris_emails WHERE lead_id = ? AND direction = 'outbound' LIMIT 1`).get(leadId) != null;
}

/** Latest inbound message body for a lead, for the revision-prompt auto-pull. */
export function latestInboundBody(leadId: number): string | null {
  const row = db
    .prepare(
      `SELECT body_text FROM iris_emails WHERE lead_id = ? AND direction = 'inbound' ORDER BY received_at DESC LIMIT 1`,
    )
    .get(leadId) as { body_text: string | null } | undefined;
  return row?.body_text ?? null;
}

// --- Email features (learning loop) -----------------------------------------

export interface EmailFeatures {
  draftId: number;
  leadId: number;
  subjectStyle: string | null;
  openingType: string | null;
  tone: string | null;
  keywords: string[];
  cuisine: string | null;
  priceTier: string | null;
}

/** Store the drafter's self-labelled features (best-effort — nulls are fine). */
export function insertEmailFeatures(f: {
  draftId: number;
  leadId: number;
  subjectStyle?: string | null;
  openingType?: string | null;
  tone?: string | null;
  keywords?: string[] | null;
  cuisine?: string | null;
  priceTier?: string | null;
}): void {
  db.prepare(
    `INSERT OR REPLACE INTO iris_email_features
       (draft_id, lead_id, subject_style, opening_type, tone, keywords, cuisine, price_tier, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    f.draftId,
    f.leadId,
    f.subjectStyle ?? null,
    f.openingType ?? null,
    f.tone ?? null,
    f.keywords && f.keywords.length ? JSON.stringify(f.keywords) : null,
    f.cuisine ?? null,
    f.priceTier ?? null,
    nowIso(),
  );
}

// --- Escalations ------------------------------------------------------------

export interface IrisEscalation {
  id: number;
  leadId: number;
  ownerRepliedAt: string;
  nudgeDay: number;
  nudgeSentAt: string | null;
  irisAutoRepliedAt: string | null;
  resolvedAt: string | null;
}

function rowToEscalation(row: Record<string, unknown>): IrisEscalation {
  return {
    id: Number(row.id),
    leadId: Number(row.lead_id),
    ownerRepliedAt: String(row.owner_replied_at),
    nudgeDay: Number(row.nudge_day),
    nudgeSentAt: row.nudge_sent_at == null ? null : String(row.nudge_sent_at),
    irisAutoRepliedAt: row.iris_auto_replied_at == null ? null : String(row.iris_auto_replied_at),
    resolvedAt: row.resolved_at == null ? null : String(row.resolved_at),
  };
}

export function openEscalationForLead(leadId: number): IrisEscalation | null {
  const row = db
    .prepare(`SELECT * FROM iris_escalations WHERE lead_id = ? AND resolved_at IS NULL LIMIT 1`)
    .get(leadId) as Record<string, unknown> | undefined;
  return row ? rowToEscalation(row) : null;
}

export function createEscalation(leadId: number, ownerRepliedAt: string): number {
  const r = db
    .prepare(`INSERT INTO iris_escalations (lead_id, owner_replied_at) VALUES (?, ?)`)
    .run(leadId, ownerRepliedAt);
  return Number(r.lastInsertRowid);
}

export function listOpenEscalations(): IrisEscalation[] {
  const rows = db
    .prepare(`SELECT * FROM iris_escalations WHERE resolved_at IS NULL`)
    .all() as Array<Record<string, unknown>>;
  return rows.map(rowToEscalation);
}

export function setEscalationNudge(id: number, day: number): void {
  db.prepare(`UPDATE iris_escalations SET nudge_day = ?, nudge_sent_at = ? WHERE id = ?`).run(
    day,
    nowIso(),
    id,
  );
}

export function setEscalationAutoReplied(id: number): void {
  db.prepare(`UPDATE iris_escalations SET iris_auto_replied_at = ? WHERE id = ?`).run(nowIso(), id);
}

export function resolveEscalation(id: number): void {
  db.prepare(`UPDATE iris_escalations SET resolved_at = ? WHERE id = ?`).run(nowIso(), id);
}

export function setEmailIntent(id: number, tier: string, confidence: number, evidence: string): void {
  db.prepare(
    `UPDATE iris_emails SET intent_tier = ?, intent_confidence = ?, intent_evidence = ? WHERE id = ?`,
  ).run(tier, confidence, evidence, id);
}

export function setLeadIntent(leadId: number, tier: string): void {
  db.prepare(`UPDATE iris_leads SET intent_tier = ? WHERE id = ?`).run(tier, leadId);
}

export interface IrisNotification {
  id: number;
  type: string;
  leadId: number | null;
  payload: Record<string, unknown>;
  read: boolean;
  createdAt: string;
}

export function insertNotification(type: string, leadId: number | null, payload: Record<string, unknown> = {}): number {
  const r = db
    .prepare(`INSERT INTO iris_notifications (type, lead_id, payload_json, created_at) VALUES (?, ?, ?, ?)`)
    .run(type, leadId, JSON.stringify(payload), nowIso());
  return Number(r.lastInsertRowid);
}

export function listNotifications(limit = 100): IrisNotification[] {
  const rows = db
    .prepare(`SELECT * FROM iris_notifications ORDER BY created_at DESC LIMIT ?`)
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    id: Number(row.id),
    type: String(row.type),
    leadId: row.lead_id == null ? null : Number(row.lead_id),
    payload: JSON.parse(String(row.payload_json ?? "{}")) as Record<string, unknown>,
    read: Boolean(row.read),
    createdAt: String(row.created_at),
  }));
}

export function markNotificationsRead(ids: number[]): void {
  const stmt = db.prepare(`UPDATE iris_notifications SET read = 1 WHERE id = ?`);
  const tx = db.transaction((list: number[]) => {
    for (const id of list) stmt.run(id);
  });
  tx(ids);
}
