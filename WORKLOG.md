# Work log (who is on which screen)

Two Claude sessions may publish to this repo. Before starting a screen, read this file and the
recent branches, and add a line here so the other session can pick something else.

| Since (UTC) | Session / branch | Screen | Status |
|---|---|---|---|
| 2026-12-11 | estimate-v3 branch | Estimate tab, Documents (invoice), Payments/Accounting, profitability | active (last commit 2026-12-12 06:23) |
| 2026-12-12 06:55 | estimate-v3 branch | Job Profitability tab + overhead from the P&L (new profit.js; monthly fixed costs and yearly truck costs spread over each month's jobs) and a monthly profitability summary inside profit.js (not insights.js); syncing the 8 CRM-edited jobs to Smart Moving (sm-estimate-save, with backups) | live 2026-12-12 07:15 (profit.js v1); next: most-used estimate pop-ups (Add Stop, Send Estimate, Book) |
| 2026-12-12 06:30 | claude/project-thread-fe82ga ("sm" channel thread) | Dispatch board (dispatch.js: all six tabs from Smart Moving's copy in sm_reference smd_*) | live 2026-12-12 |
| 2026-12-12 09:00 | claude/project-thread-d3ff41 ("sm" Dispatch/calendar thread) | Dispatch board and calendar (dispatch.js): editable CRM board in Smart Moving layout, crews/helpers/trucks, Publish hook (crew texts held, nothing sent). Tables crm_dispatch_days/_resources/_meta/_outbox | working |
| 2026-12-12 07:00 | claude/project-thread-fe82ga | Smart Insights reports (insights.js, crm_insights) | active |

Rule: don't edit a module another session listed as active without noting it here first.

Dispatch copy: tools/sm-dispatch-sync.js runs in a Smart Moving tab opened from a signed-in CRM admin tab
(read-only GETs/POST-queries), posting each day to the CRM tab, which saves it with RPC crm_sm_dispatch_save.

Dispatch handoff (2026-12-12 07:00 UTC): dispatch.js?v=1 is live and read-only, built from the Smart Moving copy synced 2026-12-11 10:35 PM PT (Nov 29 2026 to Feb 28 2027). Crew mobiles appear after the next run of tools/sm-dispatch-sync.js; no auto refresh yet. The "CRM board" link inside it opens the old editable view. The new Dispatch/calendar session owns it from here.
