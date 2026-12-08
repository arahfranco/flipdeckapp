/**
 * FLIPDECK → Google Sheet + Drive sync
 * =====================================
 * Receives each expense logged through the team entry link and:
 *   1. appends a row to this spreadsheet, and
 *   2. (if a receipt is attached) saves the image into a Drive folder and
 *      drops a link to it in the row.
 *
 * It runs on YOUR Google account — no API keys or billing. Setup below.
 *
 * ── SETUP ───────────────────────────────────────────────────────────────────
 * 1. Create a Google Sheet. Open Extensions → Apps Script.
 * 2. Delete whatever is there and paste this whole file in.
 * 3. Create a folder in Google Drive for the receipts. Open it and copy the
 *    folder ID from the URL (the part after /folders/).
 * 4. Fill in the two settings just below (FOLDER_ID and SECRET).
 * 5. Click Deploy → New deployment → type "Web app".
 *       Execute as:        Me
 *       Who has access:    Anyone
 *    Deploy, authorize when asked, and COPY the Web app URL it gives you.
 * 6. In FLIPDECK's environment set:
 *       GOOGLE_SHEET_WEBHOOK_URL    = that Web app URL
 *       GOOGLE_SHEET_WEBHOOK_SECRET = the same SECRET string you set below
 * 7. Log a test expense through the team link — a row should appear here.
 *
 * ⚠ After ANY edit to this script you must Deploy → Manage deployments →
 *   edit the deployment → Version: New version, or your changes won't take.
 * ─────────────────────────────────────────────────────────────────────────────
 */

// ── SETTINGS — edit these two ────────────────────────────────────────────────
var FOLDER_ID = "PASTE_YOUR_DRIVE_FOLDER_ID_HERE";
var SECRET = "pick-a-long-random-string"; // must match GOOGLE_SHEET_WEBHOOK_SECRET
// ─────────────────────────────────────────────────────────────────────────────

var HEADERS = [
  "Logged at", "Date of transaction", "Property", "Amount",
  "Description", "Category", "Status", "Receipt",
];

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);

    // Reject anything that doesn't carry the shared secret.
    if (SECRET && data.secret !== SECRET) {
      return json_({ ok: false, error: "bad secret" });
    }

    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    ensureHeader_(sheet);

    // Save the receipt to Drive and build a clickable link for the row.
    var receiptCell = "";
    if (data.receiptUrl) {
      try {
        var fileUrl = saveReceipt_(data);
        receiptCell = '=HYPERLINK("' + fileUrl + '","receipt")';
      } catch (err) {
        // Couldn't fetch/save the image — keep the original URL so nothing's lost.
        receiptCell = data.receiptUrl;
      }
    }

    sheet.appendRow([
      data.loggedAt ? new Date(data.loggedAt) : new Date(),
      data.date || "",
      data.property || "",
      Number(data.amount) || 0,
      data.description || "",
      data.subcategory || "",
      data.status || "",
      receiptCell,
    ]);

    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

// Fetch the receipt image from its public URL and drop it in the Drive folder.
function saveReceipt_(data) {
  var folder = DriveApp.getFolderById(FOLDER_ID);
  var resp = UrlFetchApp.fetch(data.receiptUrl, { muteHttpExceptions: true });
  var blob = resp.getBlob();

  // Name it something findable: date_property_amount + original extension.
  var ext = (blob.getName() && blob.getName().indexOf(".") > -1)
    ? blob.getName().split(".").pop()
    : guessExt_(blob.getContentType());
  var stamp = (data.date || new Date().toISOString().slice(0, 10));
  var name = [stamp, slug_(data.property), slug_(String(data.amount))]
    .filter(String).join("_") + (ext ? "." + ext : "");
  blob.setName(name);

  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}

function ensureHeader_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
}

function guessExt_(type) {
  if (!type) return "";
  if (type.indexOf("png") > -1) return "png";
  if (type.indexOf("jpeg") > -1 || type.indexOf("jpg") > -1) return "jpg";
  if (type.indexOf("webp") > -1) return "webp";
  if (type.indexOf("pdf") > -1) return "pdf";
  return "";
}

function slug_(s) {
  return String(s || "").replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 40);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
