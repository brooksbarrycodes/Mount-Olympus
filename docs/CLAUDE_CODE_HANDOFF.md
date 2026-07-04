# Mount Olympus — Claude Code Handoff

Self-contained state-of-the-union for continuing work in Claude Code without re-explaining context. **No secrets in this file** — only variable names, paths, and setup instructions.

---

## 1. Executive summary

**Mount Olympus** is a gamified 2D command center for AI “Opps” (agents themed as Greek gods). It should feel like a real game (Stardew Valley / Terraria), not a SaaS dashboard. You walk an avatar around a map, press `E` to interact, and open centered overlays for chat, trading, missions, and HQ tools.

**Brooks** is the player and product owner. In-product copy addresses him as **Brooks**. **Zeus** is the professional COO / right-hand man — business tone first, light mythic flavor only when it does not matter.

**Current priority areas:**

1. **Tyche** — cross-venue binary arb desk (Kalshi demo + ProphetX sandbox); preflight, session loop, and venue mappers were recently fixed.
2. **Zeus** — live Anthropic agent, persistent chat sessions, ElevenLabs voice.

**Monorepo layout:**

| Path | Stack | Role |
|------|-------|------|
| [`apps/client`](../apps/client) | Phaser 3 + React + Vite | Game world, HUD, overlays |
| [`apps/server`](../apps/server) | Fastify + SQLite | Agent APIs, Tyche loop, treasury |
| [`docs`](.) | Markdown | Vision, progress log, Tyche rules |

**Authoritative docs:** [progress.md](progress.md) (build history), [tyche/RULES.md](tyche/RULES.md) (Tyche operating rules — wins over chat).

---

## 2. How to run locally

```powershell
cd "c:\Users\brook\Mount Olympus\Mount-Olympus"
npm install
npm run dev
```

| Service | URL |
|---------|-----|
| Client (Vite) | http://localhost:5173 |
| Server (Fastify) | http://localhost:8787 |

**Health check (PowerShell):**

```powershell
Invoke-RestMethod http://localhost:8787/health
```

> PowerShell’s `curl` alias is **not** real curl — use `Invoke-RestMethod` or `curl.exe`.

**Server only:**

```powershell
npm run dev:server
```

**Environment file:** copy [`apps/server/.env.example`](../apps/server/.env.example) to `apps/server/.env` and fill in keys. **Restart the server after any `.env` change.**

**Point client at a remote server (optional):** set `VITE_AGENT_API` in the client env (defaults to `http://localhost:8787`).

---

## 3. Architecture cheat sheet

```mermaid
flowchart LR
  subgraph client [apps/client]
    Phaser[Phaser scenes]
    React[React overlays HUD dialogs]
    Bridge[EventBridge game:* ui:*]
  end
  subgraph server [apps/server]
    Routes[Fastify routes]
    Agents[Zeus Oracle agents]
    Tyche[tyche loop session executor]
    DB[(SQLite)]
  end
  Phaser --> Bridge
  React --> Bridge
  React -->|agentApi fetch| Routes
  Routes --> Agents
  Routes --> Tyche
  Agents --> DB
  Tyche --> DB
```

| Layer | Path | Notes |
|-------|------|-------|
| EventBridge | [`apps/client/src/game/EventBridge.ts`](../apps/client/src/game/EventBridge.ts) | Phaser emits `game:*`; React emits `ui:*` |
| Agent API client | [`apps/client/src/net/agentApi.ts`](../apps/client/src/net/agentApi.ts) | Base URL from `VITE_AGENT_API` or `localhost:8787` |
| Server config | [`apps/server/src/config.ts`](../apps/server/src/config.ts) | All env parsing and venue helpers |
| Progress log | [progress.md](progress.md) | Append-only task history |

**Deployment note:** The React client *can* be hosted on static hosting (e.g. Vercel). The **Tyche scan loop and order execution must run on a persistent Node process** (local dev, Railway, Fly.io, VPS) — not Vercel serverless. There is **no code gate** tying the Start Session button to Vercel (confirmed: zero `vercel`/`VERCEL` references in repo).

---

## 4. Environment variables (names only)

