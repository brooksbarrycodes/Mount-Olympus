# Iris Implementation Plan

**Mount Olympus — Local Restaurant Web Herald**

This document is the authoritative reference for building **Iris**, the AI operative who discovers independent restaurants without official websites, sends personal complimentary outreach via Gmail, researches real business data, forges bespoke preview sites through Lovable, and manages follow-up communications with strict notification and escalation rules.

**Status:** Planning only — not yet implemented.  
**When this doc conflicts with informal chat, this document wins** (update the changelog when decisions change).

---

## Changelog

| Date | Change |
|------|--------|
| 2026-07-06 | Initial plan from design conversation with Brooks |
| 2026-07-07 | Phases 1–7 implemented (`apps/server/src/iris/`, `apps/client/src/ui/iris/`). Adapted to repo: env in central `config.ts` (`config.iris`), daily jobs on `scheduler.ts` tick + `irisLoop.ts` `setInterval`, greenfield `iris_notifications` mirrored into Missions HUD, procedural god sprite, `iris` added to `treasury/owners.ts`, `$200/mo` via new credit-kind `treasury_recurring`. Gmail via raw REST (no googleapis dep). Lovable client ships with copy-paste fallback pending the API spike. Verified: `npm run smoke:iris` + typecheck. Pending Brooks: Places/Yelp keys, Iris Gmail + OAuth, `secrets/iris-examples.md`, Lovable API key. |

---

## Table of contents

