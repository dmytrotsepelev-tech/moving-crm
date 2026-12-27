# Elite Time Tracker (desktop)

A small see-through strip that stays on top, with Start / Pause, like Tahometer, for the Elite Furniture Moving CRM.
Drag it by any part of it. ✕ hides it (it stays by the clock), the briefcase picks a project, the wrench opens the full square.

- Sign in with the same email and password as the CRM. Tracking works only for people an admin turned on in CRM > Time Tracker > Users.
- While running: counts time in 10-minute slots, keyboard and mouse use for the whole computer, and takes one screenshot of every screen
  at a random moment in each N-minute window (N is set per person in the CRM). Pauses by itself after 10 minutes with no keyboard or
  mouse, when the screen locks, or when the computer sleeps.
- After an idle or locked-screen pause it asks what the person was doing. Add saves offline time, Skip saves nothing.
- With a weekly limit set in the CRM it warns in the last hour and stops at the limit.
- Without internet the timer starts and runs as usual ("No internet, but everything is OK"). Time (30 days) and recent screenshots are kept
  encrypted on the computer, separately for each person, and sent later. If the CRM sign-in expired it asks to sign in again and keeps the time.
- After a crash or restart within 30 minutes the timer goes on by itself. A clock that is more than 10 minutes off stops the timer.
- Settings (wrench): size, how see-through, a look at each screenshot before it goes. Keys: Ctrl+Alt+W start, S stop, X my time in the CRM.
- It says when a newer version is out (release files `version-win.txt` and `version-mac.txt`).
- Time goes to the CRM (`tt_api` 'beat', source "desktop"); screenshots go to the `tt-shot` function, which saves them to the
  Google Drive folder "Time Tracker Screenshots (CRM)" (or the CRM's private storage until the Drive uploader is set up).
- Closing the window hides it; the tray icon has Show, Start/Pause, "Open when the computer starts", Sign out and Quit.

Build: `npm install`, then `npm run dist-win` (Windows installer .exe in `dist/`) or `npm run dist-mac` (Mac .dmg). GitHub builds both on every change; a build on `main` replaces the files in the release "time-tracker-app", which the CRM links to. Raise `version` in package.json with every change.
On a Mac the first screenshot asks for Screen Recording permission (System Settings > Privacy & Security).
