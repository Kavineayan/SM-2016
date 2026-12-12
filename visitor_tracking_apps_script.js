/******************************************************************************
 * SAKTHI MOTORS — WEBSITE VISITOR TRACKING SYSTEM (v2.0)
 * Google Apps Script Web App + Automated Google Sheets Reporting
 *
 * Reports Maintained Automatically (in Asia/Kolkata timezone):
 * 1. Website Visitors  -> One row per unique anonymous visitor (dd/MM/yyyy, hh:mm:ss a)
 * 2. Today's Visits    -> One row per unique visitor for current date (NO Pages Visited Today)
 * 3. Monthly Visits    -> Every date of current month ascending + Page Views + Total Website Visitors + Chart
 * 4. _Tracking Log     -> Hidden internal raw page-view ledger for accurate aggregation
 ******************************************************************************/

var TRACKER_CONFIG = {
  TIMEZONE: "Asia/Kolkata",
  SHEETS: {
    VISITORS: "Website Visitors",
    TODAY: "Today's Visits",
    MONTHLY: "Monthly Visits",
    RAW_LOG: "_Tracking Log"
  },
  PAGE_LABELS: {
    "index.html": "Home",
    "about.html": "About",
    "products.html": "Products",
    "product-details.html": "Product Details",
    "services.html": "Services",
    "contact.html": "Contact",
    "privacy-policy.html": "Privacy Policy",
    "terms.html": "Terms"
  },
  ALLOWED_DEVICES: ["Mobile", "Desktop", "Tablet"],
  ALLOWED_BROWSERS: ["Chrome", "Brave", "Safari", "Edge", "Firefox", "Opera", "Other"],
  MAX_PAYLOAD_BYTES: 2048,
  DEDUPE_SECONDS: 30,
  RATE_WINDOW_SECONDS: 60,
  RATE_MAX_HITS: 30
};

var HEADERS_VISITORS = [
  "Visitor ID",
  "First Visit Date",
  "First Visit Time",
  "Last Visit Date",
  "Last Visit Time",
  "Device",
  "Browser",
  "Total Page Views",
  "Pages Visited",
  "Internal Visitor ID"
];

var HEADERS_TODAY = [
  "Visitor ID",
  "Visit Date",
  "First Visit Time",
  "Last Visit Time",
  "Device",
  "Browser",
  "Page Views Today",
  "Internal Visitor ID"
];

var HEADERS_MONTHLY = [
  "Date",
  "Total Page Views",
  "Total Website Visitors"
];

var HEADERS_RAW_LOG = [
  "Date",
  "Time",
  "Month Key",
  "Visitor ID",
  "Internal Visitor ID",
  "Page Label",
  "Page File",
  "Device",
  "Browser",
  "Session ID"
];

/* ==========================================================================
 * 1. PUBLIC SETUP ENTRY POINT (Also runs automatically inside doPost/doGet)
 * ========================================================================== */
function setupVisitorTrackingSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error("Open this script from your Google Spreadsheet.");
  }
  ensureWorkbookReady_(ss);
  return "All visitor tracking sheets initialized and formatted.";
}

function ensureWorkbookReady_(ss) {
  var rawSheet = ensureSheetWithSchema_(ss, TRACKER_CONFIG.SHEETS.RAW_LOG, HEADERS_RAW_LOG, [110, 115, 100, 115, 220, 145, 160, 100, 100, 220], true);
  var visitorsSheet = ensureVisitorsSheetReady_(ss);
  var todaySheet = ensureTodaySheetReady_(ss);
  var monthlySheet = ensureSheetWithSchema_(ss, TRACKER_CONFIG.SHEETS.MONTHLY, HEADERS_MONTHLY, [130, 160, 200], false);

  return {
    rawSheet: rawSheet,
    visitorsSheet: visitorsSheet,
    todaySheet: todaySheet,
    monthlySheet: monthlySheet
  };
}

function ensureSheetWithSchema_(ss, name, headers, colWidths, isHidden) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }

  var needsHeaderWrite = sheet.getLastRow() === 0;
  if (!needsHeaderWrite) {
    var existing = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    var matches = headers.every(function (h, idx) {
      return String(existing[idx] || "").trim() === h;
    });
    if (!matches) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      styleHeaderBand_(sheet, headers.length);
    }
  } else {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    styleHeaderBand_(sheet, headers.length);
  }

  sheet.setFrozenRows(1);
  if (colWidths && colWidths.length) {
    for (var i = 0; i < colWidths.length; i++) {
      sheet.setColumnWidth(i + 1, colWidths[i]);
    }
  }

  if (isHidden && !sheet.isSheetHidden()) {
    sheet.hideSheet();
  }
  return sheet;
}

