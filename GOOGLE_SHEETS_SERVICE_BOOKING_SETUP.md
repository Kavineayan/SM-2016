# SAKTHI MOTORS — Service Booking Setup Guide (Google Sheets + Email Notification)

This guide provides the complete, step-by-step setup to connect the **SERVICE BOOKING** section on `services.html` to a private Google Sheet and receive automatic email alerts at `sakthimotors2016@gmail.com` every time a customer books a service.

---

## Highlights of this Implementation
- **100% Free Forever**: Hosted directly on your Google Workspace / Gmail account using Google Sheets and Google Apps Script.
- **Zero Third-Party Dependencies**: No paid forms or external subscription services required.
- **Direct Dealership Notifications**: Automated email alert arrives instantly in `sakthimotors2016@gmail.com` with one-tap calling to customer mobile numbers.
- **Centralized Ledger**: Every appointment is logged chronologically in your spreadsheet for follow-ups and service history tracking.

---

## Step 1: Create the Google Spreadsheet

1. Open your browser and navigate to [Google Sheets](https://sheets.new) (sign in with `sakthimotors2016@gmail.com` or your dealership administrative account).
2. Name the spreadsheet: **`SAKTHI MOTORS - SERVICE BOOKINGS`**
3. In **Row 1** of Sheet 1, enter the following 10 column headers:

| Col | Header Name | Description |
| :---: | :--- | :--- |
| **A** | **Booking Timestamp** | Date and time the customer submitted the form |
| **B** | **Customer Name** | Full name of the bike owner |
| **C** | **Mobile Number** | 10-digit Indian phone number |
| **D** | **Registration Number** | Vehicle number (e.g., TN 57 AB 1234) |
| **E** | **Vehicle Model** | Selected Bajaj model or custom entry |
| **F** | **Other Model Details** | Specified model if "Other" was chosen |
| **G** | **Service Type** | First, Second, Third, Paid, or Accident Service |
| **H** | **Preferred Service Date** | Date requested by customer (YYYY-MM-DD) |
| **I** | **Operating Hours** | Dealership service hours for the chosen day |
| **J** | **Status** | Initialized as `New Request` (Change to Confirmed/Completed) |

*(Tip: You can highlight Row 1, set the background color to `#1C2C5A` (dealership navy), text color to white, and bold the text).*

---

## Step 2: Add Google Apps Script Backend

1. In your Google Sheet top menu, click **Extensions** → **Apps Script**.
2. A new tab will open with the script editor.
3. Rename the project in the top left from *Untitled project* to **`Sakthi Motors Service Booking Web App`**.
4. Delete all default text inside the `Code.gs` window, and paste the **complete hardened Apps Script** from `service_booking_apps_script.js` in your project folder (it includes payload size limits, server-side input & date validation, automatic IST hours calculation, Google Sheets formula-injection protection, HTML-escaped email notifications, duplicate throttling, and generic error messages).

5. Click the floppy disk icon (💾 **Save project**) or press `Ctrl + S`.

---

## Step 3: Deploy as a Web App

1. In the top right corner of the Apps Script window, click the blue **Deploy** button → **New deployment**.
2. In the modal that appears, click the gear icon (⚙️) next to *Select type* and choose **Web app**.
3. Fill out the deployment configuration:
   - **Description**: `Sakthi Motors Service Booking v1`
   - **Execute as**: **`Me (your_email@gmail.com)`** *(Important: Leave this as "Me")*
   - **Who has access**: **`Anyone`** *(Important: Must be "Anyone" so website visitors can submit the form without needing to sign into Google)*
4. Click **Deploy**.
5. Google will ask you to **Authorize access**:
   - Click **Authorize access**.
   - Select your Google account.
   - Click **Advanced** (in small grey text at the bottom left).
   - Click **Go to Sakthi Motors Service Booking Web App (unsafe)**.
   - Click **Allow** to give the script permission to write to your Sheet and send emails on your behalf.
6. Once authorization finishes, Google will display your **Web App URL**. It looks like:
   `https://script.google.com/macros/s/AKfycb.../exec`
7. Click **Copy** to copy this URL.

---

## Step 4: Link Web App URL to Website

1. Open `script.js` in your project folder.
2. Locate line 31 near the top:
   ```javascript
   const SERVICE_BOOKING_API = "YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL";
   ```
3. Replace `"YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL"` with your copied Web App URL:
   ```javascript
   const SERVICE_BOOKING_API = "https://script.google.com/macros/s/AKfycb.../exec";
   ```
4. Save `script.js` (and make sure `js/script.js` is updated as well).

---

## Step 5: Test the Integration

1. Open `services.html` in your browser.
2. Scroll to the **SERVICE BOOKING** section (or click "BOOK SERVICE").
3. Fill in:
   - Name: `Test Customer`
   - Mobile: `9384946001`
   - Registration Number: `TN 57 AB 1234`
   - Model: Select `Pulsar NS 400Z`
   - Service Type: `First Service`
   - Preferred Date: Select tomorrow's date
4. Click **BOOK SERVICE**.
5. Verification:
   - Form shows button spinner `SUBMITTING...`.
   - On completion, the form is replaced with the green card: **`SERVICE REQUEST RECEIVED`**.
   - Check your Google Sheet: A new row should appear with all 10 columns filled.
   - Check `sakthimotors2016@gmail.com`: A styled booking alert email should be in your inbox.
