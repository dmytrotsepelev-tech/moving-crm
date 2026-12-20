# Elite Time Tracker (desktop)

A small always-on-top square with Start / Pause, like Tahometer, for the Elite Furniture Moving CRM.

- Sign in with the same email and password as the CRM. Tracking works only for people an admin turned on in CRM > Time Tracker > Users.
- While running: counts time in 10-minute slots, keyboard and mouse use for the whole computer, and takes one screenshot of every screen
  at a random moment in each N-minute window (N is set per person in the CRM). Pauses by itself after 15 minutes with no keyboard or
  mouse, when the screen locks, or when the computer sleeps.
- Time goes to the CRM (`tt_api` 'beat', source "desktop"); screenshots go to the `tt-shot` function, which saves them to the
  Google Drive folder "Time Tracker Screenshots (CRM)" (or the CRM's private storage until the Drive uploader is set up).
- Closing the window hides it; the tray icon has Show, Start/Pause, "Open when the computer starts", Sign out and Quit.

Build: `npm install`, then `npm run dist-win` (Windows installer .exe in `dist/`) or `npm run dist-mac` (Mac .dmg). GitHub builds both on every change (Actions > "Time Tracker desktop app").
On a Mac the first screenshot asks for Screen Recording permission (System Settings > Privacy & Security).