function ensureVisitorsSheetReady_(ss) {
  var sheet = ss.getSheetByName(TRACKER_CONFIG.SHEETS.VISITORS);
  if (!sheet) {
    sheet = ss.insertSheet(TRACKER_CONFIG.SHEETS.VISITORS);
  }

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS_VISITORS.length).setValues([HEADERS_VISITORS]);
    styleHeaderBand_(sheet, HEADERS_VISITORS.length);
    sheet.setFrozenRows(1);
    applyVisitorsFormatting_(sheet);
    sheet.hideColumns(10);
    return sheet;
  }

  var existingHeaders = sheet.getRange(1, 1, 1, Math.max(8, sheet.getLastColumn())).getValues()[0];
  var isV2 = String(existingHeaders[0]).trim() === "Visitor ID" &&
             String(existingHeaders[1]).trim() === "First Visit Date" &&
             String(existingHeaders[8] || "").trim() === "Pages Visited";

  if (!isV2) {
    // Auto-migrate v1 schema ("Visitor Number, Pages Visited, First Visit, Last Visit, Device, Browser, Total Page Views, Visitor ID")
    var lastRow = sheet.getLastRow();
    var migratedRows = [];
    if (lastRow >= 2) {
      var oldData = sheet.getRange(2, 1, lastRow - 1, 8).getDisplayValues();
      for (var i = 0; i < oldData.length; i++) {
        var r = oldData[i];
        var internalId = String(r[7] || "").trim();
        if (!internalId) continue;
        var vLabel = String(r[0] || ("Visitor " + pad3_(i + 1))).trim();
        var oldPages = normalizeLegacyPagesList_(String(r[1] || ""));
        var firstParts = splitLegacyDateTime_(String(r[2] || ""));
        var lastParts = splitLegacyDateTime_(String(r[3] || ""));
        migratedRows.push([
          vLabel,
          firstParts.date,
          firstParts.time,
          lastParts.date,
          lastParts.time,
          String(r[4] || "Desktop"),
          String(r[5] || "Other"),
          Number(r[6]) || 1,
          oldPages,
          internalId
        ]);
      }
    }

    sheet.clear();
    sheet.getRange(1, 1, 1, HEADERS_VISITORS.length).setValues([HEADERS_VISITORS]);
    if (migratedRows.length > 0) {
      sheet.getRange(2, 1, migratedRows.length, HEADERS_VISITORS.length).setValues(migratedRows);
    }
    styleHeaderBand_(sheet, HEADERS_VISITORS.length);
    sheet.setFrozenRows(1);
    applyVisitorsFormatting_(sheet);
  }

  sheet.hideColumns(10);
  return sheet;
}

function ensureTodaySheetReady_(ss) {
  var sheet = ss.getSheetByName(TRACKER_CONFIG.SHEETS.TODAY);
  if (!sheet) {
    sheet = ss.insertSheet(TRACKER_CONFIG.SHEETS.TODAY);
  }

  var needsUpgrade = sheet.getLastRow() === 0;
  if (!needsUpgrade) {
    var h = sheet.getRange(1, 1, 1, Math.max(8, sheet.getLastColumn())).getValues()[0];
    var isV2 = String(h[0]).trim() === "Visitor ID" &&
               String(h[1]).trim() === "Visit Date" &&
               String(h[2]).trim() === "First Visit Time" &&
               String(h[6]).trim() === "Page Views Today" &&
               h.indexOf("Pages Visited Today") === -1;
    if (!isV2) {
      needsUpgrade = true;
    }
  }

  if (needsUpgrade) {
    sheet.clear();
    sheet.getRange(1, 1, 1, HEADERS_TODAY.length).setValues([HEADERS_TODAY]);
    styleHeaderBand_(sheet, HEADERS_TODAY.length);
    sheet.setFrozenRows(1);
    applyTodayFormatting_(sheet);
  }

  sheet.hideColumns(8);
  return sheet;
}

function styleHeaderBand_(sheet, colCount) {
  sheet.getRange(1, 1, 1, colCount)
    .setBackground("#1C2C5A")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold")
    .setHorizontalAlignment("center")
    .setVerticalAlignment("middle")
    .setWrap(true);
  sheet.setRowHeight(1, 34);
}

