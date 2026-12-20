/**
 * CRM Time Tracker -> Google Drive uploader (Google Apps Script web app, runs as Daniel, free, no Make credits).
 * Setup (once): script.google.com > New project > paste this file > Deploy > New deployment > Web app,
 * Execute as: Me, Who has access: Anyone > Deploy > allow access > copy the Web app URL and give it to Claude.
 * Only requests with the CRM's secret key are accepted; each screenshot is saved as a JPEG in the folder below,
 * in a subfolder per person and month (for example "Christina / 2026-12").
 */
var FOLDER_ID = '11Om1Dj7Z3_wWE6ath4ts-rL7WQea79fC'; // "Time Tracker Screenshots (CRM)"
var KEY = 'PASTE_KEY_HERE';                          // Claude fills this in

function doPost(e) {
  var out = function (o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); };
  try {
    var b = JSON.parse(e.postData.contents);
    if (!b || b.key !== KEY) return out({ ok: false, error: 'not allowed' });
    var root = DriveApp.getFolderById(FOLDER_ID);
    var dir = sub(sub(root, String(b.person || 'Unknown')), String(b.month || 'misc'));
    var blob = Utilities.newBlob(Utilities.base64Decode(b.data), 'image/jpeg', String(b.name || 'screenshot.jpg'));
    var f = dir.createFile(blob);
    return out({ ok: true, id: f.getId() });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}
function sub(parent, name) {
  name = name.replace(/[\\/]/g, '-').slice(0, 80);
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}
