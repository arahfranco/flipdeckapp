import { env } from "./env";

// Mirrors a logged expense into a Google Sheet (one row) and, when a receipt is
// attached, into a Google Drive folder — via a Google Apps Script Web App that
// the Owner deploys on their own Google account. The app only needs the one
// deploy URL (GOOGLE_SHEET_WEBHOOK_URL); no API keys, no service account.
//
// Best-effort: callers wrap this in try/catch so a Google hiccup never blocks or
// fails the expense submission. If the URL isn't configured it's a silent no-op.

export interface SheetSyncPayload {
  /** Transaction date (YYYY-MM-DD) or "" when none was given. */
  date: string;
  /** When it was logged (ISO). */
  loggedAt: string;
  property: string;
  amount: number;
  description: string;
  subcategory: string;
  status: string;
  /** Public receipt URL (R2), or "" — the script fetches and files the image. */
  receiptUrl: string;
}

export async function syncToGoogle(payload: SheetSyncPayload): Promise<void> {
  const url = env("GOOGLE_SHEET_WEBHOOK_URL");
  if (!url) return; // not configured — nothing to do

  const secret = env("GOOGLE_SHEET_WEBHOOK_SECRET");

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // Apps Script Web Apps answer with a 302 to googleusercontent.com; fetch
    // follows it automatically. We don't need the body.
    redirect: "follow",
    body: JSON.stringify({ ...payload, secret }),
  });

  if (!res.ok) {
    throw new Error(`Google sync ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
}