function applyVisitorsFormatting_(sheet) {
  var widths = [115, 130, 135, 130, 135, 95, 100, 135, 320, 210];
  for (var i = 0; i < widths.length; i++) {
    sheet.setColumnWidth(i + 1, widths[i]);
  }
  sheet.getRange("B2:E").setNumberFormat("@");
  sheet.getRange("H2:H").setNumberFormat("#,##0");
}

function applyTodayFormatting_(sheet) {
  var widths = [115, 125, 135, 135, 95, 100, 145, 210];
  for (var i = 0; i < widths.length; i++) {
    sheet.setColumnWidth(i + 1, widths[i]);
  }
  sheet.getRange("B2:D").setNumberFormat("@");
  sheet.getRange("G2:G").setNumberFormat("#,##0");
}

/* ==========================================================================
 * 2. SANITIZATION & DATE / TIME HELPERS
 * ========================================================================== */
function stripControlChars_(value) {
  return String(value === null || value === undefined ? "" : value)
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeCell_(value) {
  var clean = stripControlChars_(value);
  if (/^[=+\-@\t\r]/.test(clean)) {
    return "'" + clean;
  }
  return clean;
}

function pad3_(num) {
  var s = String(Math.max(1, Number(num) || 1));
  while (s.length < 3) s = "0" + s;
  return s;
}

function pad2_(num) {
  return num < 10 ? "0" + num : String(num);
}

function splitLegacyDateTime_(val) {
  var s = stripControlChars_(val);
  var m = s.match(/^(\d{2}\/\d{2}\/\d{4})\s+(.+)$/);
  if (m) return { date: m[1], time: m[2] };
  return { date: s, time: "" };
}

function normalizeLegacyPagesList_(raw) {
  if (!raw) return "";
  var out = [];
  raw.split(",").forEach(function (part) {
    var p = part.trim();
    var mapped = TRACKER_CONFIG.PAGE_LABELS[p] || p;
    if (mapped && out.indexOf(mapped) === -1) {
      out.push(mapped);
    }
  });
  return out.join(", ");
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ==========================================================================
 * 3. HTTP ENDPOINTS: doGet & doPost
 * ========================================================================== */
function doGet() {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (ss) {
      var sheets = ensureWorkbookReady_(ss);
      var now = new Date();
      var todayStr = Utilities.formatDate(now, TRACKER_CONFIG.TIMEZONE, "dd/MM/yyyy");
      refreshTodayVisitsIfNewDay_(sheets.todaySheet, todayStr);
    }
    return jsonResponse_({
      status: "ok",
      version: "2.0",
      message: "SAKTHI MOTORS visitor tracking v2 is active."
    });
  } catch (err) {
    return jsonResponse_({
      status: "error",
      message: "Service initialization pending."
    });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return jsonResponse_({ status: "error", message: "Service busy. Please retry." });
  }

  try {
    var body = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : "";
    if (!body || body.length > TRACKER_CONFIG.MAX_PAYLOAD_BYTES) {
      return jsonResponse_({ status: "error", message: "Invalid request size." });
    }

    var data;
    try {
      data = JSON.parse(body);
    } catch (_parseErr) {
      return jsonResponse_({ status: "error", message: "Malformed JSON payload." });
    }

    if (!data || typeof data !== "object" || Array.isArray(data) || data.event !== "page_view") {
      return jsonResponse_({ status: "error", message: "Invalid tracking event." });
    }

    var pageFile = stripControlChars_(data.page || "").toLowerCase();
    var pageLabel = TRACKER_CONFIG.PAGE_LABELS[pageFile];
    if (!pageLabel) {
      return jsonResponse_({ status: "error", message: "Invalid page identifier." });
    }

    var internalVisitorId = stripControlChars_(data.visitorId || "");
    var sessionId = stripControlChars_(data.sessionId || "");
    if (!/^v_[a-f0-9]{16,36}$/i.test(internalVisitorId) || !/^s_[a-f0-9]{16,36}$/i.test(sessionId)) {
      return jsonResponse_({ status: "error", message: "Invalid anonymous visitor token." });
    }

    var device = stripControlChars_(data.deviceType || "");
    if (TRACKER_CONFIG.ALLOWED_DEVICES.indexOf(device) === -1) {
      device = "Desktop";
    }

    var browser = stripControlChars_(data.browser || "");
    if (TRACKER_CONFIG.ALLOWED_BROWSERS.indexOf(browser) === -1) {
      browser = "Other";
    }

    var detail = pageFile === "product-details.html"
      ? stripControlChars_(data.detail || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40)
      : "";

    // Duplicate & burst rate check (server-side abuse protection)
    var cache = CacheService.getScriptCache();
    var dedupeKey = "vt2_dp_" + sessionId.slice(0, 18) + "_" + pageFile + (detail ? "_" + detail : "");
    if (cache.get(dedupeKey)) {
      return jsonResponse_({ status: "ok", deduplicated: true });
    }

    var rateKey = "vt2_rl_" + internalVisitorId.slice(0, 18);
    var hits = Number(cache.get(rateKey) || "0");
    if (hits >= TRACKER_CONFIG.RATE_MAX_HITS) {
      return jsonResponse_({ status: "error", message: "Rate limit exceeded." });
    }

    cache.put(dedupeKey, "1", TRACKER_CONFIG.DEDUPE_SECONDS);
    cache.put(rateKey, String(hits + 1), TRACKER_CONFIG.RATE_WINDOW_SECONDS);

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) {
      return jsonResponse_({ status: "error", message: "Spreadsheet not attached." });
    }

    var sheets = ensureWorkbookReady_(ss);

    // Server-generated Asia/Kolkata date & time in required formats
    var now = new Date();
    var visitDate = Utilities.formatDate(now, TRACKER_CONFIG.TIMEZONE, "dd/MM/yyyy");
    var visitTime = Utilities.formatDate(now, TRACKER_CONFIG.TIMEZONE, "hh:mm:ss a");
    var monthKey = Utilities.formatDate(now, TRACKER_CONFIG.TIMEZONE, "MM/yyyy");

    // 1. Update Website Visitors (creates or updates one row per visitor, returns Visitor 00X)
    var visitorDisplayId = upsertWebsiteVisitor_(
      sheets.visitorsSheet,
      internalVisitorId,
      pageLabel,
      visitDate,
      visitTime,
      device,
      browser
    );

    // 2. Append raw event to hidden _Tracking Log (preserves history across dates/months)
    sheets.rawSheet.appendRow([
      sanitizeCell_(visitDate),
      sanitizeCell_(visitTime),
      sanitizeCell_(monthKey),
      sanitizeCell_(visitorDisplayId),
      sanitizeCell_(internalVisitorId),
      sanitizeCell_(pageLabel),
      sanitizeCell_(pageFile),
      sanitizeCell_(device),
      sanitizeCell_(browser),
      sanitizeCell_(sessionId)
    ]);

    // 3. Update Today's Visits (one row per visitor today, NO Pages Visited Today column)
    upsertTodayVisit_(
      sheets.todaySheet,
      visitorDisplayId,
      internalVisitorId,
      visitDate,
      visitTime,
      device,
      browser
    );

    // 4. Rebuild Current Month Daily Statistics & Chart on Monthly Visits
    refreshMonthlyVisits_(sheets.monthlySheet, sheets.rawSheet, now);

    return jsonResponse_({
      status: "ok",
      message: "Visitor recorded successfully."
    });
  } catch (_err) {
    return jsonResponse_({
      status: "error",
      message: "Unable to record visitor event."
    });
  } finally {
    lock.releaseLock();
  }
}

