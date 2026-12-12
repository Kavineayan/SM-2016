/**
 * ============================================================================
 * SAKTHI MOTORS — SERVICE BOOKING GOOGLE APPS SCRIPT WEB APP (HARDENED)
 * Authorized Bajaj Motorcycle Dealership, Chinnamanur & Theni District
 * Email: sakthimotors2016@gmail.com
 * ============================================================================
 *
 * SECURITY HARDENING INCLUDED:
 * - Payload size enforcement (max 8 KB) & safe JSON parsing
 * - Server-side validation of all customer & vehicle fields (never trusts client)
 * - Automatic server-side computation of IST timestamp, operating hours & status
 * - HTML entity escaping & strict numeric phone filtering in Gmail body
 * - Spreadsheet formula injection neutralization (=, +, -, @, tab, CR)
 * - CacheService duplicate/rate throttling & honeypot trap
 * - Generic error responses (no stack trace or internal error disclosure)
 *
 * DEPLOYMENT INSTRUCTIONS:
 * 1. Open your Google Spreadsheet named "SAKTHI MOTORS - SERVICE BOOKINGS"
 * 2. Go to Extensions > Apps Script
 * 3. Paste this entire code into Code.gs and save
 * 4. Click Deploy > Manage deployments / New deployment > Web app
 * 5. Execute as: "Me" | Who has access: "Anyone"
 * 6. Authorize access and ensure the Web App URL matches SERVICE_BOOKING_API in script.js
 */

