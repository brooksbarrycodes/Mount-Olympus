import { db, nowIso } from "../../core/db.ts";

export function initIrisSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS iris_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_name TEXT NOT NULL,
      place_id TEXT,
      yelp_id TEXT,
      email TEXT,
      phone TEXT,
      address TEXT,
      zip TEXT,
      price_tier TEXT,
      stage TEXT NOT NULL DEFAULT 'discovered',
      instagram_url TEXT,
      has_domain INTEGER NOT NULL DEFAULT 0,
      photos_missing INTEGER NOT NULL DEFAULT 0,
      intent_tier TEXT,
      research_pack_json TEXT,
      lovable_project_id TEXT,
      preview_url TEXT,
      discovered_at TEXT NOT NULL,
      closed_at TEXT,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS iris_disqualified (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_name TEXT NOT NULL,
      place_id TEXT,
      zip TEXT,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS iris_emails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      gmail_message_id TEXT UNIQUE,
      thread_id TEXT,
      direction TEXT NOT NULL,
      sent_by TEXT,
      subject TEXT,
      body_text TEXT,
      received_at TEXT NOT NULL,
      intent_tier TEXT,
      intent_confidence REAL,
      intent_evidence TEXT,
      FOREIGN KEY (lead_id) REFERENCES iris_leads(id)
    );

    CREATE TABLE IF NOT EXISTS iris_outreach_drafts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_approval',
      approved_at TEXT,
      sent_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (lead_id) REFERENCES iris_leads(id)
    );

    CREATE TABLE IF NOT EXISTS iris_escalations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      owner_replied_at TEXT NOT NULL,
      nudge_day INTEGER NOT NULL DEFAULT 0,
      nudge_sent_at TEXT,
      iris_auto_replied_at TEXT,
      resolved_at TEXT,
      FOREIGN KEY (lead_id) REFERENCES iris_leads(id)
    );

    CREATE TABLE IF NOT EXISTS iris_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      lead_id INTEGER,
      payload_json TEXT NOT NULL DEFAULT '{}',
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    -- Self-labelled draft features (from the drafter's own JSON) for the learning loop.
    CREATE TABLE IF NOT EXISTS iris_email_features (
      draft_id INTEGER PRIMARY KEY,
      lead_id INTEGER NOT NULL,
      subject_style TEXT,
      opening_type TEXT,
      tone TEXT,
      keywords TEXT,
      cuisine TEXT,
      price_tier TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_iris_leads_stage ON iris_leads(stage);
    CREATE INDEX IF NOT EXISTS idx_iris_emails_lead ON iris_emails(lead_id);
    CREATE INDEX IF NOT EXISTS idx_iris_emails_thread ON iris_emails(thread_id);
    CREATE INDEX IF NOT EXISTS idx_iris_notifications_created ON iris_notifications(created_at DESC);
  `);

  // Migrations (PRAGMA-guarded ALTERs — mirror treasury/schema.ts).
  addColumn("iris_leads", "lovable_prompt", "TEXT");
  addColumn("iris_leads", "gift_date", "TEXT");
  addColumn("iris_outreach_drafts", "kind", "TEXT NOT NULL DEFAULT 'cold'");
}

/** Add a column only if it isn't already present (idempotent on restart). */
function addColumn(table: string, column: string, decl: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${decl}`);
  }
}

export function seedIrisBusiness(): void {
  db.prepare(`
    INSERT OR IGNORE INTO businesses
      (id, name, god_id, god, platform, niche, monthly_budget, base_revenue, base_expenses, base_orders, revenue_series, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    "iris-web",
    "Iris Web Herald",
    "iris",
    "Iris",
    "Gmail+Lovable",
    "restaurant preview sites",
    100,
    0,
    0,
    0,
    "[]",
    nowIso(),
  );
}