/* ==========================================================================
 * 4. WEBSITE VISITORS (9 Visible Columns + Hidden Col 10 Internal ID)
 * ========================================================================== */
function upsertWebsiteVisitor_(sheet, internalVisitorId, pageLabel, visitDate, visitTime, device, browser) {
  var lastRow = sheet.getLastRow();
  var ids = lastRow >= 2 ? sheet.getRange(2, 10, lastRow - 1, 1).getValues() : [];

  var targetRow = -1;
  var existingDisplayId = "";

  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === internalVisitorId) {
      targetRow = i + 2;
      existingDisplayId = String(sheet.getRange(targetRow, 1).getValue()).trim();
      break;
    }
  }

  if (targetRow === -1) {
    var nextIndex = lastRow >= 2 ? lastRow : 1;
    var visitorDisplayId = "Visitor " + pad3_(nextIndex);
    var newRowIndex = lastRow + 1;

    sheet.appendRow([
      sanitizeCell_(visitorDisplayId),
      sanitizeCell_(visitDate),
      sanitizeCell_(visitTime),
      sanitizeCell_(visitDate),
      sanitizeCell_(visitTime),
      sanitizeCell_(device),
      sanitizeCell_(browser),
      1,
      sanitizeCell_(pageLabel),
      sanitizeCell_(internalVisitorId)
    ]);

    sheet.getRange(newRowIndex, 2, 1, 4).setNumberFormat("@");
    sheet.getRange(newRowIndex, 8).setNumberFormat("#,##0");
    return visitorDisplayId;
  }

  // Update existing visitor row
  var existingRowVals = sheet.getRange(targetRow, 1, 1, 9).getValues()[0];
  var currentViews = Number(existingRowVals[7]) || 0;
  var rawPages = String(existingRowVals[8] || "");
  var pages = rawPages ? rawPages.split(",").map(function (s) { return s.trim(); }).filter(Boolean) : [];
  if (pages.indexOf(pageLabel) === -1) {
    pages.push(pageLabel);
  }

  sheet.getRange(targetRow, 4, 1, 6).setValues([[
    sanitizeCell_(visitDate),
    sanitizeCell_(visitTime),
    sanitizeCell_(device),
    sanitizeCell_(browser),
    currentViews + 1,
    sanitizeCell_(pages.join(", "))
  ]]);
  sheet.getRange(targetRow, 4, 1, 2).setNumberFormat("@");
  sheet.getRange(targetRow, 8).setNumberFormat("#,##0");

  return existingDisplayId || ("Visitor " + pad3_(targetRow - 1));
}