function stripControlChars_(value) {
  return String(value === null || value === undefined ? "" : value)
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml_(value) {
  return String(value === null || value === undefined ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeSheetCell_(value) {
  var clean = stripControlChars_(value);
  if (/^[=+\-@\t\r]/.test(clean)) {
    return "'" + clean;
  }
  return clean;
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse_({
    status: "ok",
    message: "Sakthi Motors service booking endpoint active."
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    return jsonResponse_({
      status: "error",
      message: "Service is temporarily busy. Please try again."
    });
  }

  try {
    var rawData = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : "";
    if (!rawData || rawData.length > 8192) {
      return jsonResponse_({
        status: "error",
        message: "Invalid or oversized request payload."
      });
    }

    var data;
    try {
      data = JSON.parse(rawData);
    } catch (parseErr) {
      return jsonResponse_({
        status: "error",
        message: "Malformed JSON request."
      });
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return jsonResponse_({
        status: "error",
        message: "Invalid request structure."
      });
    }

    // Silent honeypot check for automated bot submissions
    if (stripControlChars_(data.website || "") !== "") {
      return jsonResponse_({
        status: "success",
        message: "Service booking recorded successfully"
      });
    }

    // Server-side normalization and strict validation
    var name = stripControlChars_(data.name).slice(0, 80);
    var mobile = String(data.mobile || "").replace(/\D/g, "");
    var registration = stripControlChars_(data.registration).toUpperCase().slice(0, 24);
    var modelRaw = stripControlChars_(data.model).slice(0, 80);
    var otherModelRaw = stripControlChars_(data.otherModel).slice(0, 60);
    var serviceType = stripControlChars_(data.serviceType).slice(0, 40);
    var serviceDate = stripControlChars_(data.serviceDate).slice(0, 10);

    var allowedServiceTypes = {
      "First Service": true,
      "Second Service": true,
      "Third Service": true,
      "Paid Service": true,
      "Accident Service": true
    };

    if (name.length < 2) {
      return jsonResponse_({ status: "error", message: "Please provide a valid customer name." });
    }
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      return jsonResponse_({ status: "error", message: "Please provide a valid 10-digit Indian mobile number." });
    }
    if (registration.length < 4 || !/^[A-Z0-9\s\-]{4,24}$/.test(registration)) {
      return jsonResponse_({ status: "error", message: "Please provide a valid vehicle registration number." });
    }
    if (!modelRaw || modelRaw.length < 2) {
      return jsonResponse_({ status: "error", message: "Please select a valid vehicle model." });
    }
    if (/^Others?$/i.test(modelRaw) && !otherModelRaw) {
      return jsonResponse_({ status: "error", message: "Please specify your motorcycle model." });
    }
    if (!allowedServiceTypes[serviceType]) {
      return jsonResponse_({ status: "error", message: "Please select a valid service type." });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(serviceDate)) {
      return jsonResponse_({ status: "error", message: "Please select a valid preferred service date." });
    }

    // Validate date is valid calendar date and >= today in IST (UTC+05:30)
    var todayIstStr = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd");
    var dateParts = serviceDate.split("-");
    var yr = Number(dateParts[0]);
    var mth = Number(dateParts[1]);
    var day = Number(dateParts[2]);
    var checkDate = new Date(yr, mth - 1, day);
    if (
      checkDate.getFullYear() !== yr ||
      checkDate.getMonth() !== (mth - 1) ||
      checkDate.getDate() !== day ||
      serviceDate < todayIstStr
    ) {
      return jsonResponse_({ status: "error", message: "Service date cannot be in the past." });
    }

    // Prevent accidental duplicate replay of the exact same submission requestId
    var cache = CacheService.getScriptCache();
    var reqId = stripControlChars_(data.requestId || "").slice(0, 48);
    var dedupeKey = reqId ? ("sb_req_" + reqId) : "";
    if (dedupeKey && cache.get(dedupeKey)) {
      return jsonResponse_({
        status: "success",
        message: "Service booking recorded successfully"
      });
    }

    // Flood / quota abuse protection without blocking multiple legitimate customer bookings
    var minuteBucket = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMddHHmm");
    var globalRateKey = "sb_min_" + minuteBucket;
    var globalCount = Number(cache.get(globalRateKey) || "0");
    if (globalCount >= 20) {
      return jsonResponse_({
        status: "error",
        message: "Service is experiencing high traffic. Please try again in a moment."
      });
    }
    var phoneRateKey = "sb_ph_" + mobile;
    var phoneCount = Number(cache.get(phoneRateKey) || "0");
    if (phoneCount >= 6) {
      return jsonResponse_({
        status: "error",
        message: "Too many bookings submitted for this mobile number recently. Please call the dealership directly."
      });
    }

    // Recompute timestamp, service hours, and status strictly on the server
    var nowIst = new Date();
    var timestamp =
      Utilities.formatDate(nowIst, "Asia/Kolkata", "dd-MM-yyyy") +
      "   " +
      Utilities.formatDate(nowIst, "Asia/Kolkata", "hh:mm:ss") +
      "(" +
      Utilities.formatDate(nowIst, "Asia/Kolkata", "a").toUpperCase() +
      ")";
    var formattedServiceDate = dateParts[2] + "-" + dateParts[1] + "-" + dateParts[0];
    var dayOfWeek = new Date(Date.UTC(yr, mth - 1, day)).getUTCDay(); // 0 = Sunday
    var computedServiceHours = (dayOfWeek === 0) ? "9:00 AM - 2:00 PM" : "9:00 AM - 6:00 PM";
    var statusValue = "New Request";

    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();

    // 1. SAVE SANITIZED ROW TO GOOGLE SPREADSHEET (10 Columns)
    sheet.appendRow([
      "'" + timestamp,                    // Col A: Booking Timestamp (IST)
      sanitizeSheetCell_(name),           // Col B: Customer Name
      "'" + mobile,                       // Col C: Mobile Number (stored safely as text)
      sanitizeSheetCell_(registration),   // Col D: Vehicle Registration Number
      sanitizeSheetCell_(modelRaw),       // Col E: Vehicle Model
      sanitizeSheetCell_(otherModelRaw),  // Col F: Other Model Details
      sanitizeSheetCell_(serviceType),    // Col G: Service Type
      "'" + formattedServiceDate,         // Col H: Preferred Service Date (DD-MM-YYYY)
      computedServiceHours,               // Col I: Service Operating Hours
      statusValue                         // Col J: Status
    ]);

    if (dedupeKey) {
      cache.put(dedupeKey, "1", 120);
    }
    cache.put(globalRateKey, String(globalCount + 1), 90);
    cache.put(phoneRateKey, String(phoneCount + 1), 600);

    // 2. SEND HTML-ESCAPED EMAIL NOTIFICATION TO DEALERSHIP
    var recipient = "sakthimotors2016@gmail.com";
    var modelDisplay = otherModelRaw && modelRaw.indexOf("Others") === -1
      ? modelRaw + " (" + otherModelRaw + ")"
      : modelRaw;
    var subject = "Service Booking: " + name + " - " + registration + " (" + serviceType + ")";

    var safeName = escapeHtml_(name);
    var safeMobile = escapeHtml_(mobile);
    var safeReg = escapeHtml_(registration);
    var safeModel = escapeHtml_(modelDisplay);
    var safeType = escapeHtml_(serviceType);
    var safeDate = escapeHtml_(formattedServiceDate);
    var safeHours = escapeHtml_(computedServiceHours);
    var safeTs = escapeHtml_(timestamp);

    var emailHtml =
      "<div style='font-family: Arial, -apple-system, BlinkMacSystemFont, Roboto, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);'>" +
        "<div style='background-color: #1C2C5A; color: #ffffff; padding: 22px 24px; text-align: center; border-bottom: 3px solid #006DE1;'>" +
          "<h1 style='margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.5px;'>SAKTHI MOTORS</h1>" +
          "<p style='margin: 6px 0 0; font-size: 13px; color: #cbd5e1; text-transform: uppercase; letter-spacing: 1px;'>New Service Appointment Request</p>" +
        "</div>" +
        "<div style='padding: 24px; background-color: #ffffff; color: #1e293b;'>" +
          "<p style='margin: 0 0 16px; font-size: 15px;'>A customer has submitted a new motorcycle service booking through your website:</p>" +
          "<table style='width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 20px;'>" +
            "<tr>" +
              "<td style='padding: 10px 12px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; font-weight: 600; width: 38%; color: #475569;'>Customer Name</td>" +
              "<td style='padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-weight: 700; color: #1C2C5A;'>" + safeName + "</td>" +
            "</tr>" +
            "<tr>" +
              "<td style='padding: 10px 12px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569;'>Mobile Number</td>" +
              "<td style='padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-weight: 700;'>" +
                "<a href='tel:+91" + safeMobile + "' style='color: #006DE1; text-decoration: none;'>" + safeMobile + "</a>" +
              "</td>" +
            "</tr>" +
            "<tr>" +
              "<td style='padding: 10px 12px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569;'>Vehicle Reg. Number</td>" +
              "<td style='padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-family: monospace; font-size: 15px; font-weight: 700; color: #006DE1;'>" + safeReg + "</td>" +
            "</tr>" +
            "<tr>" +
              "<td style='padding: 10px 12px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569;'>Vehicle Model</td>" +
              "<td style='padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #1e293b;'>" + safeModel + "</td>" +
            "</tr>" +
            "<tr>" +
              "<td style='padding: 10px 12px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569;'>Service Type</td>" +
              "<td style='padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-weight: 700; color: #d97706;'>" + safeType + "</td>" +
            "</tr>" +
            "<tr>" +
              "<td style='padding: 10px 12px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569;'>Preferred Date</td>" +
              "<td style='padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-weight: 700; color: #1e293b;'>" + safeDate + "</td>" +
            "</tr>" +
            "<tr>" +
              "<td style='padding: 10px 12px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569;'>Working Hours</td>" +
              "<td style='padding: 10px 12px; border-bottom: 1px solid #e2e8f0; color: #475569;'>" + safeHours + "</td>" +
            "</tr>" +
            "<tr>" +
              "<td style='padding: 10px 12px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569;'>Received At</td>" +
              "<td style='padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b;'>" + safeTs + "</td>" +
            "</tr>" +
          "</table>" +
          "<div style='background-color: #eff6ff; border-left: 4px solid #006DE1; padding: 12px 16px; border-radius: 4px;'>" +
            "<p style='margin: 0; font-size: 13px; color: #1e3a8a; line-height: 1.5;'>" +
              "<strong>Next Action:</strong> Contact the customer at <a href='tel:+91" + safeMobile + "' style='color: #006DE1; font-weight: bold;'>" + safeMobile + "</a> to confirm slot availability and service bay allocation." +
            "</p>" +
          "</div>" +
        "</div>" +
      "</div>";

    MailApp.sendEmail({
      to: recipient,
      subject: subject,
      htmlBody: emailHtml
    });

    // 3. RETURN SUCCESSFUL JSON RESPONSE
    return jsonResponse_({
      status: "success",
      message: "Service booking recorded successfully"
    });

  } catch (error) {
    Logger.log("Service booking error: " + error.message);
    return jsonResponse_({
      status: "error",
      message: "Unable to process booking request right now. Please try again."
    });
  } finally {
    lock.releaseLock();
  }
}