All names below match [`apps/server/.env.example`](../apps/server/.env.example) and [`apps/server/src/config.ts`](../apps/server/src/config.ts).

### Server core

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | `8787` | HTTP port |
| `ADAPTER_MODE` | `mock` | `mock` = offline canned replies; `real` = live LLM when key present |

### Brains (Zeus / Oracle / Apollo reasoning)

| Variable | Notes |
|----------|-------|
| `ANTHROPIC_API_KEY` | Required for live Zeus when `ADAPTER_MODE=real` |
| `LLM_MODEL_FAST` | Default `claude-haiku-4-5` |
| `LLM_MODEL_BALANCED` | Default `claude-sonnet-4-6` |
| `LLM_MODEL_DEEP` | Default `claude-opus-4-8` |
| `LLM_MONTHLY_BUDGET_USD` | Hard spend cap (default `20`) |

### Zeus voice (independent of `ADAPTER_MODE`)

| Variable | Notes |
|----------|-------|
| `ELEVENLABS_API_KEY` | Enables live TTS |
| `ZEUS_VOICE_ID` | Default `ljo9gAlSqKOvF6D8sOsX` |
| `ORACLE_VOICE_ID` | Default `HH3kybY6uEJ2ebSa9Vy3` |
| `ELEVENLABS_MODEL` | Default `eleven_flash_v2_5` |
| `ELEVENLABS_SPEED` | Default `1.12` |

Starter ElevenLabs plan (~$6/mo) is enough for private use. Voice Library voices need a paid tier for API access.

### Treasury

| Variable | Default |
|----------|---------|
| `CURSOR_SUBSCRIPTION_USD` | `20` |
| `ELEVENLABS_SUBSCRIPTION_USD` | `5` |
| `TREASURY_DRACHMA_USD_RATIO` | `1` |

### Linear HQ (optional)

| Variable | Purpose |
|----------|---------|
| `LINEAR_API_KEY` | GraphQL adapter |
| `LINEAR_DEFAULT_TEAM_ID` | Default team for tasks |

### Tyche

| Variable | Default | Purpose |
|----------|---------|---------|
| `TYCHE_AUTO_SCAN` | `false` | Background scan on boot |
| `PROPHETX_ENABLED` | `false` | Must be `true` for preflight/session |
| `TYCHE_MODE` | `observe` | `observe` \| `paper` \| `sandbox` \| `live` (live blocked in code) |
| `TYCHE_STRATEGY` | `static_only` | `live_only` \| `static_only` \| `combined` |
| `TYCHE_AUTO_EXECUTION` | `true` | Auto-exec when risk passes — **no per-trade approval** |
| `TYCHE_MAX_TRADE_USD` | `5` | Per-trade cap |
| `TYCHE_MAX_DAILY_NOTIONAL_USD` | `50` | Daily notional cap |
| `TYCHE_MIN_WORST_CASE_PROFIT_USD` | `0.25` | Min profit after worst-case math |
| `TYCHE_MIN_WORST_CASE_ROI` | `0.01` | Min ROI |
| `TYCHE_MAX_SLIPPAGE` | `0.005` | Slippage buffer |
| `TYCHE_MAX_ORDERBOOK_AGE_MS` | `1000` | Stale book rejection |
| `TYCHE_MAX_LEG_DELAY_MS` | `500` | Leg timing |
| `TYCHE_SCAN_INTERVAL_MS` | `12000` | Loop interval |
| `TYCHE_SESSION_MAX_DURATION_MS` | `18000000` | 5-hour session cap |
| `TYCHE_SESSION_MAX_ORDERS` | `50` | Orders per session |
| `TYCHE_SESSION_MAX_NOTIONAL_USD` | `500` | Notional per session |

### Kalshi

| Variable | Notes |
|----------|-------|
| `KALSHI_ENV` | `demo` (sandbox) or `production` |
| `KALSHI_API_KEY` | **Key ID (UUID)** from Kalshi profile — **NOT** the PEM |
| `KALSHI_PRIVATE_KEY_PATH` | Recommended: `secrets/kalshi-demo.pem` (gitignored) |
| `KALSHI_PRIVATE_KEY` | Inline PEM alternative (`\n` for newlines) |
| `KALSHI_API_SECRET` | Deprecated (legacy HMAC) |