/* ==========================================================================
 * 5. TODAY'S VISITS (7 Visible Columns + Hidden Col 8 Internal ID)
 *    NO Pages Visited Today column. Automatically clears previous day rows.
 * ========================================================================== */
function refreshTodayVisitsIfNewDay_(sheet, todayDate) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  var firstDateCell = String(sheet.getRange(2, 2).getDisplayValue()).trim();
  if (firstDateCell && firstDateCell !== todayDate) {
    if (lastRow > 2) {
      sheet.deleteRows(2, lastRow - 1);
    } else {
      sheet.getRange(2, 1, 1, HEADERS_TODAY.length).clearContent();
    }
  }
}

function upsertTodayVisit_(sheet, visitorDisplayId, internalVisitorId, visitDate, visitTime, device, browser) {
  refreshTodayVisitsIfNewDay_(sheet, visitDate);

  var lastRow = sheet.getLastRow();
  var ids = lastRow >= 2 ? sheet.getRange(2, 8, lastRow - 1, 1).getValues() : [];
  var targetRow = -1;

  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === internalVisitorId) {
      targetRow = i + 2;
      break;
    }
  }

  if (targetRow === -1) {
    var newRow = lastRow + 1;
    sheet.appendRow([
      sanitizeCell_(visitorDisplayId),
      sanitizeCell_(visitDate),
      sanitizeCell_(visitTime),
      sanitizeCell_(visitTime),
      sanitizeCell_(device),
      sanitizeCell_(browser),
      1,
      sanitizeCell_(internalVisitorId)
    ]);
    sheet.getRange(newRow, 2, 1, 3).setNumberFormat("@");
    sheet.getRange(newRow, 7).setNumberFormat("#,##0");
  } else {
    var currentViews = Number(sheet.getRange(targetRow, 7).getValue()) || 0;
    sheet.getRange(targetRow, 4, 1, 4).setValues([[
      sanitizeCell_(visitTime),
      sanitizeCell_(device),
      sanitizeCell_(browser),
      currentViews + 1
    ]]);
    sheet.getRange(targetRow, 4).setNumberFormat("@");
    sheet.getRange(targetRow, 7).setNumberFormat("#,##0");
  }
}

/* ==========================================================================
 * 6. MONTHLY VISITS (Every Date of Current Month + Total Website Visitors + Chart)
 * ========================================================================== */