1. [Executive summary](#1-executive-summary)
2. [Product vision & business model](#2-product-vision--business-model)
3. [Iris identity in Olympus](#3-iris-identity-in-olympus)
4. [End-to-end pipeline](#4-end-to-end-pipeline)
5. [Lead discovery rules (New York v1)](#5-lead-discovery-rules-new-york-v1)
6. [Email & outreach policy](#6-email--outreach-policy)
7. [Reply handling, escalation & notifications](#7-reply-handling-escalation--notifications)
8. [Research, photos & data merging](#8-research-photos--data-merging)
9. [Brand inference & Lovable prompt craft](#9-brand-inference--lovable-prompt-craft)
10. [Website build & delivery](#10-website-build--delivery)
11. [Revision loop (future)](#11-revision-loop-future)
12. [Payment & closing](#12-payment--closing)
13. [Game integration & UI](#13-game-integration--ui)
14. [Treasury, costs & profit tracking](#14-treasury-costs--profit-tracking)
15. [Zeus oversight](#15-zeus-oversight)
16. [Technical architecture](#16-technical-architecture)
17. [Data model (draft)](#17-data-model-draft)
18. [Implementation phases](#18-implementation-phases)
19. [Open decisions & prerequisites](#19-open-decisions--prerequisites)
20. [Roadblocks, risks & mitigations](#20-roadblocks-risks--mitigations)
21. [Legal & compliance notes](#21-legal--compliance-notes)
22. [Testing & manual QA](#22-testing--manual-qa)
23. [Appendix A — Notification catalog](#appendix-a--notification-catalog)
24. [Appendix B — Thread state machine](#appendix-b--thread-state-machine)
25. [Appendix C — Example email slot](#appendix-c--example-email-slot)

---

## 1. Executive summary

**Iris** is a new Olympian operative (goddess of the rainbow / divine messenger) who runs an outbound **complimentary website preview** funnel for **solo independent restaurants** in **affluent areas of New York State** that have **no official company website** but do have a **reachable email** on their listing.

### What Iris does (high level)

1. **Find** ~100 qualified leads (v1 batch).
2. **Draft** cold emails in Brooks’s personal voice (calibrated from user-provided examples).
3. **Wait for Brooks to approve** the first batch before sending.
4. **Send** from a dedicated Iris Gmail account.
5. **Watch the inbox**, log everything, notify Brooks on replies and purchase intent.
6. **Nudge Brooks** if he doesn’t reply to a lead’s response; **auto-reply on day 4**.
7. **(Later phases)** Research the business, write a bespoke mega-prompt, call Lovable API, send preview link.
8. **(Later)** Handle revision emails automatically; **(now)** Brooks handles most thread interaction manually after first reply.
9. **Flag “ready to close”** (strong) and **soft interest** (weak) at any point in the thread.
10. **Track costs** (Lovable, APIs, LLM) vs **$200/month** recurring revenue target.

### What Iris does NOT do (v1)

- Collect payment automatically (Brooks handles manually).
- Send cold email without approval on the first batch.
- Include unsubscribe/opt-out language (personal tone — see legal §21).
- Use one copy-paste Lovable prompt for every business.
- Target chains or multi-location groups.
- Require real photos before proceeding (proceed without if none found).

### Relationship to existing Opps

| Opp | Role | Overlap with Iris |
|-----|------|-------------------|
| **Zeus** | Portfolio overseer | Reads Iris pipeline; approval queue; notifications routing |
| **Apollo** | Art / Etsy listings | Different domain — Iris builds full sites via Lovable, not POD art |
| **Oracle** | Niche research | Iris does local lead discovery, not trend scrying |
| **Hermes** | Logistics (future roster) | Reserved — Iris owns **messenger/email**, not shipping |
| **Tyche** | Cross-venue arb | Separate business unit; similar patterns (loop, notifications, treasury) |

---

## 2. Product vision & business model

### Value proposition (to restaurant owner)

> A real person (Brooks, via Iris’s Gmail) offers to **build a complimentary preview website** using **their real menu, reviews, and photos** — no obligation. If they like it, they can talk about going live.

### Pricing (when owner is ready)

| Item | Policy |
|------|--------|
| **Initial build** | **Waived / free** (complimentary preview) |
| **Ongoing** | **$200/month** (hosting + maintenance framing — exact copy TBD) |
| **Collection** | **Manual by Brooks** in v1 — Iris notifies “ready to close” only |

### Voice & positioning

- **Personal 1:1** — should not feel like a mass automated blast.
- **No opt-out line in v1** — intentional for tone; increases compliance/deliverability risk (see §21).
- **Complimentary first** — pricing schemes can evolve later after v1 proves conversion.

### Success metrics (v1)

| Metric | Target |
|--------|--------|
| Qualified leads queued | ~100 |
| Cold emails sent (after approval) | ~100 |
| Reply rate | Track; no fixed target yet |
| Previews built | Track cost per preview |
| Soft / strong intent signals | Track conversion funnel |
| Closed deals ($200/mo) | Manual count; treasury ties revenue to lead |

### Long-term vision

- Fully automated cold outreach once Iris drafts match Brooks’s example quality.
- Automated research → Lovable build → preview delivery on positive reply.
- Email-driven revision loop: owner emails changes → Iris → detailed Lovable prompt → follow-up email.
- Payment automation (Stripe link, etc.) — **deferred**.
- Expand beyond NY; refine “nice area” heuristics.

---

## 3. Iris identity in Olympus

### Chosen name: **Iris**

**Why Iris (over Daedalus, Prometheus, Hephaestus re-theme):**

- Goddess of the **rainbow** and **divine messenger** — maps to Gmail outreach, reading replies, sending follow-ups.
- **Hermes** remains reserved in `futureGods` for logistics/dropshipping.
- Website *building* is Iris’s “gift delivered” — Lovable is the forge behind the scenes.

### Roster entry (draft — for `agentStates.ts` when implemented)

| Field | Value |
|-------|--------|
| `id` | `iris` |
| `name` | Iris |
| `title` | Goddess of the Rainbow — Messenger & Web Herald |
| `domain` | Finds local businesses without a web presence, sends the offer, forges preview sites from real listings, and carries owner requests back to the forge. |
| `accent` | Iridescent / soft rainbow (e.g. `#b48cff` + gold highlights — distinct from Apollo `#ffd86a`, Oracle `#aa8cff`) |
| `textureKey` | `TX.iris` (asset pipeline TBD) |
| `homeLocationId` | `temple-iris` |
| `businessId` | `iris-web` (treasury ledger unit) |
| `divineGlow` | `true` |
| `status` (idle) | `running` or custom `heralding` |
| `wanderRadius` | ~44px (similar to Oracle/Apollo) |

### Temple interior (future art)

- **Theme:** Messenger’s hall — sealed letters, scrolls, preview links as “rainbow bridges.”
- **Interact (`E`):** Opens **Iris Command Board** (pipeline UI), not just chat.
- **Reference pattern:** Tyche trading floor (`TycheTradingFloor.tsx`) — dedicated overlay for operational UI.

### Sample chatter / greeting

- **Greeting:** “I carry offers to those who have no bridge to the web. Show me whom to herald.”
- **Chatter:** “Another letter sealed.” / “They replied — your turn, Archon.” / “Preview link ready.” / “Soft interest on the wind.”

---

## 4. End-to-end pipeline

```mermaid
flowchart TD
  subgraph discovery [Discovery]
    D1[Scan NY affluent zips]
    D2[Filter solo $$$+ no domain]
    D3[Require listing email]
    D4[Queue ~100 leads]
  end

  subgraph outreach [Outreach v1]
    O1[Draft from Brooks examples]
    O2[Brooks approves batch]
    O3[Send via Iris Gmail]
  end

  subgraph inbox [Inbox watch]
    I1[Inbound reply]
    I2[Notify Brooks immediately]
    I3[Classify soft vs strong intent]
    I4[Daily nudge days 1-3 if no Brooks outbound]
    I5[Day 4 Iris auto-reply + notify]
  end

  subgraph build [Build later phases]
    B1[Multi-source research]
    B2[Brand vibe inference LLM]
    B3[Bespoke Lovable prompt]
    B4[Lovable API build]
    B5[Preview subdomain link]
    B6[Follow-up email with preview]
  end

  subgraph close [Close]
    C1[Strong intent notify]
    C2[Brooks manual payment]
  end

  D1 --> D2 --> D3 --> D4 --> O1 --> O2 --> O3 --> I1
  I1 --> I2 --> I3
  I2 --> I4 --> I5
  I3 --> C1
  I1 --> B1
  B1 --> B2 --> B3 --> B4 --> B5 --> B6
  C1 --> C2
```

### Stage definitions

| Stage | Code (draft) | Description |
|-------|--------------|-------------|
| `discovered` | Lead found, not yet emailed | Passed all filters |
| `draft_pending` | Cold email drafted | Awaiting Brooks approval (v1 batch) |
| `approved` | Brooks approved send | Ready to send |
| `cold_sent` | Initial email sent | Thread tracked |
| `replied` | Owner responded | Brooks notified |
| `awaiting_brooks` | Brooks has not sent Gmail outbound | Nudge schedule active |
| `iris_replied` | Iris auto-sent on day 4 | Brooks notified |
| `researching` | Gathering Google/Yelp/Uber/IG | Pre-build |
| `prompting` | LLM writing Lovable prompt | Pre-build |
| `building` | Lovable API in progress | Pre-build |
| `preview_sent` | Preview link emailed | Post-build |
| `revising` | Revision loop active | Future |
| `soft_interest` | Tag / flag | Can overlap other stages |
| `strong_intent` | Tag / flag | Can overlap other stages |
| `ready_to_close` | Strong intent + Brooks notified | Manual payment |
| `closed_won` | Brooks marked paid | Treasury credit |
| `closed_lost` | Unsubscribe / hard no | Archive |
| `disqualified` | Failed filter / bad email | Archive |

---

## 5. Lead discovery rules (New York v1)

### Geography

- **State:** **New York** (v1 only).
- **Affluence proxy (combined — Brooks decision):**
  1. **Zip codes in top income deciles** within NY (source TBD: Census ACS, IRS SOI zip data, or commercial dataset).
  2. **Yelp and/or Google price tier** `$$$` or `$$$$`.
- **Not** city-name-based for v1 — operationalized via zip + price tier.

### Business filters (all required)

| Filter | Rule |
|--------|------|
| **Entity type** | Restaurant, café, bakery, bar, food truck with fixed location — **infer from categories**; start broad within food service |
| **Locations** | **Exactly one** — solo shop; **exclude** any brand with 2+ locations |
| **Official website** | **No registered domain / no real company website** with menu, hours, etc. |
| **Instagram-only** | **Allowed and preferred** — counts as **no official website**; IG is **source material** for vibe + photos |
| **Aggregator menus** | Uber Eats, DoorDash, Grubhub menus **do not** disqualify — they are **research sources**, not “their website” |
| **Email** | **Must have** a contact email on Google Business, Yelp, or other listing — **no email = skip** |
| **Language** | **English** outreach only in v1 |
| **Chain exclusion** | Block known chains; rule-based: max 1 location; optional denylist (McDonald’s, Subway, etc.) |

### “Nice areas / owners with money” (heuristic)

Brooks’s intent: target businesses likely to afford **$200/month**.

Operational proxies (v1):

- Top-decile **NY zip codes** by household income.
- **$$$ / $$$$** on Yelp/Google.
- Optional future signals: review count sweet spot, years in business, “family owned” in description (LLM extract — not v1 blocker).

**Not in v1:** Age of owner inference (too unreliable); manual review queue for borderline leads optional in P1.

### Volume (v1)

- **Target queue:** ~**100** leads with valid emails.
- **Send:** After Brooks approves first batch (may send all 100 or subset — configurable at approval time).
- **Later:** Automated daily send cap (e.g. 10/day) once quality trusted.

### Data sources for discovery (candidates)

| Source | Use |
|--------|-----|
| **Google Places API** | Find food businesses by zip + category; website field empty/null; price level |
| **Yelp Fusion API** | Price tier, email if exposed, single location |
| **Manual enrichment** | Verify no domain via HTTP check / DNS lookup on business name |

**Implementation note:** “No website” must be verified — Places often returns empty `website` for IG-only businesses; also check for `instagram.com` only links vs real domains.

### Disqualification log

Store reason for every skipped candidate: `chain`, `multi_location`, `has_domain`, `no_email`, `wrong_state`, `price_tier_low`, etc. — visible on Iris board for transparency.

---

## 6. Email & outreach policy

### Gmail account

- **New dedicated Gmail** for Iris (e.g. `iris.herald@...` or Brooks-chosen address).
- **From domain:** `@gmail.com` for v1 (no custom domain yet).
- **OAuth2** for send + read (Google Gmail API) — store refresh token on server only.

### Autonomy levels

| Phase | Behavior |
|-------|----------|
| **v1 (launch)** | Iris **drafts**; Brooks **approves first batch** before any send |
| **Calibration** | Brooks provides **2–3 example emails** — stored as golden templates + few-shot for LLM |
| **v2+** | **Fully automatic** cold send when draft quality scores match approved examples (human-defined gate) |

### Cold email content requirements

- **Complimentary offer:** Brooks will build something for free, send a link, no obligation.
- **Personal tone:** Short, human, specific to business name/neighborhood where possible.
- **Not obviously automated:** No “this email was sent by AI”; no bulk footer; **no unsubscribe line in v1** (see §21).
- **Variable insertion:** Business name, cuisine hint, neighborhood, one specific compliment from listing/reviews (LLM-assisted but fact-checked).

### First batch workflow

1. Iris queues ~100 leads → drafts 100 emails (or drafts on approval screen per lead).
2. Brooks reviews in **Iris Command Board** — edit individual emails or batch approve.
3. On approve → Iris sends via Gmail API (rate-limited — see §20).
4. Each send creates **thread record** linked to `lead_id`.

### Send rate (v1)

- Start with **100 total**, not necessarily same day — consider spreading to protect Gmail reputation (open decision: all at once vs 20/day — see §19).

### What Brooks must provide before P2

- **2–3 example cold emails** (paste into Appendix C / config) — **BLOCKER for outreach phase**.

---

## 7. Reply handling, escalation & notifications

### Trigger: any inbound reply to cold open

When Iris Gmail receives a reply to a tracked cold-send thread:

1. **Log** full message + metadata in DB.
2. **Set thread state** → `replied` / `awaiting_brooks`.
3. **Immediate in-game notification:** `new_reply` — “New reply from [Business Name]” + link to thread view.
4. **Brooks handles manually** in Gmail for v1 (Iris does not auto-respond except day-4 rule below).

### “Brooks hasn’t replied” definition

**No outbound email from Brooks’s Gmail address on that thread** since the owner’s inbound message.

- Track Gmail `From` on outbound messages in thread via API sync.
- If Brooks replies from a **different** address, system may not detect — document in QA; optional manual “mark handled” in UI.

### Escalation schedule (owner replied, Brooks silent)

| Day since owner’s reply | Action |
|-------------------------|--------|
| **0** | Immediate `new_reply` notification |
| **1** | Reminder: `brooks_nudge_day_1` — “Still waiting on you — [Business]” |
| **2** | Reminder: `brooks_nudge_day_2` |
| **3** | Reminder: `brooks_nudge_day_3` |
| **4** | **Iris sends reply automatically** — **no approval required** |
| **After day 4 send** | Notification: `iris_auto_replied` — “Iris replied for you — [Business]” + summary of what was sent |

**Day 4 auto-reply content:**

- LLM-generated from full thread context + Brooks’s example-email voice + business facts from DB.
- Must **not** promise payment terms Brooks hasn’t approved unless in template library.
- Log outbound as `sent_by: iris`, `trigger: day4_escalation`.

**Cron:** Daily job (server-side, e.g. 9am ET) evaluates all `awaiting_brooks` threads.

### Purchase intent classification (every inbound on tracked threads)

Run on **every new inbound message** on any Iris-tracked thread — **including deep threads** where Brooks has been replying manually for weeks.

| Tier | Notification type | Example owner language |
|------|-------------------|------------------------|
| **Soft interest** | `soft_interest` | “Looks nice”, “maybe”, “what’s included?”, “can we talk?”, “send more info” |
| **Strong intent** | `strong_intent` / `ready_to_close` | “Let’s do it”, “how do I pay”, “$200 is fine”, “ready to go live”, “send invoice” |

**Implementation:** LLM classifier with structured JSON output + keyword fallback; store `intent_tier` + `confidence` + `evidence_quote` on message row.

**UI priority:** Strong intent = high-priority banner; soft = lower priority but visible on board.

**Brooks action:** Manual payment / close — Iris does not charge cards in v1.

---

## 8. Research, photos & data merging

### Sources (check all — no single priority)

| Source | Data to extract |
|--------|-----------------|
| **Google Business Profile** | Name, address, hours, phone, category, reviews text, photos, price level |
| **Yelp** | Reviews, photos, price tier, hours, menu hints |
| **Uber Eats / DoorDash / Grubhub** | Menu items, prices, descriptions, food photos |
| **Instagram** | Aesthetic vibe, captions, hashtags, food photos, brand colors (if scrape feasible) |

### Conflict resolution

- If two sources disagree (hours, menu item price, etc.): prefer **most recently updated** source when timestamps available.
- If no timestamps: priority fallback order TBD in implementation — log conflict in `research_conflicts` table for manual review.
- **Never invent** menu items, prices, or review text — only use extracted data; gaps allowed.

### Photos

- **Prefer real** listing and Instagram photos.
- **Scrape Instagram** if technically and legally feasible (see §20 — ToS risk).
- **If no photos exist:** **still proceed** with build (v1) — text-forward site; flag lead `photos_missing: true` on board.
- **Future option:** Skip build until photos found, or use generic cuisine stock (Brooks deferred decision).

### Reviews

- Use **real review text** (with attribution “Google review” / “Yelp review” as appropriate).
- Do not fabricate testimonials.

### Menu

- Real items and prices from aggregators/listings.
- If partial menu only, site shows partial — do not fill gaps with AI dishes.

### Research output artifact

Structured JSON per lead:

```typescript
interface BusinessResearchPack {
  leadId: string;
  mergedAt: string;
  identity: { name, address, phone, cuisine[], neighborhood };
  hours: { source, value, fetchedAt }[];
  menu: { items: MenuItem[]; sources: string[] };
  reviews: { text, author, source, rating, date }[];
  photos: { url, source, caption? }[];
  social: { instagramUrl?, aestheticNotes? };
  conflicts: { field, values, resolution }[];
  brandInference?: BrandBrief; // §9
}
```

---

## 9. Brand inference & Lovable prompt craft

### Core requirement (Brooks)

> Cannot paste Google/Yelp text straight into Lovable. Must **infer aesthetic choices and brand identity** and produce a **very detailed, bespoke super-prompt** so each site feels unique — not copy-paste templates.

### Brand inference step (LLM)

Input: `BusinessResearchPack` + optional Instagram visual notes.

Output: `BrandBrief`:

```typescript
interface BrandBrief {
  vibeKeywords: string[];           // e.g. "cozy", "family-run", "red-sauce classic"
  colorPalette: { primary, secondary, accent, rationale };
  typographyStyle: string;          // e.g. "warm serif headlines, clean sans body"
  photographyDirection: string;     // how to use provided photos
  voiceTone: string;                // for microcopy
  layoutConcept: string;            // hero, menu-first, story-led, etc.
  avoidList: string[];              // clichés to skip for this brand
  competitorDifferentiation: string;
}
```

### Lovable prompt structure (per business — not one global template)

Sections in mega-prompt:

1. **Project overview** — single-location NY restaurant, goal of site.
2. **Brand brief** — full `BrandBrief` narrative.
3. **Factual content block** — menu, hours, address, phone (verbatim from research pack).
4. **Reviews block** — real quotes with source labels.
5. **Photo instructions** — URLs or upload references; which photo for hero, gallery rules.
6. **Pages & sections** — Home, Menu, About, Contact, Reviews; mobile-first.
7. **Technical constraints** — Lovable subdomain, no lorem ipsum, no fake dishes.
8. **Negative constraints** — “Do not use generic Italian restaurant stock imagery if photos provided.”

**Quality gate:** Second LLM pass — “does this prompt reference only facts in the research pack?” before Lovable call.

### Anti-template rule

- Store `prompt_hash` / embedding distance vs previous prompts — flag if two prompts too similar for different cuisines (optional QA).

---

## 10. Website build & delivery

### Lovable

- Brooks has used **Lovable UI** but **not API** — **API validation is a phase-0 spike** (blocker for P4).
- **Preview hosting:** Lovable **subdomain** is acceptable (e.g. `project.lovable.app`).
- Track **project ID**, **preview URL**, **build cost** per lead.

### Build trigger (phasing)

| Phase | Who triggers build |
|-------|-------------------|
| v1 inbox | Brooks manually marks “start build” on board (or strong intent auto-queues — open decision) |
| v2+ | Positive reply classification auto-starts research + build |

### Delivery email (after preview ready)

- Personal follow-up from Iris Gmail: “I put together a preview — [link]. No obligation; tell me what you think.”
- Log send; thread state → `preview_sent`.

### Brooks notification

- `preview_sent` notification with link + cost summary.

---

## 11. Revision loop (future)

**Brooks v1:** Handles most email interaction manually after first reply; revision loop **not required for launch** but architected for.

### Future automated flow

1. Owner emails change requests (“add lunch hours”, “fix typo in pasta”, “more photos”).
2. Iris parses email → structured change list (LLM).
3. Iris converts to **detailed Lovable delta-prompt** (not raw owner text).
4. Lovable API update → new preview URL.
5. Iris sends: “Made the changes — [link].”
6. Track revision count + incremental Lovable cost.

### Open decisions

- Max revision rounds before escalating to Brooks.
- Whether revisions require Brooks approval in v2.

---

## 12. Payment & closing

### v1 policy

- **Brooks collects payment manually** (Venmo, invoice, Stripe link in personal email — outside Iris automation).
- Iris **never** processes cards in v1.

### Iris responsibilities at close

- Emit **`strong_intent` / `ready_to_close`** notification.
- Show thread + preview link + suggested $200/mo talking points on board.
- Brooks marks **`closed_won`** in UI → treasury records **$200/mo** recurring (manual entry or subscription start date).

### Payment messaging (draft — for Brooks to refine)

- Building fee **waived**.
- **$200/month** for hosting, maintenance, updates (exact scope TBD in contract/template).

---

## 13. Game integration & UI

### World presence

- **Iris walks the map** like Tyche/Apollo (`Opp` entity + wander).
- **Temple of Iris** on overworld — enter with `E`, opens command board.
- Add to `opps` array in `agentStates.ts`; pantheon attendees when ready.

### Iris Command Board (primary UI)

Reference: `TycheTradingFloor.tsx` pattern — full overlay, polled/streaming status.

**Must show entire pipeline including emails:**

| Panel | Content |
|-------|---------|
| **Lead funnel** | Counts by stage: discovered → sent → replied → building → preview → closed |
| **Lead table** | Sortable/filterable rows: business, zip, tier, stage, last activity |
| **Email queue** | Draft cold emails awaiting approval (v1) |
| **Thread viewer** | Synced Gmail thread snippets (read-only or link to Gmail) |
| **Notifications feed** | All Iris notification types (Appendix A) |
| **Build jobs** | Lovable status, preview URL, prompt preview (collapsed) |
| **Treasury strip** | Cost per lead, total spend, revenue closed, margin |
| **Actions** | Approve batch, mark closed won/lost, pause Iris, kill switch |

### In-game notifications

- Reuse/extend notification system used for Tyche/approvals (integrate with Zeus HQ if exists).
- Types in Appendix A; strong intent = high priority.

### Zeus integration

- Zeus dialog can query Iris status (“How many replies waiting?”).
- Optional Zeus tool: `get_iris_pipeline_summary`.

---

## 14. Treasury, costs & profit tracking

### Business unit ID

- `businessId: "iris-web"` in ledger (mirror `tyche-arb` pattern).

### Costs to track per lead

| Cost type | Source |
|-----------|--------|
| LLM tokens | Brand prompt, email drafts, classifiers, day-4 replies |
| Google Places / Yelp API | Discovery + research |
| Lovable API | Per build + revisions |
| Gmail API | Negligible direct cost |
| Scraping infra | If proxy/scraper used |

### Revenue

- **$200/month** per `closed_won` lead (manual subscription start date).
- MRR rollup on Iris board + Zeus portfolio view.

### Profit view

```
profit = sum(MRR from active clients) - sum(all costs including amortized API)
```

Per-lead CAC: total outreach cost / closed deals.

---

## 15. Zeus oversight

- **Internal database** of all leads, threads, messages, builds — Zeus-readable summary API.
- Brooks can ask Zeus: pipeline health, leads waiting on Brooks, strong intent count.
- **Kill switch:** Global pause on Iris sends/builds (mirror Tyche `setTychePaused` pattern) — `setIrisPaused`.
- Day-4 auto-replies still respect kill switch (if paused, queue but don’t send — or escalate to Brooks only — **open decision**).

---

## 16. Technical architecture

### Server placement

- **Long-running jobs required:** Gmail watch/poll, daily nudge cron, discovery batch, Lovable builds.
- **Deploy on Hetzner VPS** (Brooks’s CPX11 Ashburn plan) — same pattern as Tyche continuous loop.
- **Vercel:** Client UI only; `VITE_AGENT_API` → Hetzner agent server.
- **Do not** run Iris automation on Vercel serverless alone.

### New server modules (proposed paths)

```
apps/server/src/iris/
  index.ts                 # register routes, start jobs
  config.ts                # env vars, NY zip list path
  discovery/
    nyZips.ts                # affluent zip loader
    placesScanner.ts         # Google Places
    yelpScanner.ts           # Yelp Fusion
    domainChecker.ts         # no official website verification
    leadQueue.ts
  gmail/
    oauth.ts                 # Google OAuth flow
    sync.ts                  # poll or push inbox
    send.ts
    threadTracker.ts
  outreach/
    draftColdEmail.ts        # LLM + Brooks examples
    approvalQueue.ts
  inbox/
    classifyIntent.ts        # soft vs strong
    escalation.ts            # day 1-3 nudge, day 4 auto-reply
  research/
    aggregator.ts
    instagram.ts             # optional scraper
    merge.ts
  prompt/
    brandInference.ts
    lovablePromptBuilder.ts
  lovable/
    client.ts                # API spike + wrapper
    projects.ts
  pipeline/
    stateMachine.ts
    notifications.ts
  storage/
    schema.ts
    repositories.ts
  routes.ts                  # REST for Iris board
  irisLoop.ts                # cron scheduler (like tycheLoop)
```

### Client modules (proposed)

```
apps/client/src/ui/iris/
  IrisCommandBoard.tsx
  IrisLeadTable.tsx
  IrisEmailQueue.tsx
  IrisThreadPanel.tsx
  IrisNotificationFeed.tsx
  IrisTreasuryStrip.tsx
apps/client/src/game/world/
  agentStates.ts             # add Iris opp
  interiors.ts               # temple-iris
```

### API routes (draft)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/iris/status` | Pipeline summary for board |
| GET | `/iris/leads` | Paginated leads |
| GET | `/iris/leads/:id` | Lead detail + research pack |
| GET | `/iris/threads/:id` | Thread messages |
| POST | `/iris/leads/discover` | Trigger discovery job (NY batch) |
| POST | `/iris/outreach/approve` | Approve batch send |
| PATCH | `/iris/leads/:id/stage` | Manual stage override |
| POST | `/iris/pause` | Pause automation |
| GET | `/iris/notifications` | Recent alerts |
| POST | `/iris/gmail/connect` | OAuth start (admin) |

### External integrations

| Service | Purpose | Auth |
|---------|---------|------|
| **Gmail API** | Send/read | OAuth2 refresh token |
| **Google Places** | Discovery + research | API key |
| **Yelp Fusion** | Discovery + research | API key |
| **Anthropic / LLM** | Drafts, brand, classify | Existing Olympus LLM adapter |
| **Lovable API** | Site build | TBD API key |
| **Instagram** | Photos/aesthetic | Unofficial scrape — high risk |

### Gmail sync strategy

- **v1:** Poll inbox every N minutes (simple; Hetzner cron).
- **v2:** Gmail `watch` + Pub/Sub push (more complex, faster).
- Store **historyId** / message IDs for idempotency.

---

## 17. Data model (draft)

### `iris_leads`

| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PK | |
| business_name | TEXT | |
| place_id | TEXT | Google |
| yelp_id | TEXT | nullable |
| email | TEXT | |
| phone | TEXT | |
| address | TEXT | |
| zip | TEXT | NY zip |
| price_tier | TEXT | $$$ / $$$$ |
| stage | TEXT | enum §4 |
| instagram_url | TEXT | nullable |
| has_domain | BOOLEAN | false |
| discovered_at | TEXT ISO | |
| research_pack_json | TEXT | nullable |
| lovable_project_id | TEXT | nullable |
| preview_url | TEXT | nullable |
| intent_tier | TEXT | soft / strong / null |
| closed_at | TEXT | nullable |
| notes | TEXT | Brooks manual |

### `iris_emails`

| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PK | |
| lead_id | FK | |
| gmail_message_id | TEXT | unique |
| thread_id | TEXT | |
| direction | inbound / outbound | |
| sent_by | brooks / iris / system | |
| subject | TEXT | |
| body_text | TEXT | |
| received_at | TEXT | |
| intent_tier | TEXT | nullable |
| intent_confidence | REAL | nullable |
| intent_evidence | TEXT | nullable |

### `iris_outreach_drafts`

| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PK | |
| lead_id | FK | |
| subject | TEXT | |
| body | TEXT | |
| status | pending_approval / approved / sent / rejected | |
| approved_at | TEXT | |
| sent_at | TEXT | |

### `iris_escalations`

| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PK | |
| lead_id | FK | |
| owner_replied_at | TEXT | |
| nudge_day | 1 / 2 / 3 / 4 | |
| nudge_sent_at | TEXT | |
| iris_auto_replied_at | TEXT | nullable |

### `iris_notifications`

| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PK | |
| type | TEXT | Appendix A |
| lead_id | FK | |
| payload_json | TEXT | |
| read | BOOLEAN | |
| created_at | TEXT | |

### `iris_costs`

| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PK | |
| lead_id | FK nullable | |
| category | lovable / llm / places / yelp | |
| amount_usd | REAL | |
| created_at | TEXT | |

---

## 18. Implementation phases

**Do not start build until prerequisites in §19 are met where marked BLOCKER.**

### Phase 0 — Prerequisites & spikes (1–2 weeks)

- [ ] Confirm **Lovable API** exists, pricing, auth, preview URL flow — **BLOCKER for builds**
- [ ] Brooks provides **2–3 example cold emails** — **BLOCKER for outreach**
- [ ] Obtain **Google Places** + **Yelp** API keys
- [ ] Create **Iris Gmail** + complete OAuth app verification if needed
- [ ] Source **NY top-income zip list** (document provenance)
- [ ] Hetzner deployed with agent server (see Tyche/Hetzner notes)

### Phase 1 — Iris shell & data layer (P0)

- [ ] Add Iris to `agentStates.ts`, map spawn, temple placeholder interior
- [ ] SQLite schema + repositories
- [ ] `GET /iris/status` stub
- [ ] Iris Command Board skeleton UI (empty tables)
- [ ] `setIrisPaused` kill switch

### Phase 2 — Lead discovery (P1)

- [ ] Load NY affluent zips
- [ ] Google Places scan + filters (solo, $$$+, NY, food categories)
- [ ] Domain check (no official site; IG ok)
- [ ] Email extraction; skip if missing
- [ ] Yelp enrichment where Places thin
- [ ] Queue ~100 leads; disqualification reasons logged
- [ ] Board: lead table with stage `discovered`

### Phase 3 — Gmail & approved outreach (P2)

- [ ] Gmail OAuth connect flow (admin)
- [ ] Store Brooks example emails as templates
- [ ] Draft cold email per lead (LLM)
- [ ] Approval UI batch → send
- [ ] Thread tracking on send
- [ ] Rate-limited send queue

### Phase 4 — Inbox watch & notifications (P2.5)

- [ ] Inbox poll sync
- [ ] `new_reply` immediate notification
- [ ] Intent classifier: soft vs strong on every inbound
- [ ] `soft_interest` + `strong_intent` notifications
- [ ] Daily cron: Brooks nudge days 1–3
- [ ] Day 4 auto-reply + `iris_auto_replied` notification
- [ ] Thread viewer in UI

### Phase 5 — Research aggregator (P3)

- [ ] Multi-source fetch per lead
- [ ] Merge + conflict resolution (recency wins)
- [ ] Instagram scrape spike (go/no-go)
- [ ] `BusinessResearchPack` JSON stored
- [ ] Manual “Start research” button on board

### Phase 6 — Brand inference & Lovable (P4)

- [ ] `BrandBrief` LLM step
- [ ] Bespoke mega-prompt builder + fact-check pass
- [ ] Lovable API create project
- [ ] Store preview URL; cost logging
- [ ] Preview delivery email draft (Brooks approve optional in v2)

### Phase 7 — Treasury & Zeus (P6)

- [ ] Per-lead cost rollup
- [ ] MRR manual entry on closed_won
- [ ] Zeus summary tool
- [ ] Portfolio dashboard hook

### Phase 8 — Revision loop & automation (P5 + v2)

- [ ] Auto-build on positive reply (optional)
- [ ] Revision email → Lovable delta
- [ ] Fully automatic cold send when draft QA passes
- [ ] Custom domain + Stripe ($200/mo) — future

---

## 19. Open decisions & prerequisites

### BLOCKERS (must resolve before respective phase)

| Item | Owner | Status |
|------|-------|--------|
| Example cold emails (2–3) | Brooks | **Not provided yet** |
| Lovable API access & docs | Brooks + dev spike | **Unknown** |
| Iris Gmail account created | Brooks | TBD |
| Google Cloud project + Gmail OAuth consent | Dev | TBD |
| NY affluent zip dataset | Dev | TBD |

### Open product decisions

| # | Question | Options / notes |
|---|----------|-----------------|
| 1 | Send all 100 emails same day or spread (e.g. 20/day)? | Deliverability vs speed |
| 2 | When to auto-start Lovable build? | Manual button vs strong intent vs positive reply keywords |
| 3 | Day 4 auto-reply if Iris paused? | Queue vs skip vs notify only |
| 4 | Brooks replies from non-Gmail address? | Manual “handled” button |
| 5 | Include businesses with Facebook-only page? | Brooks said IG ok; FB TBD |
| 6 | Food trucks without fixed address? | TBD |
| 7 | Max concurrent Lovable builds | Cost cap |
| 8 | Revision loop approval | Auto vs Brooks approve each |
| 9 | Custom sending domain | Deferred from gmail.com |
| 10 | Stripe automation for $200/mo | Deferred |

### Prerequisites from Brooks

1. Paste example emails into Appendix C (or `apps/server/secrets/iris-examples/` gitignored).
2. Confirm Lovable plan supports API.
3. Pick Iris Gmail address name (professional, personal).

---

## 20. Roadblocks, risks & mitigations

### Lovable API unknown

**Risk:** No public API or limited vs UI-only.  
**Mitigation:** Phase 0 spike; fallback options: Playwright automation (fragile), manual build step with Iris doing everything up to prompt (Brooks clicks Lovable), or alternate builder API (v0.dev, etc.).

### Gmail deliverability (@gmail.com, 100 cold sends)

**Risk:** Spam folder, account flagging.  
**Mitigation:** Spread sends; warm up account; personalize; eventually move to custom domain + SPF/DKIM; keep volume low in v1.

### No unsubscribe line (CAN-SPAM)

**Risk:** US FTC CAN-SPAM requires opt-out for commercial email; penalties + spam reports.  
**Mitigation:** v1 volume low; add compliance mode before scale; consult legal if scaling; document in §21.

### Instagram / aggregator scraping ToS

**Risk:** Meta ToS prohibits unauthorized scraping; Uber Eats/DoorDash similarly.  
**Mitigation:** Prefer official APIs where exist; use Google/Yelp licensed photos; manual photo upload fallback; legal review before production scale.

### Photo copyright

**Risk:** Using owner’s Google photos commercially in built site may need implicit license.  
**Mitigation:** Preview is complimentary; terms at close; use owner-provided photos when possible.

### “Brooks hasn’t replied” detection

**Risk:** Brooks replies in Gmail but from phone alias not tracked.  
**Mitigation:** Sync all outbound from authenticated Gmail; manual “I handled this” in UI.

### LLM hallucination in prompts

**Risk:** Fake menu items in Lovable prompt.  
**Mitigation:** Fact-check pass; structured research pack as only allowed facts; validation regex for menu items vs source JSON.

### Cost runaway (Lovable + LLM)

**Risk:** 100 builds × API cost before any close.  
**Mitigation:** Manual build trigger in v1; daily spend cap; Zeus alert on burn rate.

### Single Gmail compromise

**Risk:** OAuth token leak.  
**Mitigation:** Secrets on Hetzner only; gitignore; rotate token; minimal scopes.

### Iris day-4 auto-reply quality

**Risk:** Bad send while Brooks on vacation.  
**Mitigation:** Conservative templates; no pricing promises without template; log full body; Brooks can follow up manually.

---

## 21. Legal & compliance notes

**Not legal advice — flag for Brooks / counsel before scaling.**

| Topic | Note |
|-------|------|
| **CAN-SPAM (US)** | Commercial email generally requires identification, physical address, and **opt-out mechanism**. v1 intentionally omits unsubscribe for personal tone — **higher risk at scale**. |
| **Cold email to businesses** | Brooks comfortable for v1; some states/industries have additional rules. |
| **GDPR** | NY targets US businesses — lower EU exposure. |
| **Scraping** | Google Places/Yelp ToS allow API use within terms; scraping IG/aggregators may violate ToS. |
| **Misrepresentation** | Do not claim to be automated system if implying human-only service — balance with honest business practice. |
| **$200/mo service** | Need terms of service / scope of hosting & updates at close (future doc). |

**Recommendation before scaling past ~100 emails:** Add physical address footer, opt-out line, and custom domain — “compliance mode” toggle in Iris settings.

---

## 22. Testing & manual QA

### Discovery QA

- [ ] Sample 10 known NY solo restaurants — verify include/exclude correctly
- [ ] Verify IG-only with no domain → included
- [ ] Verify Uber Eats menu but no site → included
- [ ] Chain with 50 locations → excluded
- [ ] No email on listing → excluded

### Email QA

- [ ] Draft matches Brooks example tone (Blind A/B with Brooks)
- [ ] Approve batch → only approved sends
- [ ] Thread tracked in DB

### Escalation QA

- [ ] Simulate owner reply → immediate notification
- [ ] No Brooks outbound → nudges day 1, 2, 3
- [ ] Day 4 → Iris sends + notification
- [ ] Brooks outbound → nudges stop

### Intent QA

- [ ] Soft phrase → soft notification only
- [ ] Strong phrase → strong notification
- [ ] Deep thread inbound → still classifies

### Build QA (when Lovable live)

- [ ] Research pack has no invented menu items in prompt
- [ ] Preview URL loads; photos real
- [ ] Cost logged

### Kill switch QA

- [ ] Pause Iris → no sends, no day-4 auto-reply (per final decision)

---

## Appendix A — Notification catalog

| Type | Priority | Trigger |
|------|----------|---------|
| `new_reply` | High | Any inbound reply to cold open |
| `brooks_nudge_day_1` | Medium | No Brooks Gmail outbound, day 1 |
| `brooks_nudge_day_2` | Medium | Day 2 |
| `brooks_nudge_day_3` | Medium | Day 3 |
| `iris_auto_replied` | High | Iris sent day-4 escalation reply |
| `soft_interest` | Low–medium | Classifier soft tier on any inbound |
| `strong_intent` | **Critical** | Classifier strong tier — ready to close |
| `preview_ready` | High | Lovable preview URL available |
| `preview_sent` | Info | Delivery email sent |
| `build_failed` | High | Lovable or research error |
| `cost_cap_warning` | High | Spend threshold |
| `iris_paused` | Info | Kill switch |

---

## Appendix B — Thread state machine

```mermaid
stateDiagram-v2
  [*] --> cold_sent
  cold_sent --> replied: owner_inbound
  replied --> awaiting_brooks: notify_brooks
  awaiting_brooks --> awaiting_brooks: nudge_day_1_2_3
  awaiting_brooks --> brooks_replied: brooks_gmail_outbound
  awaiting_brooks --> iris_replied: day_4_auto
  brooks_replied --> awaiting_brooks: owner_inbound_again
  iris_replied --> awaiting_brooks: owner_inbound_again
  replied --> soft_interest: classify_soft
  replied --> strong_intent: classify_strong
  strong_intent --> ready_to_close: notify
  ready_to_close --> closed_won: brooks_marks_paid
  ready_to_close --> closed_lost: brooks_marks_lost
```

**Note:** `soft_interest` and `strong_intent` are **flags** that can attach while in `awaiting_brooks`, `brooks_replied`, etc.

---

## Appendix C — Example email slot

**Brooks: paste your 2–3 example cold emails below when ready.** Iris LLM calibration will use these as the gold standard.

### Example 1

```
[PASTE HERE]
```

### Example 2

```
[PASTE HERE]
```

### Example 3 (optional)

```
[PASTE HERE]
```

### Notes on tone (from Brooks)

- Complimentary, no pressure
- Personal, not bulk
- Offer: build something, send link, they decide
- No mention of automation or unsubscribe (v1)

---

## Related Olympus docs

- [docs/vision/olympus-opp-ui.md](../vision/olympus-opp-ui.md) — game interaction model
- [docs/tyche/RULES.md](../tyche/RULES.md) — reference for operative business-unit docs style
- [docs/CLAUDE_CODE_HANDOFF.md](../CLAUDE_CODE_HANDOFF.md) — server env patterns
- Hetzner deployment — see conversation notes; agent server on VPS, Vercel `VITE_AGENT_API` points to HTTPS origin

---

*End of Iris Implementation Plan.*
