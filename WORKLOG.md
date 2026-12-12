# Work log (who is on which screen)

Two Claude sessions may publish to this repo. Before starting a screen, read this file and the
recent branches, and add a line here so the other session can pick something else.

| Since (UTC) | Session / branch | Screen | Status |
|---|---|---|---|
| 2026-12-11 | estimate-v3 branch | Estimate tab, Documents (invoice), Payments/Accounting, profitability | active (last commit 2026-12-12 06:23) |
| 2026-12-12 06:30 | claude/project-thread-fe82ga ("sm" channel thread) | Dispatch board (dispatch.js: all six tabs from Smart Moving's copy in sm_reference smd_*) | live 2026-12-12 |
| 2026-12-12 | claude/project-thread-fe82ga | Smart Insights reports (insights.js) | next |

Rule: don't edit a module another session listed as active without noting it here first.

Dispatch copy: tools/sm-dispatch-sync.js runs in a Smart Moving tab opened from a signed-in CRM admin tab
(read-only GETs/POST-queries), posting each day to the CRM tab, which saves it with RPC crm_sm_dispatch_save.