**Kalshi gotcha (repeated in sessions):** Profile → API Keys gives two values. Put the **Key ID** in `KALSHI_API_KEY` and the downloaded `.pem` at `KALSHI_PRIVATE_KEY_PATH`. Use `KALSHI_ENV=demo` for sandbox.

### ProphetX

| Variable | Notes |
|----------|-------|
| `PROPHETX_ENV` | `sandbox` or `production` |
| `PROPHETX_ACCESS_KEY` | From sandbox token pair |
| `PROPHETX_SECRET_KEY` | From sandbox token pair |
| `PROPHETX_BASE_URL` | Default `https://api-ss-sandbox.betprophet.co/partner` |

**ProphetX gotcha:** You need **both** access and secret keys. Set `PROPHETX_ENABLED=true`. After sandbox registration, email **anthony.fradella@prophetexchange.com** to enable API access and seed markets. See [prophetx-sandbox.md](tyche/prophetx-sandbox.md).

### Apollo / Oracle extras (Day 2, optional)

`ART_PROVIDER`, `ART_API_KEY`, `ETSY_API_KEY`, `ETSY_SHOP_ID`, `PRINTIFY_API_KEY`, `ERANK_API_KEY` — wired with mock fallbacks.

### Debug

| Variable | Purpose |
|----------|---------|
| `TYCHE_DEBUG=1` | Verbose ProphetX HTTP logging in client |

---

## 5. Zeus — what was built and how to verify

Implemented across Cursor plans: `zeus_live_agent_fix`, `zeus_chat_sessions`, `zeus_elevenlabs_voice`.

| Feature | Behavior |
|---------|----------|
| Live LLM | Anthropic via `runAgent`; professional business tone |
| Chat sessions | SQLite `chat_sessions` / `chat_messages`; sidebar in dialog; persists same-day and across visits |
| Voice | ElevenLabs TTS proxy; auto-speaks replies; opening line addresses Brooks; mute toggle |
| APIs | `/zeus/sessions`, `/zeus/message`, `/zeus/opening`, `/zeus/tts`, etc. |

**Verify Zeus works:**

1. Server boot log: `brains: REAL`, `llmLive: true`, `tts: LIVE` (when keys set).
2. Talk to Zeus in Temple — replies vary; not identical mock text.
3. `npm run smoke:zeus --workspace apps/server` (server must be running).

**Key files:**

| Area | Path |
|------|------|
| Agent logic | [`apps/server/src/agents/zeus.ts`](../apps/server/src/agents/zeus.ts) |
| Routes | [`apps/server/src/server.ts`](../apps/server/src/server.ts) |
| Dialog UI | [`apps/client/src/ui/GameOverlay.tsx`](../apps/client/src/ui/GameOverlay.tsx) |
| Voice client | [`apps/client/src/audio/zeusVoice.ts`](../apps/client/src/audio/zeusVoice.ts) |

---

## 6. Tyche — business logic, rules, and current state

**What Tyche does:** Cross-venue binary arb — buy Kalshi **YES** + ProphetX **NO** on the same two-outcome event when combined cost &lt; $1.00 after fees/slippage. Math-only; **no manual trade approval** (Brooks was explicit).

**Authoritative doc:** [tyche/RULES.md](tyche/RULES.md) wins over informal chat.

### Modes

| Mode | Real orders | Notes |
|------|-------------|-------|
| `observe` | No | Scan only; server default in `.env.example` |
| `paper` | No | Simulated fills from live prices |
| `sandbox` | Yes (test funds) | **Required for Start Session** |
| `live` | Yes (real USD) | **Hard-blocked** until ProphetX review + Brooks approval in RULES changelog |

### Session flow

1. Enter Temple of Tyche → sit at trading desk → [`TycheTradingFloor.tsx`](../apps/client/src/ui/TycheTradingFloor.tsx)
2. Preflight must pass → [`GET /tyche/preflight`](../apps/server/src/tyche/preflight.ts)
3. **START SANDBOX SESSION** → [`sessionManager.startSandboxSession`](../apps/server/src/tyche/session/sessionManager.ts) sets runtime to sandbox, starts loop + Zeus watchdog
4. 5-hour cap; order/notional limits per config

