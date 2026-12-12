# SAKTHI MOTORS — Contact Form Setup (Google Sheets + Email Notification)

This guide shows you how to receive inquiries from the **"SEND US A MESSAGE"** contact form directly into a **Google Sheet** (Row-by-Row Lead Tracker) and simultaneously send an **Instant Email Notification** to `sakthimotors2016@gmail.com`.

This solution is:
- **100% Free Forever** (No third-party subscription or server required).
- **Automated**: Every time a customer submits the form, a new row is added in your spreadsheet, and a branded notification email with the customer's phone number and message arrives in your inbox.

---

## Step 1: Create Your Google Sheet

1. Go to [Google Sheets](https://sheets.new) while logged into your Google account (`sakthimotors2016@gmail.com` or your personal Google account).
2. Name the spreadsheet: **`Sakthi Motors Website Leads`**.
3. In **Row 1**, set up these 6 column headers:

| A | B | C | D | E | F |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Date & Time** | **Customer Name** | **Phone Number** | **Email Address** | **Interested Motorcycle** | **Message** |

*(You can bold Row 1 and give it a background color for easy viewing).*

---

## Step 2: Add the Google Apps Script

1. In your Google Sheet menu bar at the top, click **Extensions** → **Apps Script**.
2. A new code editor tab will open with a file named `Code.gs`.
3. Delete any default code inside `Code.gs`, and paste the following script:

```javascript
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
  return /^[=+\-@\t\r]/.test(clean) ? "'" + clean : clean;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonOut_({ status: "ok", message: "Sakthi Motors contact endpoint active." });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    return jsonOut_({ status: "error", message: "Service busy. Please try again." });
  }

  try {
    var raw = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : "";
    if (!raw || raw.length > 8192) {
      return jsonOut_({ status: "error", message: "Invalid request payload." });
    }

    var data = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return jsonOut_({ status: "error", message: "Malformed payload." });
    }

    // Silent honeypot filter for bots
    if (stripControlChars_(data.website || "") !== "") {
      return jsonOut_({ status: "success" });
    }

    var customerName = stripControlChars_(data.customerName).slice(0, 80);
    var phone = String(data.phone || "").replace(/\D/g, "");
    var email = stripControlChars_(data.email || "Not provided").slice(0, 100);
    var interested = stripControlChars_(data.interestedMotorcycle || "General Inquiry").slice(0, 80);
    var message = stripControlChars_(data.message).slice(0, 1000);

    if (customerName.length < 2 || !/^\d{10,12}$/.test(phone) || !message) {
      return jsonOut_({ status: "error", message: "Please complete all required fields validly." });
    }
    if (email !== "Not provided" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return jsonOut_({ status: "error", message: "Please provide a valid email address." });
    }

    var cache = CacheService.getScriptCache();
    var reqId = stripControlChars_(data.requestId || "").slice(0, 48);
    var dedupeKey = reqId ? ("cf_req_" + reqId) : "";
    if (dedupeKey && cache.get(dedupeKey)) {
      return jsonOut_({ status: "success" });
    }

    var minuteBucket = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMddHHmm");
    var globalRateKey = "cf_min_" + minuteBucket;
    var globalCount = Number(cache.get(globalRateKey) || "0");
    if (globalCount >= 20) {
      return jsonOut_({ status: "error", message: "High inquiry volume. Please try again shortly." });
    }
    var phoneRateKey = "cf_ph_" + phone;
    var phoneCount = Number(cache.get(phoneRateKey) || "0");
    if (phoneCount >= 6) {
      return jsonOut_({ status: "error", message: "Multiple inquiries already received from this number. Please call us directly." });
    }

    var nowIst = new Date();
    var timestamp =
      Utilities.formatDate(nowIst, "Asia/Kolkata", "dd-MM-yyyy") +
      "   " +
      Utilities.formatDate(nowIst, "Asia/Kolkata", "hh:mm:ss") +
      "(" +
      Utilities.formatDate(nowIst, "Asia/Kolkata", "a").toUpperCase() +
      ")";
    var waPhone = phone.length === 10 ? "91" + phone : phone;
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();

    // 1. SAVE SANITIZED ROW TO GOOGLE SHEET
    sheet.appendRow([
      "'" + timestamp,
      sanitizeSheetCell_(customerName),
      "'" + phone,
      sanitizeSheetCell_(email),
      sanitizeSheetCell_(interested),
      sanitizeSheetCell_(message)
    ]);
    if (dedupeKey) {
      cache.put(dedupeKey, "1", 120);
    }
    cache.put(globalRateKey, String(globalCount + 1), 90);
    cache.put(phoneRateKey, String(phoneCount + 1), 600);

    // 2. SEND HTML-ESCAPED EMAIL NOTIFICATION TO DEALERSHIP INBOX
    var recipient = "sakthimotors2016@gmail.com";
    var subject = "New Customer Lead: " + customerName + " (" + interested + ")";

    var safeName = escapeHtml_(customerName);
    var safePhone = escapeHtml_(phone);
    var safeWaPhone = escapeHtml_(waPhone);
    var safeEmail = escapeHtml_(email);
    var safeBike = escapeHtml_(interested);
    var safeTs = escapeHtml_(timestamp);
    var safeMsg = escapeHtml_(message);

    var emailHtml =
      "<div style='font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;'>" +
        "<div style='background-color: #004DA8; color: #ffffff; padding: 20px; text-align: center;'>" +
          "<h2 style='margin: 0; font-size: 20px;'>SAKTHI MOTORS</h2>" +
          "<p style='margin: 5px 0 0; font-size: 14px;'>New Website Inquiry Received</p>" +
        "</div>" +
        "<div style='padding: 24px; background-color: #ffffff; color: #1E2B56;'>" +
          "<table style='width: 100%; border-collapse: collapse; font-size: 15px;'>" +
            "<tr><td style='padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-weight: bold; width: 35%;'>Customer Name:</td><td style='padding: 10px 0; border-bottom: 1px solid #f1f5f9; color: #004DA8; font-weight: bold;'>" + safeName + "</td></tr>" +
            "<tr><td style='padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-weight: bold;'>Phone Number:</td><td style='padding: 10px 0; border-bottom: 1px solid #f1f5f9;'><a href='tel:+" + safeWaPhone + "' style='color: #004DA8; text-decoration: none; font-weight: bold;'>" + safePhone + "</a></td></tr>" +
            "<tr><td style='padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-weight: bold;'>Email:</td><td style='padding: 10px 0; border-bottom: 1px solid #f1f5f9;'>" + safeEmail + "</td></tr>" +
            "<tr><td style='padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-weight: bold;'>Interested Bike:</td><td style='padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-weight: bold;'>" + safeBike + "</td></tr>" +
            "<tr><td style='padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-weight: bold;'>Date & Time:</td><td style='padding: 10px 0; border-bottom: 1px solid #f1f5f9; color: #64748b;'>" + safeTs + "</td></tr>" +
            "<tr><td style='padding: 12px 0 0; font-weight: bold; vertical-align: top;'>Message:</td><td style='padding: 12px 0 0; color: #334155; line-height: 1.5;'>" + safeMsg + "</td></tr>" +
          "</table>" +
          "<div style='margin-top: 24px; text-align: center;'>" +
            "<a href='tel:+" + safeWaPhone + "' style='background-color: #004DA8; color: #ffffff; padding: 12px 20px; text-decoration: none; border-radius: 4px; font-weight: bold; display: inline-block; margin-right: 10px;'>Call Customer</a>" +
            "<a href='https://wa.me/" + safeWaPhone + "' style='background-color: #25D366; color: #ffffff; padding: 12px 20px; text-decoration: none; border-radius: 4px; font-weight: bold; display: inline-block;'>WhatsApp Customer</a>" +
          "</div>" +
        "</div>" +
        "<div style='background-color: #f8fafc; padding: 12px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0;'>" +
          "Sakthi Motors Dealership Lead • Chinnamanur, Theni" +
        "</div>" +
      "</div>";

    MailApp.sendEmail({
      to: recipient,
      subject: subject,
      htmlBody: emailHtml
    });

    return jsonOut_({ status: "success" });
  } catch (err) {
    Logger.log("Contact inquiry error: " + err.message);
    return jsonOut_({ status: "error", message: "Unable to process inquiry right now." });
  } finally {
    lock.releaseLock();
  }
}
```

4. Click the **Save** icon (<i class="fa-solid fa-floppy-disk"></i> or press `Ctrl + S`).

---

## Step 3: Deploy as a Web App

1. At the top right of the Apps Script window, click the blue **Deploy** button → select **New deployment**.
2. Click the gear icon next to "Select type" and choose **Web app**.
3. Fill in the deployment details:
   - **Description**: `Sakthi Motors Contact Form Web App`
   - **Execute as**: **Me (`your-google-account@gmail.com`)**
   - **Who has access**: **Anyone** *(Important: Choose "Anyone" so the public website can submit form data)*
4. Click **Deploy**.
5. Google will ask you to authorize permissions:
   - Click **Authorize access**.
   - Select your Google account.
   - Click **Advanced** (at the bottom of the security warning) → Click **Go to Sakthi Motors (unsafe)**.
   - Click **Allow**.
6. Google will give you a **Web app URL** that looks like:
   ```
   https://script.google.com/macros/s/AKfycbx.../exec
   ```
7. Click **Copy** to copy this URL.

---

## Step 4: Paste Your Web App URL into Website Code

1. Open your project file:
   [`sakthi-motors/script.js`](file:///C:/Users/KAVIN%20NEYAN/.gemini/antigravity/scratch/sakthi-motors/script.js)
2. Locate line **34** near the top of `script.js`:
   ```javascript
   const FORM_ENDPOINT = "";
   ```
3. Paste your copied Google Web App URL inside the quotes:
   ```javascript
   const FORM_ENDPOINT = "https://script.google.com/macros/s/AKfycbx.../exec";
   ```
4. Save `script.js` (and copy the same update into `js/script.js`).

---

## Step 5: Test It!

1. Open [`sakthi-motors/contact.html`](file:///C:/Users/KAVIN%20NEYAN/.gemini/antigravity/scratch/sakthi-motors/contact.html) in your browser.
2. Fill out the **SEND US A MESSAGE** form with test details:
   - Full Name: `Kavin Test`
   - Phone Number: `9384946001`
   - Email: `test@gmail.com`
   - Interested Motorcycle: `Pulsar N160`
   - Message: `Testing Google Sheets and email integration.`
3. Click **SEND MESSAGE**.
4. Check your Google Sheet: A new row appears automatically!
5. Check your Gmail (`sakthimotors2016@gmail.com`): You will see the incoming email with one-click **Call Customer** and **WhatsApp Customer** buttons!