function refreshMonthlyVisits_(monthlySheet, rawSheet, referenceDate) {
  var monthKey = Utilities.formatDate(referenceDate, TRACKER_CONFIG.TIMEZONE, "MM/yyyy");
  var monthTitle = Utilities.formatDate(referenceDate, TRACKER_CONFIG.TIMEZONE, "MMMM yyyy");
  var parts = monthKey.split("/");
  var monthNum = Number(parts[0]);
  var yearNum = Number(parts[1]);
  var daysInMonth = new Date(yearNum, monthNum, 0).getDate();

  // Build daily counts + unique visitor sets for every day of current month from _Tracking Log
  var dailyViews = {};
  var dailyVisitors = {};
  var monthlyUniqueVisitors = {};

  var rawLastRow = rawSheet.getLastRow();
  if (rawLastRow >= 2) {
    var rawRows = rawSheet.getRange(2, 1, rawLastRow - 1, 5).getDisplayValues();
    for (var r = 0; r < rawRows.length; r++) {
      var rowDate = String(rawRows[r][0] || "").trim();
      var rowMonthKey = String(rawRows[r][2] || "").trim();
      var rowVisitor = String(rawRows[r][4] || "").trim();
      if (rowMonthKey !== monthKey || !rowDate) continue;

      dailyViews[rowDate] = (dailyViews[rowDate] || 0) + 1;
      if (rowVisitor) {
        if (!dailyVisitors[rowDate]) dailyVisitors[rowDate] = {};
        dailyVisitors[rowDate][rowVisitor] = true;
        monthlyUniqueVisitors[rowVisitor] = true;
      }
    }
  }

  var outputRows = [];
  var totalMonthViews = 0;

  for (var day = 1; day <= daysInMonth; day++) {
    var dateStr = pad2_(day) + "/" + monthKey;
    var views = dailyViews[dateStr] || 0;
    var uniqueCount = dailyVisitors[dateStr] ? Object.keys(dailyVisitors[dateStr]).length : 0;
    totalMonthViews += views;
    outputRows.push([dateStr, views, uniqueCount]);
  }

  // Clear old table values smoothly without removing raw log data
  var existingRows = monthlySheet.getLastRow();
  if (existingRows >= 2) {
    monthlySheet.getRange(2, 1, existingRows - 1, 3).clearContent().clearFormat();
  }

  monthlySheet.getRange(1, 1, 1, HEADERS_MONTHLY.length).setValues([HEADERS_MONTHLY]);
  styleHeaderBand_(monthlySheet, HEADERS_MONTHLY.length);
  monthlySheet.setFrozenRows(1);

  if (outputRows.length > 0) {
    monthlySheet.getRange(2, 1, outputRows.length, 3).setValues(outputRows);
    monthlySheet.getRange(2, 1, outputRows.length, 1).setNumberFormat("@").setHorizontalAlignment("center");
    monthlySheet.getRange(2, 2, outputRows.length, 2).setNumberFormat("#,##0").setHorizontalAlignment("right");
  }

  // Append Current Month Total summary row cleanly below all month dates
  var lastDayRow = 1 + outputRows.length;
  var totalRow = lastDayRow + 1;
  var monthUniqueCount = Object.keys(monthlyUniqueVisitors).length;

  monthlySheet.getRange(totalRow, 1, 1, 3).setValues([[
    "Total (" + monthTitle + ")",
    "=SUM(B2:B" + lastDayRow + ")",
    monthUniqueCount
  ]]);
  monthlySheet.getRange(totalRow, 1, 1, 3)
    .setBackground("#EFF6FF")
    .setFontColor("#1C2C5A")
    .setFontWeight("bold");
  monthlySheet.getRange(totalRow, 2, 1, 2).setNumberFormat("#,##0").setHorizontalAlignment("right");

  monthlySheet.setColumnWidth(1, 155);
  monthlySheet.setColumnWidth(2, 165);
  monthlySheet.setColumnWidth(3, 210);

  updateMonthlyPageViewsChart_(monthlySheet, lastDayRow, monthTitle);
}

function updateMonthlyPageViewsChart_(monthlySheet, lastDayRow, monthTitle) {
  var chartTitle = "Daily Page Views — " + monthTitle;
  var existingCharts = monthlySheet.getCharts();

  if (existingCharts && existingCharts.length > 0) {
    var updated = existingCharts[0].modify()
      .clearRanges()
      .addRange(monthlySheet.getRange(1, 1, lastDayRow, 2)) // Strictly Date + Total Page Views ONLY
      .setOption("title", chartTitle)
      .setPosition(2, 5, 16, 0)
      .build();
    monthlySheet.updateChart(updated);
    return;
  }

  var chart = monthlySheet.newChart()
    .setChartType(Charts.ChartType.COLUMN)
    .addRange(monthlySheet.getRange(1, 1, lastDayRow, 2)) // Strictly Date + Total Page Views ONLY
    .setOption("title", chartTitle)
    .setOption("legend", { position: "none" })
    .setOption("colors", ["#006DE1"])
    .setOption("hAxis", { title: "Date", slantedText: true, slantedTextAngle: 45 })
    .setOption("vAxis", { title: "Total Page Views", minValue: 0, format: "#,##0" })
    .setOption("width", 760)
    .setOption("height", 400)
    .setPosition(2, 5, 16, 0)
    .build();

  monthlySheet.insertChart(chart);
}
