# SAKTHI MOTORS — Visitor Tracking System v2.0 Setup & Upgrade Guide

## 1. Spreadsheet Structure (Created & Maintained Automatically)

You do **not** need to create tabs or headers manually. Saving and deploying `visitor_tracking_apps_script.js` automatically creates and maintains:

1. **`Website Visitors`** — Unique visitor profiles (`Visitor 001`, `Visitor 002`, ...) with:
   `Visitor ID | First Visit Date | First Visit Time | Last Visit Date | Last Visit Time | Device | Browser | Total Page Views | Pages Visited`
   *(plus hidden column J for anonymous `Internal Visitor ID`)*
2. **`Today's Visits`** — Unique visitors for the current `Asia/Kolkata` date (no `Pages Visited Today` column):
   `Visitor ID | Visit Date | First Visit Time | Last Visit Time | Device | Browser | Page Views Today`
   *(plus hidden column H for anonymous `Internal Visitor ID`)*
3. **`Monthly Visits`** — All dates of the current month sorted ascending, `Total Page Views`, `Total Website Visitors`, a monthly totals summary row, and an embedded **Daily Page Views** column chart:
   `Date | Total Page Views | Total Website Visitors`
4. **`_Tracking Log`** *(hidden sheet)* — Raw event history so daily/monthly refreshes preserve tracking accuracy across days and month changes.

---

## 2. Quick Deployment / Update Steps

1. Open your bound Google Spreadsheet and go to **Extensions -> Apps Script**.
2. Replace all existing code in `Code.gs` with the full contents of **`visitor_tracking_apps_script.js`** and press **Ctrl + S**.
3. *(Optional first-time check)* Select **`setupVisitorTrackingSheets`** in the function toolbar and click **Run** once (or simply let the first website visit auto-create/upgrade all sheets).
4. Update your existing Web App without changing the URL:
   - Click **Deploy -> Manage deployments**.
   - Click the pencil (**Edit**) icon next to your existing deployment.
   - Change **Version** to **New version**.
   - Keep **Execute as:** `Me` and **Who has access:** `Anyone`.
   - Click **Deploy**.
5. Open your SAKTHI MOTORS website across a few pages and confirm that **`Website Visitors`**, **`Today's Visits`**, and **`Monthly Visits`** update automatically.
