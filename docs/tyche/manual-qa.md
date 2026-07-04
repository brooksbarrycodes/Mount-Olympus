# Tyche Manual QA Checklist

1. Start server: `npm run dev:server`
2. Walk east from agora to Temple of Tyche (~2900, 1180)
3. Enter temple, press **E** at trading desk → trading floor opens
4. Verify balances, venue health, opportunities table populate
5. Set `TYCHE_MODE=sandbox` (or `paper`) in `apps/server/.env`, restart — bundles should appear when net edge is positive
6. Confirm **`GET /tyche/status`** shows `strategy: "combined"` when venue keys are configured
7. Blotter shows **Strategy** (session filter) and **Tag** (live/static) columns; hover rows for `rejectionReasons`
8. Opportunities include totals/spreads/props (not only moneyline) when both venues list matching binary markets
9. Rows with **Exec = YES** and positive **Net $** should produce bundles in `/tyche/trades` within a few scan cycles
10. Rows with negative **Net $** still show **Exec = —** (profitability gate unchanged)
11. Check `/tyche/events` for `risk_blocked` entries when risk caps block an otherwise executable opp
12. Toggle strategy live/static/combined in UI
13. Enable global kill switch in Control Center — Tyche should pause new executions
14. Confirm yellow / green / red row styling on trade bundles