### Recent preflight fixes (Cursor session)

| Venue | Fix |
|-------|-----|
| Kalshi | Mapper reads `yes_ask_dollars` / `no_ask_dollars` ([`kalshi/mapper.ts`](../apps/server/src/tyche/venues/kalshi/mapper.ts)) |
| ProphetX | v2 API uses `odds` + nested `selections[side][level]`; maps full-game `Moneyline` only ([`prophetx/mapper.ts`](../apps/server/src/tyche/venues/prophetx/mapper.ts)) |
| Preflight | Extended diagnostics in response + UI counts ([`TycheSessionControl.tsx`](../apps/client/src/ui/tyche/TycheSessionControl.tsx)) |

### Verify Tyche

```powershell
cd apps/server
npx tsx scripts/check-preflight.ts      # expect ready: true, kalshiMarkets > 0, prophetxMarkets > 0
npx tsx scripts/test-session-start.ts   # expect session start ok
npx tsx scripts/debug-venue-markets.ts  # per-stage pipeline debug (set TYCHE_DEBUG=1 for HTTP errors)
```

**Known limitation:** ProphetX sandbox often has **one-sided books** on many events → only a handful of full-game moneylines map even when 2000+ raw markets are returned. Preflight passes with &gt;0; arb opportunities may be sparse until both sides have odds.

**Phase 12 bake-off (not done):** Three strategies — `live_only`, `static_only`, `combined` — one day each. See [sandbox-bakeoff.md](tyche/sandbox-bakeoff.md).

### Key Tyche files

| Area | Path |
|------|------|
| Preflight | `apps/server/src/tyche/preflight.ts` |
| Session | `apps/server/src/tyche/session/sessionManager.ts` |
| Loop | `apps/server/src/tyche/tycheLoop.ts` |
| Executor | `apps/server/src/tyche/execution/executor.ts` |
| Kalshi | `apps/server/src/tyche/venues/kalshi/` |
| ProphetX | `apps/server/src/tyche/venues/prophetx/` |
| Desk UI | `apps/client/src/ui/TycheTradingFloor.tsx`, `tyche/TycheSessionControl.tsx` |

---

## 7. Game client — scenes, interiors, recent fixes

| Area | Path | Notes |
|------|------|-------|
| Overworld | [`MountOlympusScene.ts`](../apps/client/src/game/scenes/MountOlympusScene.ts) | Wide map, zoom, Pantheon summit |
| Interiors | [`InteriorScene.ts`](../apps/client/src/game/scenes/InteriorScene.ts) | Pantheon council, Tyche hall, interactables |
| Tyche hall layout | [`tycheHallLayout.ts`](../apps/client/src/game/world/tycheHallLayout.ts) | Reference-driven hall, walk-grid collision |

**Pantheon interior:** council table, command dashboard, meeting overlay, Linear HQ tabs.

**Temple of Tyche:** trading desk interact opens arb overlay.

**Chair stuck bug (fixed):** Closing the Tyche overlay must call `endSeated()` via `ui:close-tyche-trading`. Player is nudged south off the blocked walk-grid tile (`tradingDesk.y + 28`) when standing. See [`InteriorScene.endSeated`](../apps/client/src/game/scenes/InteriorScene.ts).

**Floor seam glitch (fixed):** Tile rendering / autotiler revisions documented in progress.md Task 19+.

**Background music:** `audio/Valley of Olympus...wav` + mute icon in HUD.

**Controls:** WASD move, `E` interact, `Esc` close overlays, `Shift` sprint.

---

## 8. Other completed systems

Do not rediscover or duplicate — all detailed in [progress.md](progress.md) tasks 18–387:

| System | Summary |
|--------|---------|
| Treasury / Drachmas | Ledger, HUD coin ticker, breakdown overlay, recurring subscription accrual |
| Missions | Zeus-assigned deadlines, overlay with countdown |
| Documents / Scriptorium | Async research pipeline, workspace UI |
| Linear HQ | Task board in Pantheon command dashboard |
| Council meeting | Multi-god in-character discussion overlay |
| Command dashboard | Business stats, tabs (Overview/Tasks/Missions/Documents/Businesses/Treasury) |
| Oracle voice | Separate ElevenLabs voice ID |
| 6 Olympian gods | Pantheon interior + Hall of Allies roster |
| Apollo / art pipeline | Scaffolded with mock adapters |

