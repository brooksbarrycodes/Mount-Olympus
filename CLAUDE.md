# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Mount Olympus — Claude Code instructions

Mount Olympus is a gamified 2D command center (Phaser + React client, Fastify + SQLite server) where Brooks walks a Greek-pantheon world and manages AI “Opps” — especially **Zeus** (COO agent + voice) and **Tyche** (Kalshi + ProphetX cross-venue arb desk).

## Read first

**Start every session with [`docs/CLAUDE_CODE_HANDOFF.md`](docs/CLAUDE_CODE_HANDOFF.md)** — architecture, env vars, verification commands, open work, and Brooks’s preferences.

If touching Tyche: [`docs/tyche/RULES.md`](docs/tyche/RULES.md) is authoritative over chat.

Recent build history: last ~50 lines of [`docs/progress.md`](docs/progress.md).

## Hard rules

- **No secrets in git** — never commit `.env`, PEM files, or API keys. Document variable names only.
- **No commits unless Brooks explicitly asks.**
- **Minimize scope** — no drive-by refactors; match existing conventions.
- **Tyche:** sandbox-only for real orders; `TYCHE_MODE=live` is blocked. No per-trade manual approval. Follow RULES.md.
- **Zeus:** set `ADAPTER_MODE=real` + `ANTHROPIC_API_KEY` for live LLM; mock mode uses canned replies.
- **Verify before claiming done** — run relevant scripts (`check-preflight.ts`, smoke tests, typecheck).
- **Windows/PowerShell** — use `Invoke-RestMethod` for health checks, not PowerShell’s `curl` alias.

## Default commands

```powershell
cd "c:\Users\brook\Mount Olympus\Mount-Olympus"
npm run dev                    # client :5173 + server :8787
npm run dev:server             # server only
npm run typecheck
cd apps/server; npx tsx scripts/check-preflight.ts
```

Env file: `apps/server/.env` (copy from `apps/server/.env.example`). **Restart server after `.env` changes.**

Kalshi: `KALSHI_API_KEY` = Key ID (UUID), not PEM. ProphetX: need both `PROPHETX_ACCESS_KEY` and `PROPHETX_SECRET_KEY` + `PROPHETX_ENABLED=true`.