Product direction: [vision/olympus-opp-ui.md](vision/olympus-opp-ui.md).

---

## 9. User preferences for AI assistants (non-negotiable)

Extracted from Brooks’s rules and Cursor sessions:

| Preference | Detail |
|------------|--------|
| Plan first | Wants plans before big changes; “implement the plan” as a separate step |
| Git | **Do not commit** unless explicitly asked |
| Scope | Minimize diff; no drive-by refactors |
| Zeus tone | Professional COO; light mythic only when unimportant |
| Tyche | No per-trade approval; auto-exec with risk rails |
| Summaries | Prefers short paragraphs when asking for advice |
| Verification | Run scripts yourself; do not claim fixed without evidence |
| Environment | Windows / PowerShell |
| Authority | [tyche/RULES.md](tyche/RULES.md) for Tyche; [progress.md](progress.md) for history |

---

## 10. Open work / do not regress

| Item | Status |
|------|--------|
| Tyche Phase 12 sandbox bake-off (3 strategies × ~1 day each) | Not done — [sandbox-bakeoff.md](tyche/sandbox-bakeoff.md) |
| ProphetX production / live mode | Blocked — needs Anthony review + RULES.md changelog entry |
| Reference map gaps (sea, volcano, cave, bridges) | Documented in progress.md ~lines 251–258; not built |
| Sparse ProphetX two-sided books in sandbox | Environmental; clearer preflight messages added |
| `TYCHE_MODE=observe` in `.env` vs sandbox session | Session start temporarily sets sandbox at runtime; consider `TYCHE_MODE=sandbox` in `.env` when actively testing |
| Chair / preflight fixes | Do not revert `endSeated()` nudge or Kalshi/ProphetX mapper dollar/odds parsing |

---

## 11. Diagnostic & test commands reference

```powershell
npm run typecheck
npx tsx --test apps/server/src/tyche/tyche.test.ts
npm run smoke:tyche --workspace apps/server    # server must be up
npm run smoke:zeus --workspace apps/server
npm run smoke:treasury --workspace apps/server
npx tsx apps/server/scripts/check-preflight.ts
npx tsx apps/server/scripts/debug-venue-markets.ts
npx tsx apps/server/scripts/test-session-start.ts
```

---

## 12. “Read this first” index for Claude Code

On session start, read in order:

1. **This file** — `docs/CLAUDE_CODE_HANDOFF.md`
2. [progress.md](progress.md) — last ~50 lines for recent tasks
3. [tyche/RULES.md](tyche/RULES.md) — if touching Tyche
4. Relevant `.cursor/plans/*.plan.md` for the task at hand (read-only reference; do not edit plan files)
5. Agent transcript for nuance: Mount Olympus Tyche/Zeus sessions (`b8305209-2915-4016-9e83-40af04f15945` in Cursor agent-transcripts)

---

## Last verified

**Date:** 2026-07-03 (local)

**Preflight** (`npx tsx apps/server/scripts/check-preflight.ts`):

```
kalshi configured: true
prophetx configured: true enabled: true
ready: true
reasons: []
kalshi: Connected markets: 48 diag: { dataSource: 'live', message: 'Connected', marketCount: 48, rawCount: 50, mappedCount: 48 }
prophetx: Authenticated markets: 4 diag: { dataSource: 'live', message: 'Authenticated', marketCount: 4, rawCount: 2417, mappedCount: 4, tournamentsQueried: 24, eventsFound: 33 }
```

**Vercel gate:** `grep -i vercel` across repo → **no matches** (Start Session is not gated on deployment).

**Env cross-check:** All documented `TYCHE_*`, `KALSHI_*`, `PROPHETX_*`, `ADAPTER_MODE`, `ANTHROPIC_*`, `ELEVENLABS_*`, `LINEAR_*`, treasury vars present in both `.env.example` and `config.ts`.
